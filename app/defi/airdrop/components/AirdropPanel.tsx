"use client";
import {ChoiceMenu} from "./ChoiceMenu";
import {Activity,Ranking,panelData,type Rank} from "./ActivityPanels";
import {useQuery} from "@tanstack/react-query";
import {AssetStudio,TokenChoices,TokenPickerDialog,TokenIcon,tokenUSD} from "../distributor/AssetStudio";
import {translator} from "../distributor/locale";

import React, { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Image from "next/image";
import { useAccount, useBalance, usePublicClient } from "wagmi";
import { type Address, type Hash, erc20Abi, isAddress, formatUnits, zeroAddress } from "viem";
import AIcon from "./AirdropIcons";
import { Estimate, WalletAction } from "../distributor/TransferUI";
import { SendPanel } from "../distributor/SendPanel";
import { labels, type Kind, parseRows, prepare, totalOf, nativeValue } from "../distributor/multi";
import { ChartColumn,Trophy,Clock3,Send,ArrowLeft, ArrowLeftRight, Coins, Image as NftIcon, Layers, Gem, FileUp, Fuel } from "lucide-react";
import multiStyles from "../distributor/distributor.module.css";
import { DistributionPicker } from "../distributor/DistributionPicker";
import { configured as distributorConfigured, distributor } from "../distributor/network";
import DistributorHub, {useMultiSenderRole} from "../distributor/DistributorHub";
import { ScanTools,defaults,match } from "../distributor/ScanTools";
import { TopUp,useOKBPrice } from "../distributor/Extras";
import { compact, displayBalance } from "../distributor/compact";
import GasOracleWidget from "./GasOracle";
import { BANMAO_TOKEN, type RecipientEntry, type SendResult } from "./airdropTypes";
// ===================== CONSTANTS =====================
const XLAYER_EXPLORER = "https://web3.okx.com/vi/explorer/x-layer/evm";
const QUICK_AMOUNTS = [
    11, 22, 33, 44, 55, 66, 77, 88, 99,
    111, 222, 333, 444, 555, 666, 777, 888, 999,
    1111, 2222, 3333, 4444, 5555, 6666, 7777, 8888, 9999,
    11111, 22222, 33333, 44444, 55555, 66666, 77777, 88888, 99999,
];
const STORAGE_HISTORY = "banmao_airdrop_history";
const STORAGE_BOOK = "banmao_address_book";
const STORAGE_BLACKLIST = "banmao_airdrop_blacklist";
const STORAGE_TEMPLATES = "banmao_airdrop_templates";
// ===================== TEMPLATE TYPE =====================
interface AirdropTemplate {
    name: string;
    amount: string;
    amountMode: "equal" | "custom";
    createdAt: number;
}

interface HotToken {
    tokenContractAddress: string;
    tokenSymbol: string;
    tokenName: string;
    price: string;
    volume24h: string;
    holders: string;
    priceChange24h: string;
    liquidity: string;
    marketCap: string;
}

const SCAN_CHAINS = [
    { id: "196", name: "XLayer", emoji: "⛓️" },
    { id: "1", name: "Ethereum", emoji: "Ξ" },
    { id: "56", name: "BSC", emoji: "🟡" },
    { id: "137", name: "Polygon", emoji: "🟣" },
    { id: "42161", name: "Arbitrum", emoji: "🔵" },
    { id: "8453", name: "Base", emoji: "🔷" },
];

const HOLDER_TAGS = [
    { id: "", label: "holderFilterAll", emoji: "📊" },
    { id: "3", label: "holderFilterSmartMoney", emoji: "💰" },
    { id: "4", label: "holderFilterWhale", emoji: "🐋" },
    { id: "1", label: "holderFilterKOL", emoji: "⭐" },
    { id: "5", label: "holderFilterNewWallet", emoji: "🆕" },
];

const CHAIN_EXPLORERS: Record<string, string> = {
    "196": "https://web3.okx.com/explorer/x-layer",
    "1": "https://etherscan.io",
    "56": "https://bscscan.com",
    "137": "https://polygonscan.com",
    "42161": "https://arbiscan.io",
    "8453": "https://basescan.org",
};

// ===================== TYPES =====================
interface ScannedWallet {
    observedBlock?:number;isContract?:boolean;hasToken?:boolean;checkedToken?:string;sourceChain?:string;
    address: string;
    balances: { OKB: string; USDT: string; BANMAO?: string };
    hasBalance: boolean;
}
interface HistoryEntry {
    verified?:boolean;
    token?: string;
    symbol?: string;
    id: string;
    timestamp: number;
    totalRecipients: number;
    successCount: number;
    failCount: number;
    totalSent: string;
    amountPerWallet: string;
    results: SendResult[];
}
interface AddressGroup {
    name: string;
    addresses: string[];
    createdAt: number;
}
interface AirdropPanelProps {
    t: (key: string) => string;
    lang: string;
    playClick: () => void;
    playHover: () => void;
    playSuccess: () => void;
    playError: () => void;
}

type AirdropTab = "manual" | "scan" | "csv";
type AirdropStep = "input" | "preview" | "sending" | "done";
type AmountMode = "equal" | "custom";

// ===================== HELPERS =====================
function loadStorage<T>(key: string, fallback: T): T {
    try { const r = localStorage.getItem(key); return r ? JSON.parse(r) : fallback; } catch { return fallback; }
}
function saveStorage(key: string, data: any) {
    try { localStorage.setItem(key, JSON.stringify(data)); } catch { /* quota */ }
}
function formatNum(n: number) {
    return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function parseCSVContent(text: string): { address: string; amount?: string }[] {
    const results: { address: string; amount?: string }[] = [];
    // Strip BOM (Excel adds this) and normalize
    const cleaned = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (const line of cleaned.split('\n')) {
        if (!line.trim()) continue;
        // Strip quotes from each field, handle Excel quoting
        const parts = line.split(/[,;\t]+/).map(s => s.trim().replace(/^"|"$/g, ''));
        // Find address (0x + 40 hex chars)
        const addrPart = parts.find(p => /^0x[a-fA-F0-9]{40}$/i.test(p));
        if (addrPart) {
            const match = addrPart.match(/0x[a-fA-F0-9]{40}/i);
            if (match) {
                // Lowercase for viem isAddress (rejects ALL-CAPS from Excel)
                const addr = match[0].toLowerCase();
                if (isAddress(addr)) {
                    // Find amount — support: 123.45, 123, 1.23e5, quoted numbers
                    const amountPart = parts.find(p => {
                        if (p === addrPart) return false;
                        const cleaned = p.replace(/"/g, '').replace(/,/g, '').trim();
                        return /^\d+(\.\d+)?(e[+-]?\d+)?$/i.test(cleaned);
                    });
                    const amt = amountPart ? amountPart.replace(/"/g, '').replace(/,/g, '').trim() : undefined;
                    results.push({ address: addr, amount: amt });
                }
            }
        }
    }
    return results;
}

function generateResultCSV(results: SendResult[]): string {
    return "Address,Amount,Status,TxHash,Error\n" + results.map(r =>
        `${r.address},${r.amount},${r.success ? "Success" : r.unconfirmed ? "Unconfirmed" : "Failed"},${r.txHash || ""},${r.error || ""}`
    ).join("\n");
}

const passthroughImageLoader = ({ src }: { src: string }) => src;

function downloadFile(content: string, filename: string) {
    const blob = new Blob([content], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ===================== COMPONENT =====================
export default function AirdropPanel({ t, lang, playClick, playHover, playSuccess, playError }: AirdropPanelProps) {
    const { address, isConnected, chainId:walletChain } = useAccount();
    const tokenClient = usePublicClient({ chainId: 196 });

    // === Session persistence helper ===
    const SESSION_KEY = "banmao_airdrop_session";
    const loadSession = () => { try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
    const saveSession = useCallback((data: Record<string, any>) => {
        try {
            const prev = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null") || {};
            sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...prev, ...data }));
        } catch {}
    }, []);
    const saved = useRef(loadSession());
    const [quantum, setQuantum] = useState(saved.current?.quantum === true);
    const price=useOKBPrice();
    const [kind, setKind] = useState<Kind>(()=>[1,2,3].includes(saved.current?.kind)?saved.current.kind:0);
    const [collection, setCollection] = useState<string>(()=>saved.current?.collection??"");
    const [nativeEqual,setNativeEqual]=useState(!saved.current?.rawRows);
    const [rawRows, setRawRows] = useState<string>(()=>saved.current?.rawRows??"");
    const assetDrafts=useRef(new Map<Kind,{topUp:string;rawRows:string;collection:string;nativeEqual:boolean}>());
    const [topUp, setTopUp] = useState<string>(()=>saved.current?.topUp??"");
    const [showAllAmounts, setShowAllAmounts] = useState(false);
    // Never resume a custom-token preview with BANMAO silently substituted.
    const customDraft = isAddress(saved.current?.tokenAddress ?? "") && saved.current.tokenAddress.toLowerCase() !== BANMAO_TOKEN;

    // State (with session restore)
    const [activeTab, setActiveTab] = useState<AirdropTab>(() => saved.current?.activeTab || "manual");
    const [phase,setPhase]=useState(0);
    const [chosen,setChosen]=useState(false);
    const [tokenLogo,setTokenLogo]=useState("");
    const lookupId=useRef(0);
    const [step, setStep] = useState<AirdropStep>("input");
    const [amountMode, setAmountMode] = useState<AmountMode>(() => saved.current?.amountMode || "equal");
    const [addressInput, setAddressInput] = useState(() => saved.current?.addressInput || "");
    const [parsedAddresses, setParsedAddresses] = useState<string[]>(() => saved.current?.parsedAddresses || []);
    const [invalidAddresses, setInvalidAddresses] = useState<string[]>([]);
    const [duplicateCount, setDuplicateCount] = useState(0);
    const [duplicateAddresses, setDuplicateAddresses] = useState<string[]>([]);

    // Segmentation logic
    const [useSegment, setUseSegment] = useState(false);
    const [segmentSize, setSegmentSize] = useState(5000);
    const [segmentPage, setSegmentPage] = useState(0);

    // CSV Tracking
    const [csvFileHistory, setCsvFileHistory] = useState<{name: string, ts: number, size: string}[]>(() => { try { return JSON.parse(localStorage.getItem("banmao_csv_history") || "[]"); } catch { return []; } });
    const [currentCsvFile, setCurrentCsvFile] = useState<{name: string, size: string} | null>(null);

    const [customAmounts, setCustomAmounts] = useState<Map<string, string>>(() => { try { return new Map(Object.entries(saved.current?.customAmounts || {})); } catch { return new Map(); } });
    const [amountPerWallet, setAmountPerWallet] = useState(() => saved.current?.amountPerWallet || "");
    const [scannedWallets, setScannedWallets] = useState<ScannedWallet[]>(()=>Array.isArray(saved.current?.scanDraft)?saved.current.scanDraft.filter((w:ScannedWallet)=>w?.balances&&typeof w.address==="string"&&isAddress(w.address)):[]);
    const scannedWalletsRef = useRef<ScannedWallet[]>(scannedWallets);
    const [selectedWallets, setSelectedWallets] = useState<Set<string>>(()=>new Set(scannedWallets.map(w=>w.address)));
    const [recipientSearch, setRecipientSearch] = useState("");
    const [isScanning, setIsScanning] = useState(false);
    const [scanError, setScanError] = useState("");
    const WALLET_CHAINS = [
        { key: "xlayer", name: "XLayer", icon: "🟠" },
        { key: "ethereum", name: "Ethereum", icon: "🔷" },
        { key: "bsc", name: "BSC", icon: "🟡" },
        { key: "polygon", name: "Polygon", icon: "🟣" },
        { key: "arbitrum", name: "Arbitrum", icon: "🔵" },
        { key: "optimism", name: "Optimism", icon: "🔴" },
        { key: "base", name: "Base", icon: "🔵" },
        { key: "avalanche", name: "Avalanche", icon: "🔺" },
    ];
    const [scanChain, setScanChain] = useState("xlayer");
    const [historyPage,setHistoryPage]=useState(0);
    const [showHistory, setShowHistory] = useState(false);
    const [history, setHistory] = useState<HistoryEntry[]>([]);
    const [addressBook, setAddressBook] = useState<AddressGroup[]>([]);
    const [showBook, setShowBook] = useState(false);
    const [newGroupName, setNewGroupName] = useState("");
    const [csvDragOver, setCsvDragOver] = useState(false);
    const [toasts, setToasts] = useState<{id: number; msg: string; ts: number}[]>([]);
    const toastIdRef = useRef(0);
    const [scanCount, setScanCount] = useState(0);
    // Scan progress tracking
    const [scanProgress, setScanProgress] = useState<{scannedBlocks: number; totalBlocks: number; walletsFound: number} | null>(null);
    // Enhanced scan statistics dashboard
    const [scanStats, setScanStats] = useState<{
        totalBlocksScanned: number;
        walletsSkipped: number;
        walletsChecked: number;
        scanStartTime: number | null;
        scanSpeed: number;
        bestRound: number;
        hitRate: number;
        lastRoundFound: number;
        lastRoundSkipped: number;
    }>({ totalBlocksScanned: 0, walletsSkipped: 0, walletsChecked: 0, scanStartTime: null, scanSpeed: 0, bestRound: 0, hitRate: 100, lastRoundFound: 0, lastRoundSkipped: 0 });
    const [scanActivityLog, setScanActivityLog] = useState<{time: string; blockRange: string; found: number; skipped: number; total: number}[]>([]);
    const [showActivityLog, setShowActivityLog] = useState(false);
    const scanStatsRef = useRef(scanStats);
    scanStatsRef.current = scanStats;
    // Lifetime persistent stats
    const [lifetimeStats, setLifetimeStats] = useState<{totalBlocks: number; totalWallets: number; totalSessions: number; totalSkipped: number} | null>(null);
    const [autoScanActive, setAutoScanActive] = useState(false);
    const autoScanRef = useRef<boolean>(false);
    const [expandedWallet, setExpandedWallet] = useState<string | null>(null);
    // New state: blacklist, templates, OKB balance
    const [blacklist, setBlacklist] = useState<Set<string>>(new Set());
    const [showBlacklist, setShowBlacklist] = useState(false);
    const [blacklistInput, setBlacklistInput] = useState("");
    const [templates, setTemplates] = useState<AirdropTemplate[]>([]);
    const [showTemplates, setShowTemplates] = useState(false);
    const [newTemplateName, setNewTemplateName] = useState("");
    const [tokenAddress, setTokenAddress] = useState<Address>(BANMAO_TOKEN);
    const [tokenSymbol, setTokenSymbol] = useState("BANMAO");
    const [tokenDecimals, setTokenDecimals] = useState(18);
    const [baseUnitsOnly, setBaseUnitsOnly] = useState(false);
    const [rawCandidate, setRawCandidate] = useState<Address | null>(null);
    const [recentTokens,setRecentTokens]=useState<{tokenAddress:string;symbol:string}[]>([]);
    useEffect(()=>setRecentTokens(loadStorage("banmao_recent_tokens",[])),[]);
    const [showTokenSelector, setShowTokenSelector] = useState(false);
    const [customTokenInput, setCustomTokenInput] = useState("");
    const [tokenLoading, setTokenLoading] = useState(false);
    const [tokenError, setTokenError] = useState("");
    const [draftNeedsToken, setDraftNeedsToken] = useState(Boolean(customDraft));
    const tokenPending = draftNeedsToken || tokenLoading || (showTokenSelector && !!customTokenInput.trim());

    // QR Scanner state (#6)
    const [showQrScanner, setShowQrScanner] = useState(false);
    const videoRef = useRef<HTMLVideoElement>(null);
    const streamRef = useRef<MediaStream | null>(null);
    const scanIntervalRef = useRef<any>(null);

    // Scheduler state (#7)
    const [scheduledTime, setScheduledTime] = useState("");
    const [scheduleActive, setScheduleActive] = useState(false);
    const [scheduleCountdown, setScheduleCountdown] = useState("");
    const scheduleTimerRef = useRef<any>(null);

    // Holder scanning state
    const [holderChain, setHolderChain] = useState("196");
    const [hotTokens, setHotTokens] = useState<HotToken[]>([]);
    const [hotTokensLoading, setHotTokensLoading] = useState(false);
    const [selectedHotToken, setSelectedHotToken] = useState("");
    const [holderTokenInput, setHolderTokenInput] = useState("");
    const [holderTagFilter, setHolderTagFilter] = useState("");
    const [holderScanning, setHolderScanning] = useState(false);
    const [holderResults, setHolderResults] = useState<{address: string; amount: string}[]>([]);
    const [selectedHolders, setSelectedHolders] = useState<Set<string>>(new Set());
    const [holderMinBalance, setHolderMinBalance] = useState("");
    const [scanMode, setScanMode] = useState<"wallets" | "holders">("wallets");
    // Full holder scan (Transfer events)
    const [fullHolderScanning, setFullHolderScanning] = useState(false);
    const fullHolderAbortRef = useRef(false);
    const [fullHolderProgress, setFullHolderProgress] = useState<{scanned: number; total: number; found: number; transfers: number; pct: number} | null>(null);
    const [holderScanMode, setHolderScanMode] = useState<"top" | "all">("top");

    // Leaderboard & History state
    const [lookupRequest,setLookupRequest]=useState<{hash:string}>();
    const [lbStats, setLbStats] = useState<any>(null);
    const [lbSortBy, setLbSortBy] = useState<"amount" | "recipients" | "airdrops">("amount");
    const access = useMultiSenderRole();
    const rankQuery=useQuery({
        queryKey:["airdrop-ranks",tokenAddress,lbSortBy,address],
        queryFn:()=>panelData<Rank[]>({type:"leaderboard",token:tokenAddress,limit:"20",sort:lbSortBy,wallet:address||""}),
        refetchInterval:60000,retry:1
    });
    const leaderboardData=rankQuery.data||[];
    const [showTrends,setShowTrends]=useState(false);
    const [mobileWorkspace, setMobileWorkspace] = useState<"send" | "leaderboard" | "history">("send");
    useEffect(()=>{
        const showSender=()=>setMobileWorkspace("send");
        window.addEventListener("airdrop:tour",showSender);
        return ()=>window.removeEventListener("airdrop:tour",showSender);
    },[]);
    const [filters,setFilters]=useState(defaults);
    const [scanHead,setScanHead]=useState<number>(()=>Number(saved.current?.scanHead)||0);
    const [walletSearch,setWalletSearch]=useState("");
    const [onlySelected,setOnlySelected]=useState(false);
    // Profile editing state
    const AVATARS = ["🐱", "🦁", "🐯", "🐻", "🦊", "🐼", "🐲", "🦅"];
    const [profileMap, setProfileMap] = useState<Record<string, { name: string; avatar: number; telegram?: string; twitter?: string }>>({});
    const [showProfileEdit, setShowProfileEdit] = useState(false);
    const [profileForm, setProfileForm] = useState({ name: "", avatar: 0, telegram: "", twitter: "" });
    const [profileEditsLeft, setProfileEditsLeft] = useState(3);
    const [viewProfileAddr, setViewProfileAddr] = useState<string | null>(null);
    // Market data states
    const [tokenPrice, setTokenPrice] = useState<number>(0);

    // Current token holder count + liquidity
    const [currentTokenHolders, setCurrentTokenHolders] = useState("");
    const [currentTokenLiquidity, setCurrentTokenLiquidity] = useState("");
    useEffect(() => {
        const controller = new AbortController();
        setCurrentTokenHolders("");
        setCurrentTokenLiquidity("");
        fetch(`/api/okx/token-search?search=${tokenAddress}&chains=196`, { signal: controller.signal })
            .then(r => r.json()).then(data => {
                const token = data.tokens?.find((item: { tokenContractAddress?: string }) =>
                    item.tokenContractAddress?.toLowerCase() === tokenAddress.toLowerCase());
                if (!token || controller.signal.aborted) return;
                setCurrentTokenHolders(Number(token.holders) > 0 ? token.holders : "");
                setCurrentTokenLiquidity(Number(token.liquidity) > 0 ? token.liquidity : "");
            }).catch(() => {});
        return () => controller.abort();
    }, [tokenAddress]);

    // Load lifetime scan stats from localStorage on mount
    useEffect(() => {
        try {
            const saved = localStorage.getItem("airdrop_scan_lifetime");
            if (saved) setLifetimeStats(JSON.parse(saved));
        } catch {}
    }, []);

    // Real-time elapsed timer — freezes when scanning stops
    const [scanElapsed, setScanElapsed] = useState("00:00");
    const scanElapsedFrozenRef = useRef<string>("00:00");
    useEffect(() => {
        if (!scanStats.scanStartTime) { setScanElapsed("00:00"); scanElapsedFrozenRef.current = "00:00"; return; }
        const isActive = isScanning || autoScanActive;
        if (!isActive) {
            // Freeze at current value
            setScanElapsed(scanElapsedFrozenRef.current);
            return;
        }
        const tick = () => {
            const sec = Math.floor((Date.now() - (scanStats.scanStartTime || Date.now())) / 1000);
            const m = Math.floor(sec / 60);
            const s = sec % 60;
            const val = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
            setScanElapsed(val);
            scanElapsedFrozenRef.current = val;
        };
        tick();
        const id = setInterval(tick, 1000);
        return () => clearInterval(id);
    }, [scanStats.scanStartTime, isScanning, autoScanActive]);

    // Wallet balances state (multi-token)
    const [walletTokenBalances, setWalletTokenBalances] = useState<Record<string, {symbol: string; balance: string; valueUsd: string; logoUrl: string; tokenAddress: string; isNative: boolean}[]>>({});
    const [walletTotalValues, setWalletTotalValues] = useState<Record<string, string>>({});
    const [balanceErrors,setBalanceErrors]=useState<Set<string>>(new Set());
    const [walletBalancesLoading, setWalletBalancesLoading] = useState<Set<string>>(new Set());

    // Smart number formatter: comma separators + reasonable decimals
    const fmtBal = (val: string | number): string => {
        const n = typeof val === "string" ? parseFloat(val) : val;
        if (isNaN(n) || n === 0) return "0";
        const abs = Math.abs(n);
        let formatted: string;
        if (abs >= 1_000_000) formatted = (n / 1_000_000).toFixed(2) + "M";
        else if (abs >= 1_000) formatted = n.toLocaleString("en-US", { maximumFractionDigits: 2 });
        else if (abs >= 1) formatted = n.toLocaleString("en-US", { maximumFractionDigits: 4 });
        else if (abs >= 0.0001) formatted = n.toLocaleString("en-US", { maximumFractionDigits: 6 });
        else formatted = n.toExponential(2);
        return formatted;
    };

    const fileInputRef = useRef<HTMLInputElement>(null);
    const { data: banmaoBalance, refetch: refetchBalance } = useBalance({ address, chainId:196, token: tokenAddress as `0x${string}` });
    const { data: okbBalance, refetch:refetchOKB } = useBalance({ address, chainId:196 }); // Native OKB


    const configFileRef = useRef<HTMLInputElement>(null);
    const panelRef = useRef<HTMLDivElement>(null);
    const scrollToPanel = () => { setTimeout(() => panelRef.current?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" }), 80); };

    // Auto-save session state
    useEffect(() => {
        saveSession({
            scanHead,scanDraft:scannedWallets.filter(w=>selectedWallets.has(w.address)),activeTab, step, amountMode, addressInput,kind,collection,rawRows,topUp,
            parsedAddresses, amountPerWallet,
            customAmounts: Object.fromEntries(customAmounts),
            tokenAddress: draftNeedsToken ? saved.current.tokenAddress : tokenAddress, tokenSymbol, tokenDecimals, protocol: "multisender", quantum,
        });
    }, [step, activeTab, amountMode, addressInput, parsedAddresses, amountPerWallet, customAmounts, tokenAddress, tokenSymbol, tokenDecimals, quantum, draftNeedsToken, saveSession,kind,collection,rawRows,topUp,scannedWallets,selectedWallets,scanHead]);

    useEffect(()=>{
        let current=true;
        setLbStats(null);
        const refresh=()=>panelData<NonNullable<typeof lbStats>>({type:"stats",token:tokenAddress}).then(data=>{if(current)setLbStats(data)}).catch(()=>{});
        void refresh();
        const timer=setInterval(refresh,30000);
        return ()=>{current=false;clearInterval(timer)};
    },[tokenAddress]);
    const loadedProfiles=useRef(new Set<string>());
    useEffect(()=>{
        for(const {address:addr} of rankQuery.data||[]){
            if(loadedProfiles.current.has(addr)||!isAddress(addr))continue;
            loadedProfiles.current.add(addr);
            fetch("/api/burn-profiles?address="+addr).then(r=>r.json()).then(pd=>{
                if(pd.success&&pd.profile)setProfileMap(prev=>({...prev,[addr.toLowerCase()]:pd.profile}));
            }).catch(()=>loadedProfiles.current.delete(addr));
        }
    },[rankQuery.data]);
    // Fetch price for the currently selected token — re-runs when tokenAddress changes
    useEffect(() => {
        const controller = new AbortController();
        setTokenPrice(0);
        if (baseUnitsOnly) return;
        const fetchPrice = () => fetch(`/api/okx/price?tokenAddress=${tokenAddress}`, { signal: controller.signal })
            .then(r => r.json()).then(d => { if (!controller.signal.aborted) setTokenPrice(d.success ? parseFloat(d.price) || 0 : 0); })
            .catch(() => { if (!controller.signal.aborted) setTokenPrice(0); });
        fetchPrice();
        const priceInterval = setInterval(fetchPrice, 60000);
        return () => { controller.abort(); clearInterval(priceInterval); };
    }, [tokenAddress, baseUnitsOnly]);
    // Fetch my profile when address changes (no longer overrides history)
    useEffect(() => {
        if (address) {
            fetch(`/api/burn-profiles?address=${address}`).then(r => r.json()).then(d => {
                if (d.success && d.profile) {
                    setProfileMap(prev => ({ ...prev, [address.toLowerCase()]: d.profile }));
                    setProfileForm({ name: d.profile.name || "", avatar: Number(d.profile.avatar) || 0, telegram: d.profile.telegram || "", twitter: d.profile.twitter || "" });
                    setProfileEditsLeft(3 - (Number(d.profile.editCount) || 0));
                }
            }).catch(() => {});
        }
    }, [address]);
    const saveProfile = async () => {
        if (!address) return;
        try {
            const res = await fetch("/api/burn-profiles", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ address, name: profileForm.name, avatar: profileForm.avatar, telegram: profileForm.telegram, twitter: profileForm.twitter }),
            });
            const d = await res.json();
            if (d.success) {
                setProfileMap(prev => ({ ...prev, [address.toLowerCase()]: d.profile }));
                setProfileEditsLeft(d.editsRemaining ?? (3 - (d.editCount || 0)));
                setShowProfileEdit(false);
                showToast(t("profileSaved") || "Profile saved!");
            } else {
                showToast(d.error || t("profileSaveFailed"));
            }
        } catch { showToast(t("profileSaveError")); }
    };

    // Toast helper — supports stacking, progress bar, close button
    const showToast = useCallback((msg: string) => {
        const id = ++toastIdRef.current;
        setToasts(prev => [...prev.slice(-3), { id, msg, ts: Date.now() }]);
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000);
    }, []);
    const dismissToast = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

    // Load storage
    useEffect(() => {
        setHistory(loadStorage<HistoryEntry[]>(STORAGE_HISTORY, []));
        setAddressBook(loadStorage<AddressGroup[]>(STORAGE_BOOK, []));
        setTemplates(loadStorage<AirdropTemplate[]>(STORAGE_TEMPLATES, []));
        const bl = loadStorage<string[]>(STORAGE_BLACKLIST, []);
        setBlacklist(new Set(bl.map(a => a.toLowerCase())));
        setBlacklistInput(bl.join("\n"));
    }, []);

    // Parse addresses (with blacklist filtering)
    const parseAddresses = useCallback((input: string) => {
        if (!input.trim()) { setParsedAddresses([]); setInvalidAddresses([]); setDuplicateCount(0); setDuplicateAddresses([]); setCustomAmounts(new Map()); return; }
        const lines = input.split(/[\n;]+/).flatMap(s=>s.split(/,(?=\s*0x)/i)).map(s => s.trim()).filter(Boolean);
        const valid: string[] = [], invalid: string[] = [], seen = new Set<string>(), amounts = new Map<string, string>(), dupeList: string[] = [];
        let dupes = 0;
        for (const line of lines) {
            const parts = line.split(/[,\t\s]+/);
            const addrStr = parts.find(p => /^0x[a-fA-F0-9]{40}$/.test(p));
            if (addrStr) {
                const match = addrStr.match(/0x[a-fA-F0-9]{40}/);
                if (match) {
                    const norm = match[0].toLowerCase();
                    if (norm === address?.toLowerCase() || blacklist.has(norm) || norm===zeroAddress || norm===distributor.toLowerCase()){invalid.push(line);continue;}
                    if (seen.has(norm)) { dupeList.push(match[0]); continue; }
                    seen.add(norm);
                    if (isAddress(match[0])) {
                        valid.push(match[0]);
                        const amt = parts.find(p => p !== addrStr && /^\d+(\.\d+)?$/.test(p));
                        if (amt) amounts.set(norm, amt);
                    } else invalid.push(line);
                }
            } else if (!/^(address|wallet|recipient)([,\s]|$)/i.test(line)) invalid.push(line);
        }
        setParsedAddresses(valid); setInvalidAddresses(invalid); setDuplicateCount(dupeList.length); setDuplicateAddresses(dupeList); setCustomAmounts(amounts);
    }, [address, blacklist]);

    useEffect(() => { parseAddresses(addressInput); }, [addressInput, parseAddresses]);

    // Recipients
    const getEntries = useCallback((): RecipientEntry[] => {
        let addrs = activeTab === "scan" ? Array.from(selectedWallets) : parsedAddresses;
        if (activeTab === "manual" && useSegment && segmentSize > 0) {
            addrs = addrs.slice(segmentPage * segmentSize, (segmentPage + 1) * segmentSize);
        }
        return addrs.map(a => ({
            address: a,
            amount: amountMode === "custom" && customAmounts.has(a.toLowerCase())
                ? customAmounts.get(a.toLowerCase())! : amountMode==="custom"?"":amountPerWallet,
        }));
    }, [activeTab, parsedAddresses, selectedWallets, amountMode, customAmounts, amountPerWallet, useSegment, segmentSize, segmentPage]);

    const recipientEntries = useMemo(getEntries,[getEntries]);
    const recipients = recipientEntries.map(r => r.address);
    const balanceUnits = banmaoBalance?.value ?? 0n;
    const maxEach = recipients.length ? formatUnits(balanceUnits / BigInt(recipients.length), tokenDecimals) : "0";

    // Remove a single recipient by address
    const removeRecipient = (addr: string) => {
        const norm = addr.toLowerCase();
        if (activeTab === "scan") {
            setSelectedWallets(prev => { const next = new Set(prev); next.delete(addr); next.delete(norm); for (const w of prev) { if (w.toLowerCase() === norm) next.delete(w); } return next; });
        } else {
            // Remove from addressInput text
            const lines = addressInput.split(/\n/);
            const filtered = lines.filter(l => !l.toLowerCase().includes(norm));
            setAddressInput(filtered.join("\n"));
        }
        // Also add to blacklist
        setBlacklist(prev => { const next = new Set(prev); next.add(norm); return next; });
        try {
            const stored = JSON.parse(localStorage.getItem(STORAGE_BLACKLIST) || "[]");
            if (!stored.includes(norm)) stored.push(norm);
            localStorage.setItem(STORAGE_BLACKLIST, JSON.stringify(stored));
        } catch(e) {}
        showToast(`🗑️ ${compact(addr)} — ${t("autoRemoved")}`);
    };

    // -- Handlers --
    // Cursor for paginated XLayer scanning
    const scanCursorRef = useRef<string | null>(null);

    const handleScan = async () => {
        playClick(); setIsScanning(true); setScanError("");
        const roundStartTime = Date.now();
        // Set scan start time if first scan
        if (!scanStatsRef.current.scanStartTime) {
            setScanStats(prev => ({ ...prev, scanStartTime: Date.now() }));
        }
        try {
            let apiUrl: string;
            if (scanChain === "xlayer") {
                const cursorParam = scanCursorRef.current ? `&cursor=${scanCursorRef.current}` : "";
                const tokenParam = `&tokenAddress=${tokenAddress}&tokenDecimals=${tokenDecimals}`;
                apiUrl = `/api/scan-wallets?refresh=true${cursorParam}${tokenParam}&contracts=${Number(filters.contracts)}&holders=${Number(filters.holders)}`;
            } else {
                apiUrl = `/api/scan-wallets-multichain?chain=${scanChain}&refresh=true`;
            }
            const seen = new Set(scannedWalletsRef.current.map(w => w.address.toLowerCase()));
            const res = await fetch(apiUrl, scanChain === "xlayer" ? {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ skip: [...seen].slice(-50000) }),
            } : undefined);
            const data = await res.json();
            if (data.success) {
                if(scanChain==="xlayer"&&data.latestBlock)setScanHead(data.latestBlock);
                // Track blocks scanned this round
                let roundBlocks = 0;
                let blockRangeStr = "";
                if (scanChain === "xlayer") {
                    scanCursorRef.current = data.cursor || null;
                    if (data.scannedRange && data.latestBlock) {
                        const scannedSoFar = data.latestBlock - data.scannedRange.from + 1;
                        roundBlocks = data.scannedRange.to - data.scannedRange.from + 1;
                        blockRangeStr = `${data.scannedRange.from.toLocaleString()}–${data.scannedRange.to.toLocaleString()}`;
                        setScanProgress({ scannedBlocks: scannedSoFar, totalBlocks: 50000, walletsFound: scannedWalletsRef.current.length + (data.wallets?.length || 0) });
                    }
                }

                let newWallets: ScannedWallet[] = (data.wallets || []).filter((w: ScannedWallet) => !seen.has(w.address.toLowerCase()) && w.address.toLowerCase() !== address?.toLowerCase());
                const walletsCheckedThisRound = data.checked ?? newWallets.length;

                // X Layer results have already passed the requested token filter on the server.
                let holdersRemoved = data.holdersRemoved ?? 0;
                if (scanChain !== "xlayer" && newWallets.length > 0) {
                    if (!tokenClient) throw Error("X Layer unavailable");
                    const verifyResults = await Promise.all(newWallets.map(async wallet => {
                        const balance = await tokenClient.readContract({
                            address: tokenAddress, abi: erc20Abi, functionName: "balanceOf",
                            args: [wallet.address as Address], authorizationList: undefined,
                        });
                        return { wallet, hasToken: balance > 0n };
                    }));
                    holdersRemoved = verifyResults.filter(v => v.hasToken).length;
                    newWallets = verifyResults.filter(v => !v.hasToken).map(v => v.wallet);
                    if (holdersRemoved > 0) {
                        showToast(`🔍 ${holdersRemoved} ${(t("scanFilteredBanmao") || "wallets filtered (already hold {token})").replace(/\$BANMAO|\{token\}/g, `$${tokenSymbol}`)}`);
                    }
                }

                // Update scan statistics
                const roundElapsed = (Date.now() - roundStartTime) / 1000;
                const roundFound = newWallets.length;
                setScanStats(prev => {
                    const totalChecked = prev.walletsChecked + walletsCheckedThisRound;
                    const totalSkipped = prev.walletsSkipped + holdersRemoved;
                    const totalBlocks = prev.totalBlocksScanned + roundBlocks;
                    const elapsed = prev.scanStartTime ? (Date.now() - prev.scanStartTime) / 1000 : roundElapsed;
                    const speed = elapsed > 0 ? (scannedWalletsRef.current.length + roundFound) / elapsed : 0;
                    const hitRate = totalChecked > 0 ? ((totalChecked - totalSkipped) / totalChecked) * 100 : 100;
                    return {
                        ...prev,
                        totalBlocksScanned: totalBlocks,
                        walletsSkipped: totalSkipped,
                        walletsChecked: totalChecked,
                        scanSpeed: Math.round(speed * 10) / 10,
                        bestRound: Math.max(prev.bestRound, roundFound),
                        hitRate: Math.round(hitRate * 10) / 10,
                        lastRoundFound: roundFound,
                        lastRoundSkipped: holdersRemoved,
                    };
                });

                // Add activity log entry
                const now = new Date();
                const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}:${now.getSeconds().toString().padStart(2, '0')}`;
                setScanActivityLog(prev => [...prev.slice(-19), { time: timeStr, blockRange: blockRangeStr || "—", found: roundFound, skipped: holdersRemoved, total: scannedWalletsRef.current.length + roundFound }]);

                setScanCount(prev => prev + 1);
                if (!newWallets.length) {
                    setScanError(t("airdropNoNewWallets") + " · " + t("airdropScanMore"));
                } else {
                    const merged = [...scannedWalletsRef.current, ...newWallets];
                    scannedWalletsRef.current = merged;
                    setScannedWallets(merged);
                    showToast(`+${newWallets.length} ${t("airdropNewWalletsFound")} (${merged.length} ${t("airdropScanCount")})`);
                    fetchBatchWalletData(newWallets.map(w => w.address)).catch(() => {});
                }
            } else {
                stopAutoScan();
                setScanError(data.code === "SCAN_RPC" ? t("scanRpcFailure") : data.error || t("airdropScanFailed"));
            }
        } catch {
            stopAutoScan();
            setScanError(t("airdropScanFailed"));
        }
        finally { setIsScanning(false); }
    };

    const clearScanned = () => {
        setOnlySelected(false);setWalletSearch("");setScanHead(0);setFilters(defaults);
        playClick();
        // Save to lifetime stats before clearing
        try {
            const prev = JSON.parse(localStorage.getItem("airdrop_scan_lifetime") || '{"totalBlocks":0,"totalWallets":0,"totalSessions":0,"totalSkipped":0}');
            const updated = {
                totalBlocks: prev.totalBlocks + scanStatsRef.current.totalBlocksScanned,
                totalWallets: prev.totalWallets + scannedWalletsRef.current.length,
                totalSessions: prev.totalSessions + 1,
                totalSkipped: prev.totalSkipped + scanStatsRef.current.walletsSkipped,
            };
            localStorage.setItem("airdrop_scan_lifetime", JSON.stringify(updated));
            setLifetimeStats(updated);
        } catch {}
        // Reset everything
        scannedWalletsRef.current = []; setScannedWallets([]); setSelectedWallets(new Set()); setScanCount(0);
        scanCursorRef.current = null;
        setScanError("");
        setScanStats({ totalBlocksScanned: 0, walletsSkipped: 0, walletsChecked: 0, scanStartTime: null, scanSpeed: 0, bestRound: 0, hitRate: 100, lastRoundFound: 0, lastRoundSkipped: 0 });
        setScanActivityLog([]);
        setScanProgress(null);
        stopAutoScan();
    };

    const startAutoScan = () => {
        autoScanRef.current = true;
        setAutoScanActive(true);
        runAutoScanLoop();
    };
    const stopAutoScan = () => {
        autoScanRef.current = false;
        setAutoScanActive(false);
    };
    const runAutoScanLoop = async () => {
        while (autoScanRef.current) {
            await handleScan();
            if (!autoScanRef.current) break;
            // For XLayer: if cursor is null, we've scanned all 50K blocks — reset to scan from latest block again
            if (scanChain === "xlayer" && !scanCursorRef.current) {
                showToast(t("airdropScanCycleComplete") || "🔄 Scan cycle complete — restarting from latest block...");
                scanCursorRef.current = null; // reset so next handleScan starts from latestBlock
                // Wait 5 seconds before restarting to avoid hammering RPC
                await new Promise(r => setTimeout(r, 5000));
                continue;
            }
            // Wait 2 seconds between pages
            await new Promise(r => setTimeout(r, 2000));
        }
    };

    const toggleWallet = (addr: string) => {
        const s = new Set(selectedWallets); s.has(addr) ? s.delete(addr) : s.add(addr); setSelectedWallets(s);
    };

    const handleCSVFile = (file: File) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            const sizeStr = file.size > 1024 * 1024 ? (file.size / (1024 * 1024)).toFixed(2) + "MB" : (file.size / 1024).toFixed(0) + "KB";
            setCurrentCsvFile({ name: file.name, size: sizeStr });
            const newHist = [{ name: file.name, size: sizeStr, ts: Date.now() }, ...csvFileHistory.filter(h => h.name !== file.name)].slice(0, 5);
            setCsvFileHistory(newHist);
            localStorage.setItem("banmao_csv_history", JSON.stringify(newHist));

            const text = e.target?.result as string;
            const entries = parseCSVContent(text);
            if (entries.length) {
                setActiveTab("manual");
                // Smart CSV: detect if this is a balance export (has OKB/USDT/balance columns) vs airdrop list
                const firstLine = text.split(/\r?\n/)[0]?.toLowerCase() || "";
                const isBalanceExport = /okb|usdt|balance/i.test(firstLine);

                if (!isBalanceExport && entries.some(e => !!e.amount)) {
                    setAmountMode("custom");
                    // Custom mode + non-balance CSV: keep address,amount pairs
                    const hasAmounts = entries.some(e => e.amount);
                    setAddressInput(entries.map(e => e.amount ? `${e.address},${e.amount}` : e.address).join("\n"));
                    showToast(`📊 ${entries.length} ${t("addressesImported")}${hasAmounts ? ` (${t("withAmounts") || "with amounts"})` : ""}`);
                } else {
                    // A balance export must never prefill transfer amounts.
                    setAmountMode("equal");
                    const uniqueAddresses = [...new Set(entries.map(e => e.address))];
                    setAddressInput(uniqueAddresses.join("\n"));
                    showToast(`📊 ${uniqueAddresses.length} ${t("addressesImported")}${isBalanceExport ? " (balances ignored)" : ""}`);
                }
                setActiveTab("manual");
            } else { playError(); showToast(t("csvNoAddresses") || "No valid addresses found in file"); }
        };
        reader.readAsText(file);
    };

    const handleDrop = (e: React.DragEvent) => { e.preventDefault(); setCsvDragOver(false); if (e.dataTransfer.files[0]) handleCSVFile(e.dataTransfer.files[0]); };

    const saveToBook = () => {
        if (!newGroupName.trim() || !parsedAddresses.length) return;
        playClick();
        const updated = [...addressBook, { name: newGroupName.trim(), addresses: parsedAddresses, createdAt: Date.now() }];
        setAddressBook(updated); saveStorage(STORAGE_BOOK, updated); setNewGroupName("");
        showToast(t("airdropCopiedClipboard"));
    };

    const loadFromBook = (g: AddressGroup) => { playClick(); setAddressInput(g.addresses.join("\n")); setActiveTab("manual"); setShowBook(false); };
    const mergeFromBook = (g: AddressGroup) => {
        playClick();
        const existing = addressInput.trim();
        const merged = existing ? existing + "\n" + g.addresses.join("\n") : g.addresses.join("\n");
        setAddressInput(merged); setActiveTab("manual");
        showToast(`+${g.addresses.length} ${t("addressesMerged") || "addresses merged"}`);
    };
    const deleteFromBook = (i: number) => { playClick(); const u = addressBook.filter((_, idx) => idx !== i); setAddressBook(u); saveStorage(STORAGE_BOOK, u); };

    // Blacklist
    const saveBlacklist = (input: string) => {
        setBlacklistInput(input);
        const addrs = input.split(/[\n,;]+/).map(s => s.trim()).filter(s => /^0x[a-fA-F0-9]{40}$/.test(s));
        setBlacklist(new Set(addrs.map(a => a.toLowerCase())));
        saveStorage(STORAGE_BLACKLIST, addrs);
    };

    // Templates
    const saveTemplate = () => {
        if (!newTemplateName.trim()) return;
        playClick();
        const tmpl: AirdropTemplate = { name: newTemplateName.trim(), amount: amountPerWallet, amountMode, createdAt: Date.now() };
        const updated = [...templates, tmpl];
        setTemplates(updated); saveStorage(STORAGE_TEMPLATES, updated); setNewTemplateName("");
        showToast(t("templateSaved"));
    };
    const loadTemplate = (tmpl: AirdropTemplate) => {
        playClick(); setAmountPerWallet(tmpl.amount); setAmountMode(tmpl.amountMode); setShowTemplates(false);
        showToast(t("templateLoaded"));
    };
    const deleteTemplate = (i: number) => { playClick(); const u = templates.filter((_, idx) => idx !== i); setTemplates(u); saveStorage(STORAGE_TEMPLATES, u); };

    const copyText = async (text: string) => {
        try { await navigator.clipboard.writeText(text); } catch {
            const ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;left:-9999px";
            document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta);
        }
    };

    const sendSymbol = kind === 0 ? tokenSymbol : labels[kind];
    const sendToken = kind === 0 ? tokenAddress : kind === 1 ? zeroAddress : collection.trim();
    const sendDecimals = kind === 0 ? tokenDecimals : kind === 1 ? 18 : 0;
    const recordBatch = (results: SendResult[], total: bigint, txHash: Hash, verified:boolean) => {
        const successCount = results.filter(r => r.success).length;
        const entry: HistoryEntry = {
            id: txHash, verified, token: sendToken, symbol: sendSymbol, timestamp: Date.now(), totalRecipients: results.length, successCount,
            failCount: results.length - successCount, totalSent: formatUnits(total, sendDecimals),
            amountPerWallet: kind === 0 && amountMode === "equal" ? amountPerWallet : "custom", results,
        };
        const updated = [entry, ...loadStorage<HistoryEntry[]>(STORAGE_HISTORY, []).filter(h => h.id !== txHash)].slice(0, 50);
        setHistory(updated);setHistoryPage(0);
        saveStorage(STORAGE_HISTORY, updated);
        void refetchBalance();void refetchOKB();
        if (!successCount) return;
        playSuccess();
        if (kind !== 0) return;
        void fetch("/api/airdrop-records", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                sender: address, tokenAddress, tokenSymbol, chain: "196", mode: verified ? "Quantum" : "Standard",
                txBreakdown: [{ txHash, recipientCount: results.length, successCount,
                    failedCount: entry.failCount, totalAmount: total.toString() }],
            }),
        }).catch(() => showToast(t("errNetwork")));
    };

    // Export/Import config (#12)
    const exportConfig = () => {
        playClick();
        const config = { version: 1, blacklist: Array.from(blacklist), templates, addressBook, exportedAt: new Date().toISOString() };
        downloadFile(JSON.stringify(config, null, 2), `banmao_config_${Date.now()}.json`);
        showToast(t("configExported") || "Config exported!");
    };
    const importConfig = (file: File) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const config = JSON.parse(e.target?.result as string);
                if (config.blacklist) { const bl = new Set([...blacklist, ...config.blacklist.map((a: string) => a.toLowerCase())]); setBlacklist(bl); setBlacklistInput(Array.from(bl).join("\n")); saveStorage(STORAGE_BLACKLIST, Array.from(bl)); }
                if (config.templates) { const m = [...templates, ...config.templates.filter((t: any) => !templates.some(e => e.name === t.name))]; setTemplates(m); saveStorage(STORAGE_TEMPLATES, m); }
                if (config.addressBook) { const m = [...addressBook, ...config.addressBook.filter((g: any) => !addressBook.some(e => e.name === g.name))]; setAddressBook(m); saveStorage(STORAGE_BOOK, m); }
                showToast(t("configImported") || "Config imported!");
            } catch { showToast(t("configInvalid")); }
        };
        reader.readAsText(file);
    };

    // Shareable link (#10)
    const generateShareLink = () => {
        playClick();
        const params = new URLSearchParams();
        if (parsedAddresses.length) params.set("addrs", parsedAddresses.join(","));
        if (amountPerWallet) params.set("amt", amountPerWallet);
        params.set("mode", amountMode);
        copyText(`${window.location.origin}/defi/airdrop?${params.toString()}`);
        showToast(t("shareLinkCopied") || "Share link copied!");
    };

    // Parse URL params on mount (#10)
    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const addrs = params.get("addrs");
        const amt = params.get("amt");
        const mode = params.get("mode");
        if (addrs) setAddressInput(addrs.split(",").join("\n"));
        if (amt) setAmountPerWallet(amt);
        if (mode === "custom") setAmountMode("custom");
    }, []);

    // Dashboard stats (#4)
    const dashboardStats = React.useMemo(() => {
        // Use global DB stats (visible to all users) instead of local history
        if (lbStats) {
            return {
                totalDistributed: Number(lbStats.total_amount_raw || 0) / 10**tokenDecimals,
                totalWallets: Number(lbStats.total_recipients || 0),
                totalSessions: Number(lbStats.total_airdrops || 0),
            };
        }
        // Fallback to local history while DB loads
        const assetHistory = history.filter(h => (h.token ?? BANMAO_TOKEN).toLowerCase() === tokenAddress.toLowerCase());
        const totalDistributed = assetHistory.reduce((s, h) => s + parseFloat(h.totalSent.replace(/,/g, "")) || 0, 0);
        const totalWallets = assetHistory.reduce((s, h) => s + h.successCount, 0);
        const totalSessions = assetHistory.length;
        return { totalDistributed, totalWallets, totalSessions };
    }, [lbStats, history, tokenAddress, tokenDecimals]);

    // ========== QR Scanner (#6) ==========
    const startQrScanner = async () => {
        setShowQrScanner(true);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.play();
            }
            // Use BarcodeDetector API if available
            if ("BarcodeDetector" in window) {
                const detector = new (window as any).BarcodeDetector({ formats: ["qr_code"] });
                scanIntervalRef.current = setInterval(async () => {
                    if (!videoRef.current) return;
                    try {
                        const barcodes = await detector.detect(videoRef.current);
                        for (const barcode of barcodes) {
                            const val = barcode.rawValue;
                            const match = val.match(/0x[a-fA-F0-9]{40}/);
                            if (match && isAddress(match[0])) {
                                const addr = match[0];
                                // #6: Check if already in list before appending
                                setAddressInput(prev => {
                                    const existing = prev.toLowerCase().split(/\s+/);
                                    if (existing.includes(addr.toLowerCase())) return prev; // skip dupe
                                    return prev ? `${prev}\n${addr}` : addr;
                                });
                                playSuccess();
                                showToast(`${t("qrDetected") || "Address detected"}: ${compact(addr)}`);
                                // Don't stop scanner - allow continuous scanning
                                return;
                            }
                        }
                    } catch {}
                }, 500);
            } else {
                showToast(t("qrNotSupported") || "QR scanning requires Chrome/Edge browser");
            }
        } catch (err: any) {
            showToast(t("qrCameraError") || "Camera access denied");
            setShowQrScanner(false);
        }
    };
    const stopQrScanner = () => {
        if (scanIntervalRef.current) { clearInterval(scanIntervalRef.current); scanIntervalRef.current = null; }
        if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
        setShowQrScanner(false);
    };

    // ========== Scheduler (#7) ==========
    const startSchedule = () => {
        if (!scheduledTime || !canReview) return;
        const target = new Date(scheduledTime).getTime();
        if (target <= Date.now()) { showToast(t("schedulePast") || "Time must be in the future"); return; }
        setScheduleActive(true);
        playClick();
        const update = () => {
            const remaining = target - Date.now();
            if (remaining <= 0) {
                clearInterval(scheduleTimerRef.current);
                setScheduleActive(false);
                setScheduleCountdown("");
                if(reviewAllowed.current)setStep("preview");
                scrollToPanel();
                return;
            }
            const h = Math.floor(remaining / 3600000);
            const m = Math.floor((remaining % 3600000) / 60000);
            const s = Math.floor((remaining % 60000) / 1000);
            setScheduleCountdown(`${h}h ${m}m ${s}s`);
        };
        update();
        scheduleTimerRef.current = setInterval(update, 1000);
    };
    const cancelSchedule = () => {
        if (scheduleTimerRef.current) clearInterval(scheduleTimerRef.current);
        setScheduleActive(false);
        setScheduleCountdown("");
        showToast(t("scheduleCancelled") || "Schedule cancelled");
    };
    // Cleanup on unmount
    useEffect(() => () => {
        autoScanRef.current = false;
        if (scheduleTimerRef.current) clearInterval(scheduleTimerRef.current);
        stopQrScanner();
    }, []);

    const selectToken = (contract: Address, symbol: string, decimals: number, raw = false, logo="") => {
        setTokenLogo(logo);
        if(contract.toLowerCase()!==tokenAddress.toLowerCase()){setAmountPerWallet("");setChosen(false);}
        setTopUp("");
        setBaseUnitsOnly(raw);
        setRawCandidate(null);
        setTokenAddress(contract);
        setTokenPrice(0);
        if(contract!==BANMAO_TOKEN){
            const next=[{tokenAddress:contract,symbol},...recentTokens.filter(x=>x.tokenAddress.toLowerCase()!==contract.toLowerCase())].slice(0,6);
            setRecentTokens(next);saveStorage("banmao_recent_tokens",next);
        }
        setTokenSymbol(symbol);
        setTokenDecimals(decimals);
        setTokenError("");
        setCustomTokenInput("");
        setDraftNeedsToken(false);
        setShowTokenSelector(false);
        playClick();
    };

    const resolveCustomToken = async (value = customTokenInput,logo="") => {
        const request=++lookupId.current;
        const contract = value.trim();
        if (!isAddress(contract)) { setTokenError(t("invalidTokenAddress")); return; }
        if (contract.toLowerCase() === BANMAO_TOKEN) return selectToken(BANMAO_TOKEN, "BANMAO", 18);
        setTokenLoading(true);
        setRawCandidate(null);
        setTokenError("");
        try {
            if (!tokenClient || await tokenClient.getChainId() !== 196) throw Error();
            const erc20 = { address: contract, abi: erc20Abi, authorizationList: undefined } as const;
            const [name, decimals] = await Promise.all([
                tokenClient.readContract({ ...erc20, functionName: "symbol" }).catch(() => ""),
                tokenClient.readContract({ ...erc20, functionName: "decimals" }).catch(() => null),
                tokenClient.readContract({ ...erc20, functionName: "balanceOf", args: [address ?? BANMAO_TOKEN] }),
                tokenClient.readContract({ ...erc20, functionName: "allowance", args: [address ?? BANMAO_TOKEN, distributorConfigured ? distributor : BANMAO_TOKEN] }),
            ]);
            if(request!==lookupId.current)return;
            const symbol = name.trim() || contract;
            if (decimals === null) {
                setRawCandidate(contract);
                return;
            }
            selectToken(contract, symbol, decimals,false,logo);
            showToast(t("tokenLoaded") + " · " + symbol);
        } catch {
            if(request===lookupId.current)setTokenError(t("tokenLoadError"));
        } finally {
            if(request===lookupId.current)setTokenLoading(false);
        }
    };

    // ========== Wallet Balances (Multi-Token) ==========
    // Helper: fetch with 1 retry
    const fetchWithRetry = async (url: string, retries = 1): Promise<any> => {
        for (let attempt = 0; attempt <= retries; attempt++) {
            try {
                const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
                const data = await res.json();
                if (data.success !== false) return data;
                // API returned error — retry after delay
                if (attempt < retries) await new Promise(r => setTimeout(r, 1200));
            } catch {
                if (attempt < retries) await new Promise(r => setTimeout(r, 1200));
            }
        }
        return null;
    };
    const fetchWalletAllBalances = async (walletAddress: string) => {
        const key = walletAddress.toLowerCase();
        setWalletBalancesLoading(prev => { const next = new Set(prev); next.add(key); return next; });
        try {
            // Fetch total value first
            const valData = await fetchWithRetry(`/api/okx/wallet-total-value?address=${walletAddress}&chains=196`);
            if (valData?.success && valData.totalValue != null) {
                setWalletTotalValues(prev => ({ ...prev, [key]: valData.totalValue }));
            }
            // Small delay to respect rate limits
            await new Promise(r => setTimeout(r, 600));
            // Then fetch token balances
            const balData = await fetchWithRetry(`/api/okx/wallet-balances?address=${walletAddress}&chains=196`);
            if (!balData?.success || !Array.isArray(balData.tokens)) throw new Error("balances");
            setWalletTokenBalances(prev => ({ ...prev, [key]: balData.tokens }));
            if (!valData?.success || valData.totalValue == null) throw new Error("total");
            setBalanceErrors(prev=>{const next=new Set(prev);next.delete(key);return next;});
        } catch {
            setBalanceErrors(prev=>new Set(prev).add(key));
        } finally {
            setWalletBalancesLoading(prev => { const next = new Set(prev); next.delete(key); return next; });
        }
    };
    // Batch fetch: sequential (1 wallet at a time) with delay to avoid rate limits
    const fetchBatchWalletData = async (addresses: string[]) => {
        for (let i = 0; i < addresses.length; i++) {
            await fetchWalletAllBalances(addresses[i]);
            // Delay between wallets
            if (i < addresses.length - 1) await new Promise(r => setTimeout(r, 1200));
        }
    };

    // ========== Holder Scanning ==========
    const fetchHotTokens = useCallback(async (chain: string, signal: AbortSignal) => {
        setHotTokensLoading(true);
        setHotTokens([]);
        try {
            const res = await fetch(`/api/okx/hot-tokens?chainIndex=${chain}`, { signal });
            const data = await res.json();
            if (signal.aborted) return;
            if (data.success && data.tokens) {
                setHotTokens(data.tokens);
            } else {
                showToast(t("hotTokensEmpty") || "No trending tokens found");
            }
        } catch {
            if (signal.aborted) return;
            showToast(t("hotTokensEmpty") || "Failed to load tokens");
        }
        setHotTokensLoading(false);
    }, [showToast, t]);

    const handleChainChange = (chain: string) => {
        playClick();
        setHolderChain(chain);
        setHolderTokenInput("");
        setHotTokens([]);
        setHolderResults([]);
        setSelectedHotToken("");
        setSelectedHolders(new Set());
        setHolderMinBalance("");
    };

    // Keep holder discovery separate from the send token. No suggestions until the user searches.
    const searchHolders = scanMode === "holders" && !!holderTokenInput.trim() && !/^0x/i.test(holderTokenInput.trim());
    useEffect(() => {
        if (!searchHolders) return;
        const controller = new AbortController();
        void fetchHotTokens(holderChain, controller.signal);
        return () => controller.abort();
    }, [searchHolders, holderChain, fetchHotTokens]);

    const scanHolders = async (tokenAddr?: string) => {
        const addr = tokenAddr || selectedHotToken || holderTokenInput;
        if (!addr) { showToast(t("invalidTokenAddress") || "Enter a token address"); return; }
        playClick();
        setHolderScanning(true);
        setHolderResults([]);
        setSelectedHolders(new Set());
        setHolderMinBalance("");
        try {
            let url = `/api/okx/holders?chainIndex=${holderChain}&tokenContractAddress=${addr}`;
            if (holderTagFilter) url += `&tagFilter=${holderTagFilter}`;
            const res = await fetch(url);
            const data = await res.json();
            if (data.success && data.holders) {
                const holders = data.holders.map((h: any) => ({
                    address: h.holderWalletAddress,
                    amount: h.holdAmount || "0",
                })).filter((h: any) => h.address && h.address !== "0x0000000000000000000000000000000000000000");
                setHolderResults(holders);
                if (holders.length > 0) {
                    playSuccess();
                    showToast(`${holders.length} ${t("holdersFound") || "holders found"}`);
                } else {
                    showToast(t("hotTokensEmpty") || "No holders found");
                }
            } else {
                showToast(data.error || "Failed");
            }
        } catch {
            showToast(t("scanHoldersFailed"));
            playError();
        }
        setHolderScanning(false);
    };

    // Scan ALL holders via Transfer event logs (paginated, real-time display, auto-loop)
    const scanAllHolders = async (tokenAddr?: string) => {
        const addr = tokenAddr || selectedHotToken || holderTokenInput;
        if (!addr) { showToast(t("invalidTokenAddress") || "Enter a token address"); return; }
        playClick();
        fullHolderAbortRef.current = false;
        setFullHolderScanning(true);
        setFullHolderProgress(null);
        // Don't clear holderResults — preserve existing holders for resume
        // Pre-load existing results into the maps for deduplication
        const allAddresses = new Set<string>();
        const verifiedMap = new Map<string, {address: string; amount: string}>();
        for (const h of holderResults) {
            allAddresses.add(h.address.toLowerCase());
            verifiedMap.set(h.address.toLowerCase(), h);
        }
        let totalTransfers = 0;
        const BATCH = 5000;
        const tokenAddrLower = addr.toLowerCase();

        try {
            // Smart Scan: Find first block with Transfer events (binary search)
            showToast("🔍 Smart Scan — finding first transfer...");
            const smartRes = await fetch(`/api/scan-all-holders?tokenAddress=${addr}&chainIndex=${holderChain}&findFirstTransfer=true`);
            const smartData = await smartRes.json();
            if (!smartData.success) { showToast(smartData.error || "Failed"); setFullHolderScanning(false); return; }

            let latestBlock = smartData.latestBlock;
            let fromBlock = smartData.firstBlock || Math.max(0, latestBlock - 500000);
            const totalRange = latestBlock - fromBlock;
            showToast(`✅ Token activity starts at block ${fromBlock.toLocaleString()} (saved ${((1 - totalRange / latestBlock) * 100).toFixed(0)}% scan time)`);

            setFullHolderProgress({ scanned: 0, total: totalRange, found: 0, transfers: 0, pct: 0 });

            // Phase 1: Scan Transfer logs + verify balances in real-time
            while (!fullHolderAbortRef.current) {
                if (fromBlock > latestBlock) {
                    // Auto-loop: refresh latestBlock and continue
                    showToast(`🔄 ${t("airdropScanCycleComplete") || "Cycle complete"} — ${allAddresses.size} ${t("holdersFound") || "addresses"}`);
                    await new Promise(r => setTimeout(r, 3000));
                    const refreshRes = await fetch(`/api/scan-all-holders?tokenAddress=${addr}&chainIndex=${holderChain}&fromBlock=0&batchSize=1`);
                    const refreshData = await refreshRes.json();
                    if (!refreshData.success) break;
                    latestBlock = refreshData.latestBlock;
                    fromBlock = Math.max(0, latestBlock - 500000);
                    continue;
                }

                const res = await fetch(`/api/scan-all-holders?tokenAddress=${addr}&chainIndex=${holderChain}&fromBlock=${fromBlock}&batchSize=${BATCH}`);
                const data = await res.json();
                if (!data.success) { showToast(data.error || "Batch failed"); break; }

                // Collect new unique addresses from this batch
                const newAddrs: string[] = [];
                for (const h of (data.holders || [])) {
                    const low = h.toLowerCase();
                    if (!allAddresses.has(low)) {
                        allAddresses.add(low);
                        newAddrs.push(low);
                    }
                }
                totalTransfers += data.transferCount || 0;

                // Verify balances via server-side API (avoids CORS)
                if (newAddrs.length > 0) {
                    for (let i = 0; i < newAddrs.length && !fullHolderAbortRef.current; i += 50) {
                        const chunk = newAddrs.slice(i, i + 50);
                        try {
                            const vRes = await fetch("/api/verify-balances", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ tokenAddress: tokenAddrLower, addresses: chunk, chainIndex: holderChain }),
                            });
                            const vData = await vRes.json();
                            if (vData.success && vData.results) {
                                for (const r of vData.results) {
                                    const bal = BigInt(r.balance);
                                    if (bal > BigInt(0)) {
                                        verifiedMap.set(r.address, { address: r.address, amount: (Number(bal) / (10 ** 18)).toString() });
                                    }
                                }
                            }
                        } catch { /* skip failed verification batch */ }
                        // Update results in real-time
                        const sorted = Array.from(verifiedMap.values()).sort((a, b) => parseFloat(b.amount) - parseFloat(a.amount));
                        setHolderResults(sorted);
                    }
                }

                const scannedSoFar = Math.min(data.scannedRange.to - (latestBlock - totalRange), totalRange);
                setFullHolderProgress({
                    scanned: Math.max(0, scannedSoFar),
                    total: totalRange,
                    found: verifiedMap.size,
                    transfers: totalTransfers,
                    pct: Math.round(Math.max(0, scannedSoFar) / totalRange * 100),
                });

                if (!data.hasMore || !data.nextFromBlock) {
                    fromBlock = latestBlock + 1; // trigger auto-loop
                } else {
                    fromBlock = data.nextFromBlock;
                }
                await new Promise(r => setTimeout(r, 150));
            }

            if (fullHolderAbortRef.current) { showToast(t("airdropScanCancelled") || "Scan stopped"); }
            else { playSuccess(); showToast(`✅ ${verifiedMap.size} holders (${totalTransfers} transfers)`); }
        } catch (e) {
            showToast((t("airdropScanFailed") || "Scan failed") + ": " + (e instanceof Error ? e.message : ""));
            playError();
        }
        setFullHolderScanning(false);
    };

    const stopFullHolderScan = () => { fullHolderAbortRef.current = true; };

    const importHolders = () => {
        const addrs = selectedHolders.size > 0 ? Array.from(selectedHolders) : filteredHolders.map(h => h.address);
        if (!addrs.length) return;
        playClick();
        const existingMap = new Map(scannedWallets.map(w => [w.address.toLowerCase(), w]));
        let added = 0;
        for (const addr of addrs) {
            const key = addr.toLowerCase();
            if (!existingMap.has(key) && key !== address?.toLowerCase()) {
                existingMap.set(key, {
                    address: addr,
                    balances: { OKB: "0", USDT: "0" },
                    hasBalance: true,
                });
                added++;
            }
        }
        const newWallets = Array.from(existingMap.values());
        scannedWalletsRef.current = newWallets;
        setScannedWallets(newWallets);
        // Auto-select imported holders
        const newSelected = new Set(selectedWallets);
        for (const addr of addrs) {
            const canonical = existingMap.get(addr.toLowerCase())?.address;
            if (canonical && canonical.toLowerCase() !== address?.toLowerCase()) newSelected.add(canonical);
        }
        setWalletSearch("");
        setOnlySelected(false);setFilters(defaults);
        setSelectedWallets(newSelected);
        setScanCount(prev => prev + 1);
        showToast(`+${added} ${t("holdersImported") || "holders imported!"}`);
        // Switch to wallets mode so user sees selected addresses
        setScanMode("wallets");
        setSelectedHolders(new Set());
    };

    // Overlap detection: how many scan results already exist in manual/scanned lists
    const holderOverlapCount = useMemo(() => {
        if (!holderResults.length) return 0;
        const existingSet = new Set([
            ...parsedAddresses.map(a => a.toLowerCase()),
            ...scannedWallets.map(w => w.address.toLowerCase()),
        ]);
        return holderResults.filter(h => existingSet.has(h.address.toLowerCase())).length;
    }, [holderResults, parsedAddresses, scannedWallets]);

    // Filtered holders by min balance
    const filteredHolders = useMemo(() => {
        const min = parseFloat(holderMinBalance) || 0;
        if (min <= 0) return holderResults;
        return holderResults.filter(h => parseFloat(h.amount) >= min);
    }, [holderResults, holderMinBalance]);

    // Export holders to CSV
    const exportHoldersCSV = () => {
        const rows = filteredHolders.map(h => `${h.address},${h.amount}`);
        const csv = "address,amount\n" + rows.join("\n");
        const blob = new Blob([csv], { type: "text/csv" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url; a.download = `holders_${holderChain}_${Date.now()}.csv`; a.click();
        URL.revokeObjectURL(url);
        playSuccess();
        showToast(t("csvExported") || "CSV exported!");
    };

    // Get explorer URL for current holder chain
    const getHolderExplorerUrl = (addr: string) => {
        const base = CHAIN_EXPLORERS[holderChain] || CHAIN_EXPLORERS["1"];
        return `${base}/address/${addr}`;
    };

    // ===================== RENDER =====================

    // Toast (stacked with progress bar + close)
    const toastEl = toasts.length > 0 ? (
        <div className="airdrop-toast-stack">
            {toasts.map((t) => (
                <div key={t.id} className="airdrop-toast">
                    <span className="airdrop-toast-msg">{t.msg}</span>
                    <button className="airdrop-toast-close" onClick={() => dismissToast(t.id)}>✕</button>
                    <div className="airdrop-toast-progress" />
                </div>
            ))}
        </div>
    ) : null;

    const needle=walletSearch.trim().toLowerCase();
    const prior=new Set(history.filter(h=>h.token?.toLowerCase()===tokenAddress.toLowerCase()).flatMap(h=>h.results?.filter(r=>r.success).map(r=>r.address.toLowerCase())??[]));
    const visibleWallets=scannedWallets.filter(w=>(!onlySelected||selectedWallets.has(w.address))&&w.address.toLowerCase().includes(needle)&&match(w,filters,prior,balanceErrors.has(w.address.toLowerCase())?undefined:walletTotalValues[w.address.toLowerCase()],scanHead,tokenAddress));
    const hiddenSelected=selectedWallets.size-visibleWallets.filter(w=>selectedWallets.has(w.address)).length;
    const tr=translator(lang);
    const phases=[tr("Tài sản","Asset"),tr("Người nhận","Recipients"),tr("Số lượng","Amount"),tr("Cách gửi","Method"),tr("OKB kèm","Top-up")];
    const finalPhase=kind===1?3:4;
    const scanning=isScanning||autoScanActive||holderScanning||fullHolderScanning;
    const invalidAsset=kind===0?tokenPending||showTokenSelector:kind>=2&&(!isAddress(sendToken)||[zeroAddress,distributor.toLowerCase()].includes(sendToken.toLowerCase()));
    let issue=invalidAsset?tr("Chọn tài sản và kiểm tra địa chỉ hợp đồng.","Select an asset and check its contract address."):"";
    let blockedAt=0;

    let uniqueCount=0;
    let sum=0n;
    if(!issue)try{
        if(kind>=2){
            const items=parseRows(kind,rawRows);
            const ids=items.map(item=>item.id??"");
            if(!ids.length||ids.some(id=>!/^\d{1,78}$/.test(id)||BigInt(id)>=2n**256n))throw Error(tr("Chọn vật phẩm hoặc nhập Token ID hợp lệ.","Select items or enter valid token IDs."));
            if(kind===2&&new Set(ids.map(id=>String(BigInt(id)))).size!==ids.length)throw Error(tr("Không thể gửi cùng một NFT hai lần.","Each ERC-721 ID can only be sent once."));
        }
        blockedAt=1;
        if(phase>=1){
            if(scanning)throw Error(tr("Dừng quét trước khi tiếp tục.","Stop scanning to continue."));
            if(kind===0&&activeTab!=="scan"&&duplicateCount)throw Error(tr("Xóa các ví trùng trước khi tiếp tục.","Remove duplicate addresses to continue."));
            if(kind===0&&activeTab!=="scan"&&invalidAddresses.length)throw Error(tr("Kiểm tra địa chỉ sai, ví bị chặn và địa chỉ của chính bạn.","Check for invalid addresses, blocked wallets or your own address."));
            const rows=kind===0?recipientEntries:parseRows(kind,rawRows);

            uniqueCount=new Set(rows.map(r=>r.address.toLowerCase())).size;
            if(!rows.length)throw Error(tr("Thêm ít nhất một ví nhận.","Add at least one recipient."));
            if(rows.some(r=>blacklist.has(r.address.toLowerCase())))throw Error(tr("Danh sách có ví bị chặn.","Remove blocked recipients."));
            try{prepare(kind,sendToken,sendDecimals,rows.map(r=>({...r,amount:"1"})),"",200,address??zeroAddress,distributor)}
            catch{throw Error(tr("Kiểm tra ví nhận, ví trùng hoặc ví gửi trong danh sách.","Check for invalid or duplicate recipients and your own address."))}
            blockedAt=2;
            if(phase>=2){
                try{sum=prepare(kind,sendToken,sendDecimals,rows,"",200,address??zeroAddress,distributor).reduce((v,b)=>v+totalOf(b),0n)}
                catch{throw Error(tr("Nhập số lượng dương cho từng ví, đúng số chữ số thập phân.","Enter a positive amount for every recipient using the allowed decimals."))}
                if(kind===0&&banmaoBalance&&sum>balanceUnits)throw Error(tr("Số dư token không đủ.","Insufficient token balance."));
                if(kind===1&&okbBalance&&sum>=okbBalance.value)throw Error(tr("Không đủ OKB để gửi và trả gas.","Leave enough OKB for gas."));
            }
            blockedAt=3;
            if(phase>=3&&!chosen)throw Error(tr("Chọn Standard hoặc Quantum để tiếp tục.","Select Standard or Quantum to continue."));
            blockedAt=4;
            if(phase===4&&kind!==1){
                let native:bigint;
                try{native=prepare(kind,sendToken,sendDecimals,rows,topUp,200,address??zeroAddress,distributor).reduce((v,b)=>v+nativeValue(b,0n),0n)}
                catch{throw Error(tr("Kiểm tra số OKB gửi kèm, tối đa 18 chữ số thập phân.","Check the OKB top-up, up to 18 decimal places."))}
                if(native>0n&&okbBalance&&native>=okbBalance.value)throw Error(tr("Không đủ OKB để gửi kèm và trả gas.","Insufficient OKB for top-ups and gas."));
            }
        }
    }catch(e){issue=e instanceof Error&&!e.message.startsWith("CSV")?e.message:tr("Kiểm tra số cột trong từng dòng.","Check the number of columns in each row.")}
    const canReview=phase===finalPhase&&!issue&&(!distributorConfigured||!!address&&walletChain===196);
    const reviewAllowed=useRef(false);
    useEffect(()=>{reviewAllowed.current=canReview},[canReview]);
    const previous=()=>{
        if(!phase||scheduleActive||scanning)return;
        setPhase(Math.min(phase-1,blockedAt));
        scrollToPanel();
    };
    const openTokens=()=>{
        setTokenError("");setRawCandidate(null);setCustomTokenInput("");setShowTokenSelector(true);
    };
    const advance=()=>{
        if(issue||scheduleActive)return;
        if(phase<finalPhase)setPhase(phase+1);
        else if(canReview)setStep("preview");
        else return;
        playClick();scrollToPanel();
    };
    const stepLabels=["stepSetup","stepPreview","stepSending","stepDone"].map(k=>t(k));
    const estimate=<Estimate kind={kind} token={sendToken} symbol={sendSymbol} decimals={sendDecimals}
        quantum={quantum} topUp={topUp} raw={rawRows} entries={recipientEntries} lang={lang}/>;
    const newAirdrop=()=>{
        if(autoScanActive)stopAutoScan();
        setAddressInput("");setParsedAddresses([]);setAmountPerWallet("");setAmountMode("equal");setCustomAmounts(new Map());
        setSelectedWallets(new Set());setCurrentCsvFile(null);setRawRows("");setTopUp("");setCollection("");
        setPhase(0);setChosen(false);setQuantum(false);setNativeEqual(true);setKind(0);selectToken(BANMAO_TOKEN,"BANMAO",18);assetDrafts.current.clear();setUseSegment(false);setSegmentPage(0);setActiveTab("manual");
        setShowHistory(false);setMobileWorkspace("send");setStep("input");scrollToPanel();
    };

    // ---- PREVIEW ----
    if (step === "preview") {
        return <div className="airdrop-panel transfer-review-shell" ref={panelRef}>
            <SendPanel price={price} stepLabels={stepLabels} newAirdrop={newAirdrop} kind={kind} token={sendToken} symbol={sendSymbol} decimals={sendDecimals}
                baseUnitsOnly={kind === 0 && baseUnitsOnly} entries={recipientEntries} lang={lang}
                raw={rawRows} topUp={topUp} blacklist={blacklist}
                onBatch={recordBatch} quantum={quantum} back={() => { setStep("input"); scrollToPanel(); }} />
        </div>;
    }

    // ---- INPUT ----
    const mainPanel = (
        <div className="airdrop-panel" ref={panelRef}>
            {toastEl}

            {/* Compact Header */}
            <div className="airdrop-panel-header-v2">
                {phase>0?<button type="button" className={multiStyles.returnButton} disabled={scheduleActive||scanning} onClick={previous}>
                    <ArrowLeft size={19} aria-hidden/>{tr("Quay lại","Back")}
                </button>:<div className="airdrop-header-left">
                    <AIcon name="parachute" size={20} className="title-icon" />
                    <div>
                        <h3 className="airdrop-panel-title-v2">{t("airdropTitle")}</h3>
                        <p className="airdrop-panel-subtitle-v2">{(t("airdropSubtitle") || "").replace(/\$BANMAO|\{token\}/g, () => sendSymbol)}</p>
                    </div>
                </div>}
                <div className="airdrop-header-utils">
                    <button className="airdrop-util-btn" onClick={generateShareLink} title={t("shareLink") || "Share"}><AIcon name="share" size={14} /></button>
                    <button className="airdrop-util-btn" onClick={exportConfig} title={t("exportConfig") || "Export"}><AIcon name="download" size={14} /></button>
                    <button className="airdrop-util-btn" onClick={() => configFileRef.current?.click()} title={t("importConfig") || "Import"}><AIcon name="upload" size={14} /></button>
                    <input ref={configFileRef} type="file" accept=".json" style={{ display: "none" }} onChange={e => { if (e.target.files?.[0]) importConfig(e.target.files[0]); e.target.value = ""; }} />
                </div>
            </div>

            <div className="compact-progress"><b>{phase+1}/{finalPhase+1} · {phases[phase]}</b><progress value={phase+1} max={finalPhase+1}/></div>
            <ol className={multiStyles.flow} aria-label={tr("Các bước thiết lập","Setup steps")}>
                {phases.slice(0,finalPhase+1).map((title,i)=><li key={i} aria-current={phase===i?"step":undefined} data-past={i<phase}>
                    <span>{i<phase?"✓":i+1}</span>{title}</li>)}
            </ol>
            {phase>0&&<div className={multiStyles.contextBar}>
                <strong>{sendSymbol}</strong>
                {phase>1&&<span>{uniqueCount} {tr("ví",uniqueCount===1?"wallet":"wallets")}</span>}
                {phase>2&&<span>{formatUnits(sum,sendDecimals)} {sendSymbol}</span>}
                {phase>3&&<span>{quantum?"Quantum":"Standard"}</span>}
            </div>}
            {phase===1&&kind===0&&<>
            {/* Data quick-access tabs */}
            <div className="airdrop-data-tabs">
                <button aria-expanded={showHistory} className={`airdrop-data-tab ${showHistory?"active":""}`} onClick={()=>{playClick();setShowHistory(!showHistory);setShowBook(false);setShowBlacklist(false);setShowTemplates(false);}}>
                    <AIcon name="clock" size={13}/><span>{t("airdropHistory")}</span>{history.length>0 && <span className="airdrop-tab-badge">{history.length}</span>}
                </button>
                <button aria-expanded={showBook} className={`airdrop-data-tab ${showBook ? "active" : ""}`} onClick={() => { playClick(); setShowBook(!showBook);setShowHistory(false);setShowBlacklist(false);setShowTemplates(false); }}>
                    <AIcon name="book" size={13} /><span>{t("airdropAddressBook") || "Book"}</span>{addressBook.length > 0 && <span className="airdrop-tab-badge">{addressBook.length}</span>}
                </button>
                <button aria-expanded={showBlacklist} className={`airdrop-data-tab ${showBlacklist ? "active" : ""}`} onClick={() => { playClick(); setShowBlacklist(!showBlacklist);setShowHistory(false);setShowBook(false);setShowTemplates(false); }}>
                    <AIcon name="xCircle" size={13} /><span>{t("blacklistTitle") || "Blacklist"}</span>{blacklist.size > 0 && <span className="airdrop-tab-badge">{blacklist.size}</span>}
                </button>
                <button aria-expanded={showTemplates} className={`airdrop-data-tab ${showTemplates ? "active" : ""}`} onClick={() => { playClick(); setShowTemplates(!showTemplates);setShowHistory(false);setShowBlacklist(false);setShowBook(false); }}>
                    <AIcon name="bookmark" size={13} /><span>{t("templatesTitle") || "Templates"}</span>{templates.length > 0 && <span className="airdrop-tab-badge">{templates.length}</span>}
                </button>
            </div>

            {/* History */}
            {showHistory && (
                <div className="airdrop-history-panel">
                    <div className="airdrop-history-title"><AIcon name="clock" size={15} /> {translator(lang)("Lịch sử trên thiết bị","On this device")}</div>
                    {history.length === 0 ? <div className="airdrop-history-empty">{t("airdropNoHistory") || "No history"}</div> : (
                        <div className="airdrop-history-list">{history.slice(historyPage*10, (historyPage+1)*10).map(h => (
                            <div key={h.id} className={"airdrop-history-item "+multiStyles.historyRow}>
                                <div className="airdrop-history-date">{new Date(h.timestamp).toLocaleDateString()} {new Date(h.timestamp).toLocaleTimeString()}</div>
                                <div className="airdrop-history-stats"><AIcon name="check" size={11} /> {h.successCount} <AIcon name="xCircle" size={11} /> {h.failCount} · {h.totalSent} {h.symbol ?? ""}</div>
                                {h.verified && <span className={multiStyles.badge} data-ok="true">✓ Quantum · ML-DSA-65</span>}
                                {h.results?.length > 0 && <button className="airdrop-select-btn" onClick={() => downloadFile(generateResultCSV(h.results), "banmao-" + h.id + ".csv")}>CSV</button>}
                                {/^0x[0-9a-f]{64}$/i.test(h.id) && <a target="_blank" rel="noreferrer" href={XLAYER_EXPLORER + "/tx/" + h.id}><code title={h.id}>{compact(h.id)}</code></a>}
                            </div>
                        ))}</div>
                    )}
                </div>
            )}

            {showHistory&&history.length>10&&<nav className={multiStyles.pagination} aria-label={t("airdropHistory")}>
                <button disabled={!historyPage} onClick={()=>setHistoryPage(p=>p-1)}>{translator(lang)("Trước","Previous")}</button>
                <span>{historyPage+1} / {Math.ceil(history.length/10)}</span>
                <button disabled={(historyPage+1)*10>=history.length} onClick={()=>setHistoryPage(p=>p+1)}>{translator(lang)("Sau","Next")}</button>
            </nav>}
            {/* Address Book */}
            {showBook && (
                <div className="airdrop-history-panel">
                    <div className="airdrop-history-title"><AIcon name="book" size={15} /> {t("airdropAddressBook") || "Address Book"}</div>
                    {parsedAddresses.length > 0 && (
                        <div className="airdrop-book-save">
                            <input type="text" className="airdrop-book-input" placeholder={t("airdropGroupName") || "Group name..."} value={newGroupName} onChange={e => setNewGroupName(e.target.value)} onKeyDown={e => e.key === "Enter" && saveToBook()} />
                            <button className="airdrop-book-save-btn" onClick={saveToBook}><AIcon name="save" size={13} /> {t("save") || "Save"}</button>
                        </div>
                    )}
                    {addressBook.length === 0 ? <div className="airdrop-history-empty">{t("airdropNoSavedGroups") || "No groups"}</div> : (
                        <div className="airdrop-history-list">{addressBook.map((g, i) => (
                            <div key={i} className="airdrop-book-item">
                                <div className="airdrop-book-info"><span className="airdrop-book-name">{g.name}</span><span className="airdrop-book-count">{g.addresses.length} {t("airdropWallets") || "wallets"}</span></div>
                                <div className="airdrop-book-actions">
                                    <button className="airdrop-select-btn" title={t("loadGroup") || "Load"} onClick={() => loadFromBook(g)}><AIcon name="upload" size={12} /></button>
                                    <button className="airdrop-select-btn" title={t("mergeGroup") || "Merge"} onClick={() => mergeFromBook(g)} style={{ color: "var(--drop-focus)" }}>➕</button>
                                    <button className="airdrop-select-btn" onClick={() => deleteFromBook(i)}><AIcon name="trash" size={12} /></button>
                                </div>
                            </div>
                        ))}</div>
                    )}
                </div>
            )}

            {/* Blacklist */}
            {showBlacklist && (
                <div className="airdrop-history-panel">
                    <div className="airdrop-history-title"><AIcon name="xCircle" size={15} /> {t("blacklistTitle") || "Blacklist"} ({blacklist.size})</div>
                    <p className="airdrop-scan-desc" style={{ marginBottom: 8, fontSize: 11 }}>{t("blacklistDesc")}</p>
                    <textarea
                        className="airdrop-textarea"
                        value={blacklistInput}
                        onChange={e => saveBlacklist(e.target.value)}
                        placeholder={translator(lang)("Nhập mỗi dòng một địa chỉ ví đầy đủ","Enter one full wallet address per line")}
                        rows={4}
                    />
                    {blacklist.size > 0 && <div className="airdrop-stat-valid" style={{ marginTop: 6 }}><AIcon name="check" size={12} /> {blacklist.size} {t("blacklistActive")}</div>}
                </div>
            )}

            {/* Templates */}
            {showTemplates && (
                <div className="airdrop-history-panel">
                    <div className="airdrop-history-title"><AIcon name="bookmark" size={15} /> {t("templatesTitle") || "Templates"}</div>
                    {amountPerWallet && (
                        <div className="airdrop-book-save">
                            <input type="text" className="airdrop-book-input" placeholder={t("templateNamePlaceholder") || "Template name..."} value={newTemplateName} onChange={e => setNewTemplateName(e.target.value)} onKeyDown={e => e.key === "Enter" && saveTemplate()} />
                            <button className="airdrop-book-save-btn" onClick={saveTemplate}><AIcon name="save" size={13} /> {t("save") || "Save"}</button>
                        </div>
                    )}
                    {templates.length === 0 ? <div className="airdrop-history-empty">{t("templatesEmpty")}</div> : (
                        <div className="airdrop-history-list">{templates.map((tmpl, i) => (
                            <div key={i} className="airdrop-book-item">
                                <div className="airdrop-book-info"><span className="airdrop-book-name">{tmpl.name}</span><span className="airdrop-book-count">{tmpl.amount} · {tmpl.amountMode}</span></div>
                                <div className="airdrop-book-actions">
                                    <button className="airdrop-select-btn" title={t("templateLoad")} onClick={() => loadTemplate(tmpl)}><AIcon name="upload" size={12} /></button>
                                    <button className="airdrop-select-btn" title={t("templateDelete")} onClick={() => deleteTemplate(i)}><AIcon name="trash" size={12} /></button>
                                </div>
                            </div>
                        ))}</div>
                    )}
                </div>
            )}
            </>}
            {phase===0&&<>
            <div className={multiStyles.sectionTitle}><strong>{translator(lang)("Chọn tài sản","Select asset")}</strong><span>X Layer</span></div>
            <div className={multiStyles.assets} role="group" aria-label={translator(lang)("Tài sản gửi","Asset")}>
                {labels.map((label,i) => <button type="button" key={label} aria-pressed={kind === i} disabled={scheduleActive || isScanning || tokenLoading} onClick={() => {
                    if(kind === i) return;
                    assetDrafts.current.set(kind,{topUp,rawRows,collection,nativeEqual});
                    const draft=assetDrafts.current.get(i as Kind);
                    setChosen(false);setNativeEqual(draft?.nativeEqual??true);setKind(i as Kind); setTopUp(draft?.topUp??""); setRawRows(draft?.rawRows??""); setCollection(draft?.collection??"");
                }}>
                    {[<Coins key="token" size={18}/>,<Gem key="okb" size={18}/>,<NftIcon key="nft" size={18}/>,<Layers key="items" size={18}/>][i]}
                    <span>{label}<small>{["Token",translator(lang)("Đồng gốc","Native"),"NFT",translator(lang)("NFT theo lô","Multi-token")][i]}</small></span>
                </button>)}
            </div>
            {kind === 0 && <>
            <div className={multiStyles.assetCard}>
                <div className={multiStyles.tokenBar}>
                    <button type="button" className={multiStyles.tokenName} aria-label={tokenSymbol} aria-haspopup="dialog" disabled={tokenLoading||scheduleActive} onClick={openTokens}>
                        <TokenIcon symbol={tokenSymbol} contract={tokenAddress} logo={tokenLogo}/>
                        <span><strong>{tokenSymbol}</strong><small>{tokenPrice>0?"$"+tokenPrice.toFixed(10).replace(/0+$/, "").replace(/\.$/, ""):"ERC-20"}</small></span>
                    </button>
                    <button type="button" className={multiStyles.switchToken} aria-expanded={showTokenSelector} disabled={tokenLoading||scheduleActive} aria-haspopup="dialog" onClick={openTokens}>
                        <ArrowLeftRight size={17} aria-hidden/>{t("changeSendToken")}
                    </button>
                    <span className={multiStyles.chosenBalance} title={banmaoBalance?formatUnits(balanceUnits,tokenDecimals)+" "+tokenSymbol:undefined}>
                        <small>{tr("Số dư","Balance")}</small>
                        <strong>{banmaoBalance?displayBalance(formatUnits(balanceUnits,tokenDecimals)):"—"}</strong>
                        <small>{banmaoBalance&&tokenPrice>0?tokenUSD(Number(formatUnits(balanceUnits,tokenDecimals))*tokenPrice):""}</small>
                    </span>
                </div>
                {tokenAddress!==BANMAO_TOKEN&&<small className={multiStyles.caution}>{tr("Token chưa xác minh. Hãy đối chiếu hợp đồng trước khi gửi.","Unverified token. Check the contract before sending.")}</small>}
                <div className={multiStyles.contractLine}>
                    <a href={XLAYER_EXPLORER+"/token/"+tokenAddress} target="_blank" rel="noopener noreferrer">{tokenAddress} ↗</a>
                    <button type="button" onClick={()=>{copyText(tokenAddress);showToast(t("airdropAddressCopied"))}} aria-label={t("copyTokenAddress")}><AIcon name="copy" size={16}/></button>
                </div>

                <details className={multiStyles.quickStats}>
                    <summary>
                        <span className="token-stats-label">{tr("Chi tiết","Details")} {tokenSymbol} · {formatNum(dashboardStats.totalSessions)} airdrops</span>
                        <span className="token-stats-overview">
                            <span>{tr("Lượt nhận","Transfers")} <b>{formatNum(dashboardStats.totalWallets)}</b></span>
                            <span>Airdrops <b>{formatNum(dashboardStats.totalSessions)}</b></span>
                            <span>{tr("Chi tiết","Details")}</span>
                        </span>
                    </summary>
                    <div><span>Decimals <b>{baseUnitsOnly?"—":tokenDecimals}</b></span><span>{t("dashTotalDistributed")} <b>{formatNum(dashboardStats.totalDistributed)} {tokenSymbol}</b></span>
                    <span>{translator(lang)("Lượt nhận","Transfers")} <b>{formatNum(dashboardStats.totalWallets)}</b></span>
                    <span>Airdrops <b>{formatNum(dashboardStats.totalSessions)}</b></span>
                    {currentTokenHolders&&<span>{translator(lang)("Người giữ","Holders")} <b>{Number(currentTokenHolders).toLocaleString("en-US")}</b></span>}
                    {currentTokenLiquidity&&<span>{translator(lang)("Thanh khoản","Liquidity")} <b>${parseFloat(currentTokenLiquidity).toLocaleString("en-US",{maximumFractionDigits:0})}</b></span>}</div>
                </details>
            </div>
            {showTokenSelector && (
                <TokenPickerDialog lang={lang} close={()=>{lookupId.current++;setTokenLoading(false);setShowTokenSelector(false);setCustomTokenInput("");setTokenError("");setRawCandidate(null)}}>
                    <TokenChoices lang={lang} disabled={tokenLoading||scheduleActive} recent={recentTokens}
                        current={tokenAddress} currentUSD={banmaoBalance?Number(formatUnits(balanceUnits,tokenDecimals))*tokenPrice:undefined} currentBalance={banmaoBalance?formatUnits(balanceUnits,tokenDecimals):undefined}
                        query={customTokenInput} search={v=>{setCustomTokenInput(v);setTokenError("");setRawCandidate(null)}}
                        select={(a,logo)=>{setCustomTokenInput(a);void resolveCustomToken(a,logo)}}/>
                    {tokenLoading&&<small role="status">{translator(lang)("Đang đọc hợp đồng…","Reading contract…")}</small>}
                    {tokenError && <div role="alert" className="token-entry-error">{tokenError}</div>}
                    {rawCandidate && <div className="token-draft-warning" role="status">
                        {t("rawTokenWarning")}
                        <button type="button" onClick={() => selectToken(rawCandidate, "RAW", 0, true)}>{t("useRawToken")}</button>
                    </div>}
                </TokenPickerDialog>
            )}
            {baseUnitsOnly && <div className="token-draft-warning" role="status">{t("rawTokenWarning")} · {tokenAddress}</div>}
            {draftNeedsToken && <div className="token-draft-warning" role="status">
                {t("draftTokenWarning")} <code>{saved.current.tokenAddress}</code>
                <button type="button" disabled={tokenLoading} onClick={() => selectToken(BANMAO_TOKEN, "BANMAO", 18)}>{t("defaultBanmao")}</button>
            </div>}

            </>}
            </>}
            {kind!==0&&phase<=2&&<div className={multiStyles.extra+" "+multiStyles.assetStudio}>
                {phase===2&&kind===2&&<strong>{tr("Mỗi NFT được gửi một lần.","Each NFT is sent once.")}</strong>}
                <AssetStudio price={price} phase={phase} equal={nativeEqual} setEqual={setNativeEqual} key={kind} kind={kind} raw={rawRows} change={setRawRows} lang={lang} balance={okbBalance?.value} collection={collection} choose={setCollection}/>
            </div>}
            {phase===3&&<DistributionPicker lang={lang} kind={kind} chosen={chosen} mode={quantum ? "quantum" : "standard"} locked={scheduleActive} t={t}
                onSelect={mode => { playClick(); setChosen(true);setQuantum(mode === "quantum"); }} />}
            {phase===4&&<>
            <p className={multiStyles.methodNote}>{tr("Gửi thêm OKB để người nhận có thể trả gas. Mức này áp dụng cho mỗi lượt chuyển, kể cả khi một ví nhận nhiều NFT. Chọn Tắt nếu không cần.","Add OKB to help recipients pay for gas. The amount applies to each transfer, including multiple NFTs sent to the same wallet. Choose Off to skip.")}</p>
            {kind !== 1 && <label className={multiStyles.fuel}>
                <Fuel size={18} aria-hidden/>
                <span>{translator(lang)("Gửi kèm OKB","Include OKB")}<small>{translator(lang)("Mỗi lượt chuyển · tùy chọn","Per transfer · optional")}</small></span>
                <span className={multiStyles.fuelAmount}>
                    <input aria-label={translator(lang)("OKB gửi kèm mỗi lượt","Extra OKB per transfer")} inputMode="decimal" placeholder="0.00" value={topUp} onChange={e => setTopUp(e.target.value.trim())}/>
                    <b>OKB</b>
                </span>
            </label>}
            {kind!==1&&<TopUp value={topUp} change={setTopUp} count={kind===0?recipientEntries.length:rawRows.split(/\r?\n/).filter(x=>x.trim()&&!/^address[,;\s]/i.test(x.trim())).length} balance={okbBalance?.value} lang={lang} price={price}/>}
            </>}
            {kind!==0&&((kind===1&&!nativeEqual&&(phase===1||phase===2))||(kind>=2&&phase<=2))&&<div className={multiStyles.extra}>
                <details className={multiStyles.batchImport} hidden={kind===1&&nativeEqual} open={kind===1}><summary>{translator(lang)("Nhập trực tiếp / CSV","Manual input / CSV")}</summary>
                <div className={multiStyles.sectionTitle}><label htmlFor="multi-rows">{translator(lang)("Danh sách người nhận","Recipients")}</label>
                    <label className={multiStyles.upload} htmlFor="multi-file"><FileUp size={16}/> {translator(lang)("Nhập CSV / TXT","Import CSV / TXT")}
                    <input key={kind} id="multi-file" type="file" accept=".csv,.txt" onChange={async e=>{
                        const input=e.currentTarget; const file=input.files?.[0]; input.value="";
                        if(file) try { const text=await file.text(); if(input.isConnected)setRawRows(text); } catch { showToast(t("errNetwork")); }
                    }}/></label>
                </div>
                <small id="multi-format">{translator(lang)("Mỗi dòng một lượt chuyển","One transfer per line")} · {kind===1?"address, OKB":kind===2?"address, tokenId":"address, tokenId, quantity"}</small>
                <textarea aria-describedby="multi-format" id="multi-rows" rows={6} spellCheck={false} placeholder={kind === 1 ? "address,0.001" : kind === 2 ? "address,42" : "address,42,5"} value={rawRows} onChange={e=>setRawRows(e.target.value)}/>

                </details>
            </div>}
            {kind===0&&phase===1&&<>
            {/* Tabs */}
            <div className="airdrop-tabs">
                <button className={`airdrop-tab ${activeTab === "manual" ? "active" : ""}`} aria-pressed={activeTab === "manual"} data-tab="manual" onClick={() => { playClick(); setActiveTab("manual"); }}><AIcon name="edit" size={14} /> {t("airdropManualTab")}</button>
                <button className={`airdrop-tab ${activeTab === "scan" ? "active" : ""}`} aria-pressed={activeTab === "scan"} data-tab="scan" onClick={() => { playClick(); setAmountMode("equal");setActiveTab("scan"); }}><AIcon name="target" size={14} /> {t("airdropScanTab")}</button>
                <button className={`airdrop-tab ${activeTab === "csv" ? "active" : ""}`} aria-pressed={activeTab === "csv"} data-tab="csv" onClick={() => { playClick(); setActiveTab("csv"); }}><AIcon name="file" size={14} /> {t("airdropCsvTab") || "CSV"}</button>
            </div>

            {/* Manual */}
            {activeTab === "manual" && (
                <div className="airdrop-tab-content">
                    <div className="airdrop-input-group">
                        <label className="airdrop-label"><AIcon name="users" size={14} /> {t("airdropAddressLabel")}</label>
                        <textarea className="airdrop-textarea" value={addressInput} onChange={e => setAddressInput(e.target.value)} placeholder={amountMode === "custom" ? "address, 100\naddress, 500" : t("airdropAddressPlaceholder")} rows={6} />
                        <div className="airdrop-address-stats">
                            {parsedAddresses.length > 0 && <span className="airdrop-stat-valid"><AIcon name="check" size={12} /> {parsedAddresses.length} {t("airdropValidAddresses")}</span>}
                            {invalidAddresses.length > 0 && <span className="airdrop-stat-invalid"><AIcon name="xCircle" size={12} /> {invalidAddresses.length} {t("airdropInvalidAddresses")}</span>}
                            {duplicateCount > 0 && <span className="airdrop-stat-dupe" style={{ cursor: "pointer" }} onClick={() => { playClick(); const lines = addressInput.split(/\n|;|,(?=\s*0x)/i).map(s => s.trim()).filter(Boolean); const seen = new Set<string>(); const unique = lines.filter(l => { const m = l.match(/0x[a-fA-F0-9]{40}/i); if (!m) return true; const norm = m[0].toLowerCase(); if (seen.has(norm)) return false; seen.add(norm); return true; }); setAddressInput(unique.join('\n')); showToast(`${duplicateCount} duplicates removed`); }} title="Click to remove duplicates"><AIcon name="refresh" size={12} /> {duplicateCount} {t("airdropDuplicates")}</span>}
                        </div>
                        {/* Duplicate address details */}
                        {duplicateAddresses.length > 0 && (
                            <details style={{ marginTop: 4, fontSize: 11, color: "var(--drop-warning)" }}>
                                <summary style={{ cursor: "pointer" }}>⚠️ {duplicateAddresses.length} {t("airdropDuplicates")}: {t("clickToRemoveDupes") || "click to see"}</summary>
                                <div style={{ maxHeight: 100, overflowY: "auto", marginTop: 4, padding: 4, background: "rgba(249,115,22,0.08)", borderRadius: 6 }}>
                                    {duplicateAddresses.map((a, i) => (
                                        <div key={i} style={{ fontFamily: "monospace", fontSize: 10, color: "var(--drop-muted)", padding: "1px 0" }}>{a}</div>
                                    ))}
                                </div>
                            </details>
                        )}
                        {/* Pagination / Segment UI for Massive Airdrops */}
                        {parsedAddresses.length > 500 && (
                            <div className="airdrop-segment-panel" style={{ marginTop: 12, padding: 12, background: "rgba(168,85,247,0.1)", borderRadius: 8, border: "1px solid rgba(168,85,247,0.3)" }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: useSegment ? 8 : 0 }}>
                                    <span style={{ fontSize: 13, fontWeight: 600, color: "var(--drop-focus)", display: "flex", alignItems: "center", gap: 6 }}><AIcon name="layers" size={14} /> {t("segmentTitle") || "Smart Segmentation"}</span>
                                    <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, cursor: "pointer", color: "var(--drop-muted)" }}>
                                        <input type="checkbox" checked={useSegment} onChange={e => { playClick(); setUseSegment(e.target.checked); }} style={{ accentColor: "var(--drop-focus)" }} />
                                        {t("segmentEnable") || "Bật chia đợt"}
                                    </label>
                                </div>
                                {useSegment && (
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginTop: 10 }}>
                                        <ChoiceMenu label={t("segmentWalletsPerPhase")} value={segmentSize}
                                            onChange={n=>{playClick(); setSegmentSize(n);setSegmentPage(0)}}
                                            options={[1000,2000,5000,10000].map(n=>({value:n,label:n.toLocaleString("en-US")+" "+t("segmentWalletsPerPhase"),icon:Layers}))}/>
                                        <ChoiceMenu label={t("segmentPhase")} value={segmentPage}
                                            onChange={i=>{playClick();setSegmentPage(i)}}
                                            options={Array.from({length:Math.ceil(parsedAddresses.length/segmentSize)},(_,i)=>({
                                                value:i,label:t("segmentPhase")+" "+(i+1)+" ("+(i*segmentSize+1)+" – "+Math.min((i+1)*segmentSize,parsedAddresses.length)+")"
                                            }))}/>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* CSV Upload History & Current File */}
                        {(currentCsvFile || csvFileHistory.length > 0) && (
                            <div className="airdrop-csv-meta" style={{ marginTop: 16 }}>
                                {currentCsvFile && (
                                    <div className="current-csv-info" style={{ padding: 12, background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.3)", borderRadius: 8, marginBottom: 12 }}>
                                        <div style={{ fontSize: 13, color: "var(--drop-focus)", fontWeight: 600, display: "flex", alignItems: "center", gap: 6 }}>📄 {t("csvSourceCurrent") || "Current Data Source"}</div>
                                        <div style={{ fontSize: 13, color: "var(--drop-ink)", marginTop: 4, wordBreak: "break-all" }}>{t("csvFileName") || "File Name"}: <strong>{currentCsvFile.name}</strong> <span style={{ color: "var(--drop-muted)", fontSize: 12 }}>({currentCsvFile.size})</span></div>
                                        <div style={{ fontSize: 11, color: "var(--drop-warning)", marginTop: 6, lineHeight: 1.4 }}>⚠️ <strong>{t("csvPathNoticeTitle") || "Path Privacy Notice"}:</strong> {t("csvPathNoticeBody") || "Web browsers automatically hide the absolute local path of the file from your computer to protect user privacy (Browser Security Sandbox)."}</div>
                                    </div>
                                )}

                                {csvFileHistory.length > 0 && (
                                    <div className="csv-history-list" style={{ padding: 12, background: "rgba(255,255,255,0.03)", borderRadius: 8 }}>
                                        <div style={{ fontSize: 12, color: "var(--drop-muted)", marginBottom: 8, fontWeight: 500 }}>🕒 {t("csvHistoryTitle") || "Recent Used Files History"}</div>
                                        <div style={{maxHeight: "80px", overflowY: "auto"}}>
                                            {csvFileHistory.map((h, i) => (
                                                <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 11, padding: "5px 0", borderBottom: i < csvFileHistory.length - 1 ? "1px solid rgba(255,255,255,0.05)" : "none" }}>
                                                    <div style={{ color: "var(--drop-ink)", whiteSpace: "normal", overflowWrap:"anywhere", maxWidth: "60%" }} title={h.name}>{h.name}</div>
                                                    <div style={{ color: "var(--drop-muted)" }}>{new Date(h.ts).toLocaleString(lang === "vi" ? "vi-VN" : undefined)}</div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* QR Scan button (#6) */}
                        <button className="airdrop-qr-btn" onClick={startQrScanner} onMouseEnter={() => playHover()}>
                            <AIcon name="target" size={14} /> {t("qrScanAddress") || "📷 QR Scan"}
                        </button>
                    </div>
                </div>
            )}

            {/* Scan */}
            {activeTab === "scan" && (
                <div className="airdrop-tab-content">
                    {/* Sub-mode toggle */}
                    <div className="airdrop-scan-mode-toggle">
                        <button className={`airdrop-scan-mode-btn ${scanMode === "wallets" ? "active" : ""}`} onClick={() => { playClick(); setScanMode("wallets"); }}>
                            <AIcon name="target" size={14} /> {t("scanModeWallets") || "Scan Wallets"}
                            <span className="scan-mode-badge">XLayer</span>
                        </button>
                        <button className={`airdrop-scan-mode-btn ${scanMode === "holders" ? "active" : ""}`} onClick={() => { playClick(); setScanMode("holders"); }}>
                            <AIcon name="users" size={14} /> {t("scanModeHolders") || "Scan Holders"}
                            <span className="scan-mode-badge">{t("scanModeMultiChain") || "Multi-Chain"}</span>
                        </button>
                    </div>

                    {/* ═══ Mode 1: Scan Active Wallets (XLayer) ═══ */}
                    {scanMode === "wallets" && (
                        <>
                            <div className="airdrop-scan-header">
                                {!!saved.current?.scanDraft?.length&&scannedWallets.some(w=>saved.current.scanDraft[0]?.address===w.address)&&<small>{translator(lang)("Đã khôi phục ví đã chọn. Số dư quét là ảnh chụp cũ.","Selected wallets restored. Scan balances are snapshots.")}</small>}
                                <ScanTools f={filters} update={setFilters} lang={lang} disabled={isScanning||autoScanActive} xlayer={scanChain==="xlayer"} visible={visibleWallets.map(w=>w.address)} hidden={hiddenSelected} head={scanHead} clearHidden={()=>setSelectedWallets(prev=>new Set(visibleWallets.map(w=>w.address).filter(addr=>prev.has(addr))))} choose={rows=>setSelectedWallets(new Set(rows))}/>
                                <p className="airdrop-scan-desc">{(scanChain === "xlayer" ? filters.holders?"X Layer · "+tokenSymbol : t("airdropScanDesc") : `${t("scanChainDesc") || "Scan"} ${WALLET_CHAINS.find(c => c.key === scanChain)?.name || scanChain} ${t("scanChainDescEnd") || "for active wallets. Addresses without {token} on XLayer will be shown."}`).replace(/\$BANMAO|\{token\}/g, () => `${tokenSymbol}`).replace(/\{token\}/g, `$${tokenSymbol}`)}</p>
                                {/* Chain selector */}
                                <div className="scan-chain-selector">
                                    {WALLET_CHAINS.map(c => (
                                        <button key={c.key} className={`scan-chain-btn ${scanChain === c.key ? "active" : ""}`} disabled={isScanning || autoScanActive} onClick={() => { playClick(); setScanChain(c.key); setFilters(defaults); setScanError(""); }} onMouseEnter={() => playHover()}>
                                            <span className="scan-chain-icon">{c.icon}</span>
                                            <span className="scan-chain-name">{c.name}</span>
                                        </button>
                                    ))}
                                </div>
                                <div className="airdrop-scan-combined-hint">
                                    <div className="scan-hint-icon">💡</div>
                                    <div className="scan-hint-content">
                                        <p className="scan-hint-main"><AIcon name="info" size={12} /> {(t("scanCombinedHint1") || "Wallets that already hold {token} will be automatically excluded. You can scan multiple times to accumulate unique addresses.").replace("{token}", `$${tokenSymbol}`)}</p>
                                        <p className="scan-hint-sub"><AIcon name="bolt" size={12} /> {(t("scanCombinedHint2") || "Each scan explores new blockchain blocks to find active wallets without {token}. Spread {token} and grow the community!").replace(/\{token\}/g, `$${tokenSymbol}`)}</p>
                                    </div>
                                </div>
                                <div className="airdrop-scan-btn-group">
                                    {autoScanActive ? (
                                        <button className="airdrop-scan-btn" style={{ background: "linear-gradient(135deg, #bf302b 0%, #a12621 100%)" }} onClick={stopAutoScan} onMouseEnter={() => playHover()}>
                                            <span className="airdrop-spinner" /> {t("autoScanStop") || "Stop Auto-Scan"} (#{scanCount})
                                        </button>
                                    ) : (
                                        <>
                                            <button className="airdrop-scan-btn" onClick={handleScan} disabled={isScanning || tokenPending} onMouseEnter={() => playHover()}>
                                                {isScanning ? <><span className="airdrop-spinner" /> {t("airdropScanning")} ({WALLET_CHAINS.find(c => c.key === scanChain)?.name})</> : <><AIcon name="target" size={14} /> {scannedWallets.length > 0 ? `${t("airdropScanMore")} (#${scanCount + 1})` : t("airdropScanButton")} — {WALLET_CHAINS.find(c => c.key === scanChain)?.name}</>}
                                            </button>
                                            <button className="airdrop-scan-btn" style={{ background: "linear-gradient(135deg, #06765b 0%, #006046 100%)", flex: "0 0 auto", padding: "0 16px" }} onClick={startAutoScan} disabled={isScanning || tokenPending} onMouseEnter={() => playHover()} title={t("autoScanStart") || "Auto-scan continuously"}>
                                                🔄 {t("autoScanStart") || "Auto"}
                                            </button>
                                        </>
                                    )}
                                    {scannedWallets.length > 0 && (
                                        <button className="airdrop-scan-clear-btn" onClick={clearScanned} onMouseEnter={() => playHover()}>
                                            <AIcon name="trash" size={13} />
                                        </button>
                                    )}
                                </div>
                            </div>
                            {/* ═══ Professional Scan Dashboard ═══ */}
                            {(isScanning || autoScanActive || scannedWallets.length > 0 || scanStats.totalBlocksScanned > 0) && (
                                <div className="scan-dashboard"><details className="drop-scan-details"><summary>{translator(lang)("Chi tiết quét","Scan details")} · {scannedWallets.length} {t("airdropWallets")}</summary>
                                    {/* Stats Grid — 6 cards */}
                                    <div className="scan-stats-grid">
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-focus)"}}>{scannedWallets.length.toLocaleString()}</div>
                                            <div className="scan-stat-label">{t("airdropScanCount") || "Wallets"}</div>
                                        </div>
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-focus)"}}>{scanCount}</div>
                                            <div className="scan-stat-label">{t("airdropScanTimes") || "Rounds"}</div>
                                        </div>
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-warning)"}}>{scanStats.totalBlocksScanned.toLocaleString()}</div>
                                            <div className="scan-stat-label">Blocks</div>
                                        </div>
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-danger)"}}>{scanStats.walletsSkipped.toLocaleString()}</div>
                                            <div className="scan-stat-label">Skipped</div>
                                        </div>
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-warning)"}}>{scanStats.scanSpeed}/s</div>
                                            <div className="scan-stat-label">Speed</div>
                                        </div>
                                        <div className="scan-stat-card">

                                            <div className="scan-stat-value" style={{color: "var(--drop-success)"}}>{scanElapsed}</div>
                                            <div className="scan-stat-label">Elapsed</div>
                                        </div>
                                    </div>

                                    {/* Enhanced Progress Bar with % and ETA */}
                                    {scanProgress && (
                                        <div className="scan-progress-enhanced">
                                            <div className="scan-progress-bar-wrap">
                                                <div className="scan-progress-bar-bg">
                                                    <div className="scan-progress-bar-fill" style={{ width: `${Math.min(100, (scanProgress.scannedBlocks / scanProgress.totalBlocks) * 100)}%` }}>
                                                        {(scanProgress.scannedBlocks / scanProgress.totalBlocks * 100) > 8 && (
                                                            <span className="scan-progress-pct">{Math.round(scanProgress.scannedBlocks / scanProgress.totalBlocks * 100)}%</span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="scan-progress-meta">
                                                    <span>📦 {scanProgress.scannedBlocks.toLocaleString()} / {scanProgress.totalBlocks.toLocaleString()} blocks</span>
                                                    {scanStats.scanSpeed > 0 && scanProgress.scannedBlocks < scanProgress.totalBlocks && (
                                                        <span className="scan-progress-eta">~{Math.ceil((scanProgress.totalBlocks - scanProgress.scannedBlocks) / (scanStats.scanSpeed > 0 ? scanStats.scanSpeed * 60 : 1))} min</span>
                                                    )}
                                                </div>
                                            </div>
                                            {/* Hit Rate Gauge */}
                                            {scanStats.walletsChecked > 0 && (
                                                <div className="scan-hitrate">
                                                    <svg viewBox="0 0 36 36" className="scan-hitrate-svg">
                                                        <path className="scan-hitrate-bg" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
                                                        <path className="scan-hitrate-fill" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke={scanStats.hitRate > 50 ? "var(--drop-success)" : scanStats.hitRate > 20 ? "var(--drop-warning)" : "var(--drop-danger)"} strokeWidth="3" strokeDasharray={`${scanStats.hitRate}, 100`} strokeLinecap="round" />
                                                    </svg>
                                                    <div className="scan-hitrate-text">
                                                        <span className="scan-hitrate-value" style={{color: scanStats.hitRate > 50 ? "var(--drop-success)" : scanStats.hitRate > 20 ? "var(--drop-warning)" : "var(--drop-danger)"}}>{scanStats.hitRate}%</span>
                                                        <span className="scan-hitrate-label">hit rate</span>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Activity Feed */}
                                    {scanActivityLog.length > 0 && (
                                        <div className="scan-feed">
                                            <div className="scan-feed-header" onClick={() => setShowActivityLog(!showActivityLog)}>
                                                <span><AIcon name="list" size={11} /> Activity Log ({scanActivityLog.length})</span>
                                                <span>{showActivityLog ? "−" : "+"}</span>
                                            </div>
                                            {showActivityLog && (
                                                <div className="scan-feed-body">
                                                    {scanActivityLog.slice(-8).map((entry, i) => (
                                                        <div key={i} className="scan-feed-entry" style={{animationDelay: `${i * 0.05}s`}}>
                                                            <span className="scan-feed-time">[{entry.time}]</span>
                                                            <span className="scan-feed-blocks">■ {entry.blockRange}</span>
                                                            <span className="scan-feed-found">+{entry.found}</span>
                                                            {entry.skipped > 0 && <span className="scan-feed-skipped">−{entry.skipped}</span>}
                                                            <span className="scan-feed-total">({entry.total})</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {/* Lifetime Stats Banner */}
                                    {lifetimeStats && lifetimeStats.totalSessions > 0 && (
                                        <div className="scan-lifetime">
                                            <AIcon name="trophy" size={10} /> All-time: {lifetimeStats.totalBlocks.toLocaleString()} blocks · {lifetimeStats.totalWallets.toLocaleString()} wallets · {lifetimeStats.totalSessions} sessions · {lifetimeStats.totalSkipped.toLocaleString()} skipped
                                        </div>
                                    )}
                                </details>
                                </div>
                            )}
                            {scanError && <div className="airdrop-scan-error"><AIcon name="warning" size={14} /> {scanError}</div>}
                            {scannedWallets.length > 0 && (
                                <>
                                    <div className="drop-filters">
                                        <input type="search" value={walletSearch} onChange={e=>setWalletSearch(e.target.value)}
                                            aria-label={translator(lang)("Tìm địa chỉ ví","Find wallet")} placeholder={translator(lang)("Tìm theo địa chỉ ví","Search wallets")}/>
                                        <label><input type="checkbox" checked={onlySelected} onChange={e=>setOnlySelected(e.target.checked)}/>{translator(lang)("Chỉ ví đã chọn","Selected only")}</label>
                                    </div>
                                    <div className="airdrop-scan-actions">
                                        <span className="airdrop-scan-count">{(needle||onlySelected)&&<span>{visibleWallets.length} {translator(lang)("ví hiển thị","shown")} · </span>}<strong>{t("scanSelectedCount")} {selectedWallets.size}/{scannedWallets.length}</strong> · {scannedWallets.length} {t("airdropScanCount")} · {scanCount} {t("airdropScanTimes")}{scanStats.walletsSkipped > 0 ? ` · ${scanStats.walletsSkipped} ${translator(lang)("đã bỏ qua","skipped")}` : ""}</span>
                                        <div className="airdrop-scan-buttons">
                                            <button className="airdrop-select-btn" onClick={() => { playClick(); setSelectedWallets(prev=>new Set([...prev,...visibleWallets.map(w=>w.address)])); }}><AIcon name="checkSmall" size={12} /> {t("airdropSelectAll")}</button>
                                            <button className="airdrop-select-btn" onClick={() => { playClick(); setSelectedWallets(prev=>{const next=new Set(prev);visibleWallets.forEach(w=>next.delete(w.address));return next;}); }}><AIcon name="xCircle" size={12} /> {t("airdropDeselectAll")}</button>
                                            <button className="airdrop-select-btn export" disabled={!visibleWallets.length} onClick={() => {
                                                playClick();
                                                const csv = ["address,OKB,USDT", ...visibleWallets.map(w => `${w.address},${w.balances.OKB || "0"},${w.balances.USDT || "0"}`)];
                                                downloadFile(csv.join("\n"), `scanned_wallets_${Date.now()}.csv`);
                                                showToast(`${visibleWallets.length} ${t("addressesImported")} · CSV`);
                                            }}><AIcon name="download" size={14}/> {t("airdropExportCsv")}</button>
                                        </div>
                                    </div>
                                    <div className="airdrop-wallet-list">
                                        {!visibleWallets.length && <p role="status">{translator(lang)("Không có ví phù hợp","No matching wallets")}</p>}
                                        {visibleWallets.map(w => {
                                            const wKey = w.address.toLowerCase();
                                            const wTokens = walletTokenBalances[wKey] || [];
                                            const wTotal = walletTotalValues[wKey];
                                            const wLoading = walletBalancesLoading.has(wKey);
                                            return (
                                            <div key={w.address} className={`airdrop-wallet-card ${selectedWallets.has(w.address) ? "selected" : ""}`}>
                                                <label className="airdrop-wallet-row">
                                                    <input type="checkbox" checked={selectedWallets.has(w.address)} onChange={()=>{playClick();toggleWallet(w.address);}}/>
                                                    <span className="airdrop-wallet-full-addr" title={w.address}>{compact(w.address)}</span>
                                                    {w.isContract&&<small>Contract</small>}{w.hasToken&&w.checkedToken?.toLowerCase()===tokenAddress.toLowerCase()&&<small>Holder</small>}{w.observedBlock&&<small>#{w.observedBlock}</small>}
                                                </label>
                                                <div className="airdrop-wallet-meta">
                                                    <div className="airdrop-wallet-balances">
                                                        {/* 1. Total Value badge (first position) */}
                                                        {wTotal != null && !balanceErrors.has(wKey) && <span className="wallet-total-value-badge"><AIcon name="chart" size={11} /> ${fmtBal(wTotal)}</span>}
                                                        {/* 2. OKB from scan — always show, styled badge */}
                                                        {w.balances.OKB != null && <span className="wallet-okb-badge"><AIcon name="coins" size={11} /> {fmtBal(w.balances.OKB)} OKB</span>}
                                                        {/* 3. Multi-token chips (top 3, exclude OKB to avoid duplication) */}
                                                        {wTokens.filter(t => t.symbol !== "OKB").slice(0, 3).map(tok => (
                                                            <span key={tok.symbol + tok.tokenAddress} className="airdrop-wallet-bal">
                                                                {tok.logoUrl ? <Image loader={passthroughImageLoader} unoptimized src={tok.logoUrl} alt="" width={14} height={14} className="wallet-token-chip-logo" onError={e => { e.currentTarget.style.display = "none"; }} /> : <AIcon name="coins" size={11} />}
                                                                {fmtBal(tok.balance)} {tok.symbol}
                                                            </span>
                                                        ))}
                                                        {wTokens.filter(t => t.symbol !== "OKB").length > 3 && <span className="airdrop-wallet-bal dim" style={{ cursor: "pointer" }} onClick={(e) => { e.stopPropagation(); setExpandedWallet(expandedWallet === w.address ? null : w.address); }}>+{wTokens.filter(t => t.symbol !== "OKB").length - 3}</span>}
                                                        {wLoading ? <span role="status" className="airdrop-wallet-bal dim">{t("walletLoadingBalances")}</span> : balanceErrors.has(wKey) && <span role="status" className="drop-error">{translator(lang)("Chưa cập nhật đủ số dư. Hãy làm mới.","Incomplete balances. Refresh to retry.")}</span>}
                                                    </div>
                                                    <div className="airdrop-wallet-actions">
                                                        <button className="airdrop-wallet-action-btn" title={t("airdropCopyAddress")} onClick={(e) => { e.stopPropagation(); copyText(w.address); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={12} /></button>
                                                        <a className="airdrop-wallet-action-btn" title={t("airdropViewOnExplorer")} href={`${XLAYER_EXPLORER}/address/${w.address}`} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}><AIcon name="link" size={12} /></a>
                                                        <button className={`airdrop-wallet-action-btn ${wLoading ? "spin-icon" : ""}`} title={translator(lang)("Làm mới số dư","Refresh balances")} onClick={(e) => {
                                                            e.stopPropagation();
                                                            if (!wLoading) fetchWalletAllBalances(w.address);
                                                        }}>{wLoading ? <span className="airdrop-spinner" style={{ width: 12, height: 12 }} /> : <AIcon name="refresh" size={12} />}</button>
                                                        <button className="airdrop-wallet-action-btn" aria-expanded={expandedWallet===w.address} title={t("airdropViewAssets")} onClick={(e) => {
                                                            e.stopPropagation();
                                                            const newAddr = expandedWallet === w.address ? null : w.address;
                                                            setExpandedWallet(newAddr);
                                                            // Lazy-load full balances on expand
                                                            if (newAddr && !wLoading && (!walletTokenBalances[wKey] || balanceErrors.has(wKey))) fetchWalletAllBalances(w.address);
                                                        }}>{expandedWallet===w.address?(translator(lang)("Thu gọn","Collapse")):(translator(lang)("Tài sản","Assets"))}</button>
                                                    </div>
                                                </div>
                                                {expandedWallet === w.address && (
                                                    <div className="airdrop-wallet-detail">
                                                        <div className="airdrop-wallet-detail-title"><AIcon name="wallet" size={13} /> {t("airdropViewAssets")} {wTotal!=null && !balanceErrors.has(wKey) && <span className="wallet-detail-total">· ${parseFloat(wTotal).toFixed(2)} USD</span>}</div>
                                                        {wLoading && <div className="wallet-detail-loading"><span className="airdrop-spinner" /> {t("walletLoadingBalances") || "Loading balances..."}</div>}
                                                        <div className="airdrop-wallet-detail-grid">
                                                            {/* Legacy fallback */}
                                                            {wTokens.length === 0 && !wLoading && (
                                                                <>
                                                                    <div className="airdrop-wallet-asset"><span className="asset-label">OKB</span><span className="asset-value">{fmtBal(w.balances.OKB)}</span></div>
                                                                    <div className="airdrop-wallet-asset"><span className="asset-label">USDT</span><span className="asset-value">${fmtBal(w.balances.USDT)}</span></div>
                                                                </>
                                                            )}
                                                            {/* Full multi-token list */}
                                                            {wTokens.map(tok => (
                                                                <div key={tok.symbol + tok.tokenAddress} className="airdrop-wallet-asset">
                                                                    <span className="asset-label">
                                                                        {tok.logoUrl ? <Image loader={passthroughImageLoader} unoptimized src={tok.logoUrl} alt="" width={16} height={16} className="wallet-asset-logo" onError={e => { e.currentTarget.style.display = "none"; }} /> : null}
                                                                        {tok.symbol}
                                                                    </span>
                                                                    <span className="asset-value">
                                                                        {fmtBal(tok.balance)}
                                                                        {parseFloat(tok.valueUsd) > 0.01 && <span className="asset-usd"> ~${fmtBal(tok.valueUsd)}</span>}
                                                                    </span>
                                                                </div>
                                                            ))}
                                                            {wTokens.length === 0 && !wLoading && !parseFloat(w.balances.OKB) && <div style={{color: '#666', fontSize: 11, padding: 4}}>{t("walletNoTokens") || "No tokens found"}</div>}
                                                        </div>
                                                        <a className="airdrop-wallet-explorer-link" href={`${XLAYER_EXPLORER}/address/${w.address}`} target="_blank" rel="noopener noreferrer">
                                                            <AIcon name="link" size={12} /> {t("airdropViewOnExplorer")}
                                                        </a>
                                                    </div>
                                                )}
                                            </div>
                                        );})}

                                    </div>
                                    {selectedWallets.size > 0 && <button type="button" className="airdrop-scan-btn drop-use-wallets" disabled={!!issue} onClick={advance}>
                                        {lang==="vi"?"Sử dụng "+selectedWallets.size+" ví đã chọn":"Use "+selectedWallets.size+" selected wallets"}
                                    </button>}
                                </>
                            )}
                        </>
                    )}

                    {/* ═══ Mode 2: Scan Token Holders (Streamlined) ═══ */}
                    {scanMode === "holders" && (
                        <>
                            {/* Row 1: Chain selector (compact) */}
                            <div className="airdrop-chain-selector">
                                {SCAN_CHAINS.map(c => (
                                    <button key={c.id} className={`airdrop-chain-pill ${holderChain === c.id ? "active" : ""}`} onClick={() => handleChainChange(c.id)} onMouseEnter={() => playHover()}>
                                        <span className="chain-emoji">{c.emoji}</span> {c.name}
                                    </button>
                                ))}
                            </div>

                            {/* Row 2: Token Selection (collapsible) */}
                            {!selectedHotToken && !isAddress(holderTokenInput) ? (
                                <>
                                    {/* Search input (same style as token selector above) */}
                                    <div className="airdrop-holder-input-row">
                                        <div className="holder-search-input-wrap">
                                            <AIcon name="search" size={13} className="holder-search-icon" />
                                            <input type="text" className="airdrop-book-input holder-search-input" placeholder={t("holderSearchPlaceholder") || "Search by name, symbol or 0x address..."} value={holderTokenInput} onChange={e => { setHolderTokenInput(e.target.value); setSelectedHotToken(""); }} />
                                        </div>
                                    </div>

                                    {holderChain === "196" && !holderTokenInput.trim() && (
                                        <button type="button" className="airdrop-quick-btn" onClick={() => { playClick(); setHolderTokenInput(BANMAO_TOKEN); }}>{t("defaultBanmao")}</button>
                                    )}
                                    {searchHolders && hotTokensLoading && <div className="airdrop-scan-note" style={{ textAlign: "center" }}><span className="airdrop-spinner" /> {t("hotTokensLoading")}</div>}
                                    {searchHolders && hotTokens.length > 0 && (
                                        <div className="holder-token-list">
                                            {hotTokens
                                                .filter(tok => {
                                                    const q = holderTokenInput.trim().toLowerCase();
                                                    return tok.tokenSymbol?.toLowerCase().includes(q) || tok.tokenName?.toLowerCase().includes(q) || tok.tokenContractAddress?.toLowerCase().includes(q);
                                                })
                                                .slice(0, 8).map(tok => (
                                                <div key={tok.tokenContractAddress} className={`holder-token-list-card ${selectedHotToken === tok.tokenContractAddress ? "active" : ""}`} onClick={() => { playClick(); setSelectedHotToken(tok.tokenContractAddress); setHolderTokenInput(""); }}>
                                                    <div className="holder-token-row1">
                                                        <strong className="holder-token-symbol">${tok.tokenSymbol}</strong>
                                                        <span className="holder-token-price-badge">${parseFloat(tok.price || "0") < 0.000001 ? parseFloat(tok.price).toExponential(2) : parseFloat(tok.price || "0") < 0.01 ? parseFloat(tok.price).toFixed(8).replace(/0+$/, '').replace(/\.$/, '') : parseFloat(tok.price).toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                                                    </div>
                                                    <div className="holder-token-addr-full">
                                                        {tok.tokenContractAddress}
                                                        <button className="holder-addr-copy" onClick={(e) => { e.stopPropagation(); copyText(tok.tokenContractAddress); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={11} /></button>
                                                        <a className="holder-addr-copy" href={`https://web3.okx.com/explorer/x-layer/evm/token/${tok.tokenContractAddress.toLowerCase()}`} target="_blank" rel="noopener noreferrer" onClick={e => e.stopPropagation()}><AIcon name="link" size={11} /></a>
                                                    </div>
                                                    <div className="holder-token-stats-row">
                                                        {tok.holders && parseFloat(tok.holders) > 0 && <span className="holder-stat-chip">👛 {parseInt(tok.holders).toLocaleString()} holders</span>}
                                                        {tok.liquidity && parseFloat(tok.liquidity) > 0 && <span className="holder-stat-chip">${parseFloat(tok.liquidity).toLocaleString(undefined, {maximumFractionDigits: 0})} liq</span>}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </>
                            ) : (
                                /* Full token info card (like token selector — screenshot 2) */
                                <div className="holder-token-detail-card">
                                    {selectedHotToken && hotTokens.length > 0 ? (() => {
                                        const tok = hotTokens.find(tk => tk.tokenContractAddress === selectedHotToken);
                                        return tok ? (
                                            <>
                                                <div className="holder-token-row1">
                                                    <strong className="holder-token-symbol">${tok.tokenSymbol}</strong>
                                                    <span className="holder-token-price-badge">${parseFloat(tok.price || "0") < 0.000001 ? parseFloat(tok.price).toExponential(2) : parseFloat(tok.price || "0") < 0.01 ? parseFloat(tok.price).toFixed(8).replace(/0+$/, '').replace(/\.$/, '') : parseFloat(tok.price).toLocaleString(undefined, { maximumFractionDigits: 6 })}</span>
                                                </div>
                                                <div className="holder-token-addr-full">
                                                    {selectedHotToken}
                                                    <button className="holder-addr-copy" onClick={(e) => { e.stopPropagation(); copyText(selectedHotToken); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={11} /></button>
                                                    <a className="holder-addr-copy" href={`https://web3.okx.com/explorer/x-layer/evm/token/${selectedHotToken.toLowerCase()}`} target="_blank" rel="noopener noreferrer"><AIcon name="link" size={11} /></a>
                                                </div>
                                                <div className="holder-token-stats-row">
                                                    {tok.holders && parseFloat(tok.holders) > 0 && <span className="holder-stat-chip">👛 {parseInt(tok.holders).toLocaleString()} holders</span>}
                                                    {tok.liquidity && parseFloat(tok.liquidity) > 0 && <span className="holder-stat-chip">${parseFloat(tok.liquidity).toLocaleString(undefined, {maximumFractionDigits: 0})} liq</span>}
                                                    {tok.marketCap && parseFloat(tok.marketCap) > 0 && <span className="holder-stat-chip">MCap ${(parseFloat(tok.marketCap) / 1e6).toFixed(1)}M</span>}
                                                </div>
                                            </>
                                        ) : (
                                            <div className="holder-token-addr-full">{selectedHotToken}</div>
                                        );
                                    })() : (
                                        <div className="holder-token-addr-full" title={holderTokenInput}>{compact(holderTokenInput)}
                                            <button className="holder-addr-copy" onClick={(e) => { e.stopPropagation(); copyText(holderTokenInput); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={11} /></button>
                                        </div>
                                    )}
                                    {!fullHolderScanning && !holderScanning && (
                                        <button className="holder-change-token-btn" onClick={() => { playClick(); setSelectedHotToken(""); setHolderTokenInput(""); }}>
                                            {t("airdropBack") || "Change"}
                                        </button>
                                    )}
                                </div>
                            )}

                            {/* Row 3: Scan mode toggle + Scan button group (centered, like XLayer pattern) */}
                            {(selectedHotToken || isAddress(holderTokenInput)) && (
                                <>
                                    <div className="holder-scan-mode-toggle">
                                        <button className={`holder-scan-mode-btn ${holderScanMode === "top" ? "active" : ""}`} onClick={() => { playClick(); setHolderScanMode("top"); }}>
                                            {t("scanHolders") || "Quick Scan"}
                                            <span className="holder-mode-badge">API</span>
                                        </button>
                                        <button className={`holder-scan-mode-btn ${holderScanMode === "all" ? "active" : ""}`} onClick={() => { playClick(); setHolderScanMode("all"); }}>
                                            🔍 {t("scanAllHolders") || "Deep Scan"}
                                            <span className="holder-mode-badge">RPC</span>
                                        </button>
                                    </div>

                                    {/* Scan / Stop / Auto button group (centered) */}
                                    <div className="airdrop-scan-btn-group" style={{ justifyContent: "center" }}>
                                        {fullHolderScanning ? (
                                            <button className="airdrop-scan-btn" style={{ background: "linear-gradient(135deg, #bf302b 0%, #a12621 100%)" }} onClick={stopFullHolderScan}>
                                                <span className="airdrop-spinner" /> {t("stopScan") || "Stop"}
                                            </button>
                                        ) : (
                                            <>
                                                <button className="airdrop-scan-btn" onClick={() => holderScanMode === "all" ? scanAllHolders() : scanHolders()} disabled={holderScanning} onMouseEnter={() => playHover()}>
                                                    {holderScanning ? <><span className="airdrop-spinner" /> {t("scanningHolders")}</> : <><AIcon name="target" size={14} /> {holderResults.length > 0 ? `${t("airdropScanMore") || "Scan More"} (#${holderResults.length})` : (holderScanMode === "all" ? (t("scanAllHolders") || "Deep Scan") : t("scanHolders"))}</>}
                                                </button>
                                                {holderScanMode === "all" && (
                                                    <button className="airdrop-scan-btn" style={{ background: "linear-gradient(135deg, #06765b 0%, #006046 100%)", flex: "0 0 auto", padding: "0 16px" }} onClick={() => { fullHolderAbortRef.current = false; scanAllHolders(); }} disabled={holderScanning || fullHolderScanning} onMouseEnter={() => playHover()} title={t("autoScanStart") || "Auto-scan"}>
                                                        🔄 {t("autoScanStart") || "Auto"}
                                                    </button>
                                                )}
                                            </>
                                        )}
                                        {holderResults.length > 0 && !fullHolderScanning && (
                                            <button className="airdrop-scan-clear-btn" onClick={() => { playClick(); setHolderResults([]); setSelectedHolders(new Set()); setFullHolderProgress(null); }} onMouseEnter={() => playHover()}>
                                                <AIcon name="trash" size={13} />
                                            </button>
                                        )}
                                    </div>
                                </>
                            )}

                            {/* Row 5: Progress (only when scanning) */}
                            {fullHolderProgress && (
                                <div className="holder-scan-progress">
                                    <div className="holder-scan-progress-stats">
                                        <div className="holder-progress-stat">
                                            <span className="holder-progress-icon">📦</span>
                                            <span className="holder-progress-val">{fullHolderProgress.scanned.toLocaleString()}</span>
                                            <span className="holder-progress-label">/ {fullHolderProgress.total.toLocaleString()} {t("scanModeWallets") === "Quét Ví" ? "blocks" : "blocks"}</span>
                                        </div>
                                        <div className="holder-progress-stat">
                                            <span className="holder-progress-icon">📋</span>
                                            <span className="holder-progress-val">{fullHolderProgress.transfers.toLocaleString()}</span>
                                            <span className="holder-progress-label">transfers</span>
                                        </div>
                                        <div className="holder-progress-stat">
                                            <span className="holder-progress-icon">👛</span>
                                            <span className="holder-progress-val" style={{color: "var(--drop-success)"}}>{fullHolderProgress.found.toLocaleString()}</span>
                                            <span className="holder-progress-label">holders</span>
                                        </div>
                                    </div>
                                    <div className="scan-progress-bar-bg" style={{marginTop: 8}}>
                                        <div className="scan-progress-bar-fill" style={{ width: `${fullHolderProgress.pct}%` }}>
                                            {fullHolderProgress.pct > 8 && <span className="scan-progress-pct">{fullHolderProgress.pct}%</span>}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Row 6: Results */}
                            {holderResults.length > 0 && (
                                <div className="airdrop-holder-results">
                                    {/* Overlap warning */}
                                    {holderOverlapCount > 0 && (
                                        <div className="airdrop-overlap-warning">
                                            <AIcon name="warning" size={13} /> {holderOverlapCount} {t("holdersOverlap") || "addresses already in your airdrop list"}
                                        </div>
                                    )}

                                    {/* Quick filter tabs + actions bar */}
                                    <div className="airdrop-scan-actions">
                                        <div className="holder-quick-filters">
                                            <button className={`holder-quick-filter ${!holderMinBalance ? "active" : ""}`} onClick={() => setHolderMinBalance("")}>
                                                {t("all") || "All"} ({holderResults.length})
                                            </button>
                                            <button className={`holder-quick-filter ${holderMinBalance === "1000" ? "active" : ""}`} onClick={() => setHolderMinBalance("1000")}>
                                                &gt;1K
                                            </button>
                                            <button className={`holder-quick-filter ${holderMinBalance === "100000" ? "active" : ""}`} onClick={() => setHolderMinBalance("100000")}>
                                                &gt;100K
                                            </button>
                                            <button className={`holder-quick-filter ${holderMinBalance === "1000000" ? "active" : ""}`} onClick={() => setHolderMinBalance("1000000")}>
                                                🐋 &gt;1M
                                            </button>
                                        </div>
                                        <div className="airdrop-scan-buttons">
                                            <button className="airdrop-select-btn" onClick={() => { playClick(); setSelectedHolders(new Set(filteredHolders.map(h => h.address))); }}>
                                                <AIcon name="checkSmall" size={12} /> {t("airdropSelectAll")}
                                            </button>
                                            <button className="airdrop-select-btn" onClick={exportHoldersCSV}>
                                                <AIcon name="file" size={12} /> CSV
                                            </button>
                                        </div>
                                    </div>

                                    {/* Holder list */}
                                    <div className="airdrop-holder-list">
                                        {filteredHolders.map((h, i) => (
                                            <div key={h.address} className={`airdrop-holder-item ${selectedHolders.has(h.address) ? "selected" : ""}`} onClick={() => { playClick(); setSelectedHolders(prev => { const s = new Set(prev); s.has(h.address) ? s.delete(h.address) : s.add(h.address); return s; }); }}>
                                                <div className="airdrop-wallet-check">{selectedHolders.has(h.address) ? <AIcon name="check" size={14} className="text-green" /> : <span className="check-empty" />}</div>
                                                <span className="airdrop-recipient-index">#{i + 1}</span>
                                                <span className="airdrop-wallet-full-addr" title={h.address}>{compact(h.address)}</span>
                                                {parseFloat(h.amount) > 0 && <span className="holder-balance-badge">{parseFloat(h.amount) > 1e6 ? `${(parseFloat(h.amount)/1e6).toFixed(1)}M` : parseFloat(h.amount) > 1e3 ? `${(parseFloat(h.amount)/1e3).toFixed(1)}K` : parseFloat(h.amount).toFixed(2)}</span>}
                                                <div className="holder-item-actions" onClick={e => e.stopPropagation()}>
                                                    <button className="airdrop-wallet-action-btn" aria-label={t("airdropCopyAddress")} onClick={() => { copyText(h.address); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={11} /></button>
                                                    <a className="airdrop-wallet-action-btn" aria-label={t("airdropViewOnExplorer")} href={getHolderExplorerUrl(h.address)} target="_blank" rel="noopener noreferrer"><AIcon name="link" size={11} /></a>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Import bar with Airdrop Now button */}
                                    <div className="airdrop-holder-import-bar">
                                        <span className="airdrop-selected-count"><AIcon name="check" size={13} /> {selectedHolders.size > 0 ? `${selectedHolders.size} ${t("airdropSelected")}` : `${filteredHolders.length} holders`}</span>
                                        <div className="holder-import-actions">
                                            <button className="airdrop-select-btn" onClick={importHolders} style={{ padding: "8px 16px" }}>
                                                <AIcon name="download" size={13} /> {t("importHolders")}
                                            </button>
                                            <button className="airdrop-scan-btn holder-airdrop-now-btn" onClick={() => { importHolders(); }} style={{ padding: "8px 20px", fontSize: 13 }}>
                                                Airdrop
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}

            {/* CSV */}
            {activeTab === "csv" && (
                <div className="airdrop-tab-content">
                    <div className={`airdrop-csv-zone ${csvDragOver ? "drag-over" : ""}`} onDragOver={e => { e.preventDefault(); setCsvDragOver(true); }} onDragLeave={() => setCsvDragOver(false)} onDrop={handleDrop} onClick={() => fileInputRef.current?.click()}>
                        <div className="airdrop-csv-icon"><AIcon name="upload" size={40} /></div>
                        <div className="airdrop-csv-text">{t("airdropCsvDragDrop") || "Drag & Drop CSV"}</div>
                        <div className="airdrop-csv-format">{t("airdropCsvFormat") || "address,amount per line"}</div>
                        <input ref={fileInputRef} type="file" accept=".csv,.txt" style={{ display: "none" }} onChange={e => { if (e.target.files?.[0]) handleCSVFile(e.target.files[0]); e.target.value = ""; }} />
                    </div>
                </div>
            )}


            </>}
            {kind===0&&phase===2&&<>
            {/* Amount */}
            <div className="airdrop-amount-section">
                <div className="airdrop-amount-mode-toggle">
                    <label className="airdrop-label"><AIcon name="coins" size={14} /> {t("airdropAmountLabel")}</label>
                    <div className="airdrop-mode-btns">
                        <button className={`airdrop-mode-btn ${amountMode === "equal" ? "active" : ""}`} onClick={() => { playClick(); setAmountMode("equal"); }}>{t("airdropEqualAmount") || "Equal"}</button>
                        <button disabled={activeTab==="scan"} className={`airdrop-mode-btn ${amountMode === "custom" ? "active" : ""}`} onClick={() => { playClick(); setAmountMode("custom"); }}>{t("airdropCustomAmount") || "Custom"}</button>
                    </div>
                </div>
                {amountMode === "equal" ? (
                    <>
                        <div className="airdrop-amount-input-wrapper">
                            <input type="number" className="airdrop-amount-input" inputMode="decimal" value={amountPerWallet} onChange={e => setAmountPerWallet(e.target.value)} placeholder="100" min="0" step="any" />
                            <div className="airdrop-amount-actions">
                                {amountPerWallet && <button className="airdrop-clear-amount-btn" onClick={() => { playClick(); setAmountPerWallet(""); }} title="Clear">×</button>}
                                {isConnected && recipients.length > 0 && balanceUnits > 0n && (
                                    <button className="airdrop-max-btn" onClick={() => { playClick(); setAmountPerWallet(maxEach); }} title={`Max: ${maxEach} per wallet`}>MAX</button>
                                )}
                                <span className="airdrop-amount-suffix">${tokenSymbol}</span>
                            </div>
                        </div>
                        {/* USD Value Hint */}
                        {tokenPrice > 0 && amountPerWallet && parseFloat(amountPerWallet) > 0 && (
                            <div className="airdrop-usd-hint">
                                <span>{parseFloat(amountPerWallet).toLocaleString()} × ${tokenPrice.toFixed(10).replace(/0+$/, '').replace(/\.$/, '')} = <strong>${(parseFloat(amountPerWallet) * tokenPrice).toFixed(6).replace(/0+$/, '').replace(/\.$/, '')} USD</strong>/{t("airdropWallets") || "wallet"}</span>
                                {recipients.length > 0 && <span className="airdrop-usd-total">Σ {recipients.length} {t("airdropWallets") || "wallets"} = <strong>${(parseFloat(amountPerWallet) * tokenPrice * recipients.length).toFixed(4).replace(/0+$/, '').replace(/\.$/, '')} USD</strong></span>}
                            </div>
                        )}
                        <div className="airdrop-quick-amounts">
                            {(showAllAmounts ? QUICK_AMOUNTS : QUICK_AMOUNTS.slice(0, 5)).map(a => (
                            <button key={a} className={`airdrop-quick-btn ${amountPerWallet === a.toString() ? "active" : ""}`} onClick={() => { playClick(); setAmountPerWallet(a.toString()); }} onMouseEnter={() => playHover()}>{a.toLocaleString("en-US")}</button>
                            ))}
                            <button type="button" className="airdrop-quick-btn amount-expand" aria-expanded={showAllAmounts}
                                onClick={() => { playClick(); setShowAllAmounts(!showAllAmounts); }}>
                                {showAllAmounts ? t("lessAmounts") : t("moreAmounts") + " +" + (QUICK_AMOUNTS.length - 5)}
                            </button>
                        </div>
                    </>
                ) : (
                    <div className="airdrop-custom-info">{activeTab!=="scan"&&<textarea className="airdrop-textarea" aria-label={tr("Ví và số lượng","Addresses and amounts")} value={addressInput} onChange={e=>setAddressInput(e.target.value)} rows={5}/>}<p className="airdrop-scan-desc">{t("airdropCustomAmountDesc") || "address,amount per line"}</p>{customAmounts.size > 0 && <div className="airdrop-stat-valid"><AIcon name="check" size={12} /> {customAmounts.size} {t("airdropCustomAmountsDetected") || "custom amounts"}</div>}</div>
                )}
                <div className="airdrop-balance-gas-row">
                    {isConnected && banmaoBalance && <div className="airdrop-balance-display" title={t("tooltipBanmaoBalance")}><AIcon name="wallet" size={13} /> {displayBalance(formatUnits(balanceUnits,tokenDecimals))} ${tokenSymbol}</div>}
                    {isConnected && okbBalance && <div className="airdrop-gas-display" title={t("tooltipOkbBalance")}><AIcon name="fuel" size={13} /> {displayBalance(formatUnits(okbBalance.value,18))} OKB</div>}
                </div>
                {/* Real-time Gas Oracle */}
                {isConnected && <div style={{ marginTop: 8 }}><GasOracleWidget t={t} compact={true} /></div>}
                {tokenAddress === BANMAO_TOKEN && <a href="/gamefi/banmaosnake" target="_blank" rel="noopener noreferrer" className="airdrop-game-tip">
                    <AIcon name="bolt" size={13} />
                    <span>{(t("airdropGameTip") || "").replace(/\$BANMAO|\{token\}/g, () => `${tokenSymbol}`)}</span>
                    <AIcon name="link" size={11} />
                </a>}

            </div>

            </>}
            {phase===finalPhase&&chosen&&<>
                {!issue&&estimate}
                <WalletAction lang={lang}/>
            </>}
            {phase===0&&<WalletAction lang={lang}/>}
            {/* Scheduler (#7) */}
            {phase===finalPhase&&kind===0&&(canReview||scheduleActive)&&(
                <div className="airdrop-scheduler">
                    <div className="airdrop-scheduler-header">
                        <AIcon name="clock" size={14} />
                        <span>{translator(lang)("Hẹn giờ mở màn hình xác nhận","Schedule review")}</span>
                    </div>
                    {!scheduleActive ? (
                        <div className="airdrop-scheduler-row">
                            <input type="datetime-local" className="airdrop-schedule-input" value={scheduledTime} onChange={e => setScheduledTime(e.target.value)} min={new Date().toISOString().slice(0, 16)} />
                            <button className="airdrop-schedule-btn" onClick={startSchedule} disabled={!scheduledTime || !canReview}><AIcon name="clock" size={13} /> {t("scheduleStart") || "Set"}</button>
                        </div>
                    ) : (
                        <div className="airdrop-scheduler-active">
                            <div className="airdrop-schedule-countdown"><AIcon name="bolt" size={16} /> {scheduleCountdown}</div>
                            <button className="airdrop-cancel-btn" onClick={cancelSchedule} style={{ margin: 0, padding: "6px 12px", fontSize: "12px" }}><AIcon name="xCircle" size={12} /> {t("scheduleCancel") || "Cancel"}</button>
                        </div>
                    )}
                </div>
            )}

            {/* QR Scanner Modal (#6) */}
            {showQrScanner && (
                <div className="airdrop-qr-modal">
                    <div className="airdrop-qr-content" role="dialog" aria-modal="true" aria-label={t("scanQrCode") || "Scan QR code"}>
                        <div className="airdrop-qr-header">
                            <span><AIcon name="target" size={16} /> {t("qrScanTitle") || "Scan QR Code"}</span>
                            <button onClick={stopQrScanner}><AIcon name="xCircle" size={18} /></button>
                        </div>
                        <video ref={videoRef} className="airdrop-qr-video" autoPlay playsInline muted />
                        <p className="airdrop-qr-hint">{t("qrScanHint") || "Point camera at a QR code containing a wallet address"}</p>
                    </div>
                </div>
            )}

            <div className={multiStyles.flowActions}>
                {issue&&<small role="status">{issue}</small>}
                <div>
                {phase>0&&<button type="button" className={multiStyles.returnButton} disabled={scheduleActive||scanning} onClick={previous}><ArrowLeft size={19} aria-hidden/>{tr("Quay lại","Back")}</button>}
                <button type="button" className="airdrop-execute-btn" disabled={!!issue||scheduleActive||(phase===finalPhase&&!canReview)} onClick={advance} onMouseEnter={playHover}>
                    {phase===finalPhase?tr("Xem trước airdrop","Preview airdrop"):tr("Tiếp theo","Next")+" · "+phases[phase+1]} →
                </button>
                </div>
            </div>
        </div>
    );

    // ---- SIDE PANELS: Leaderboard (left) + History (right) ----
    const context={lang,wallet:address,token:tokenAddress,symbol:tokenSymbol,decimals:tokenDecimals};
    const leaderboardPanel = <Ranking {...context} rows={leaderboardData} stats={lbStats}
        sort={lbSortBy} setSort={setLbSortBy} loading={rankQuery.isPending} error={rankQuery.isError}
        retry={()=>void rankQuery.refetch()} open={setViewProfileAddr} profile={addr=>profileMap[addr.toLowerCase()]?.name||""}
        badges={(()=>{
                    const myRow = leaderboardData.find((r: any) => r.address?.toLowerCase() === address?.toLowerCase());
                    if (!myRow) return null;
                    const myAmt = Number(myRow.total_amount) / 10**tokenDecimals;
                    const myCount = Number(myRow.total_airdrops || 0);
                    const myRecip = Number(myRow.total_recipients || 0);
                    const badges: {icon: string; label: string}[] = [];
                    if (myCount >= 1) badges.push({ icon: "\ud83c\udf1f", label: t("badgeFirstAirdrop") || "First Airdrop" });
                    if (myCount >= 10) badges.push({ icon: "\ud83d\udd25", label: t("badge10Airdrops") || "10 Airdrops" });
                    if (myCount >= 50) badges.push({ icon: "\ud83d\udc8e", label: t("badge50Airdrops") || "50 Airdrops" });
                    if (myRecip >= 100) badges.push({ icon: "\ud83c\udf1f", label: t("badge100Recipients") || "100 Recipients" });
                    if (myRecip >= 1000) badges.push({ icon: "\ud83c\udf0d", label: t("badge1kRecipients") || "1K Recipients" });
                    if (myAmt >= 1e6) badges.push({ icon: "\ud83d\udcb0", label: t("badge1mSent") || "1M Sent" });
                    if (myAmt >= 10e6) badges.push({ icon: "\ud83d\udc51", label: t("badge10mSent") || "10M Sent" });
                    const myRank = myRow.position;
                    if (myRank === 1) badges.push({ icon: "\ud83c\udfc6", label: t("badgeWhale") || "#1 Whale" });
                    else if (myRank <= 3 && myRank > 0) badges.push({ icon: "\ud83c\udfc5", label: t("badgeTop3") || "Top 3" });
                    if (badges.length === 0) return null;
                    return (
                        <div className="lb-badges">
                            <div className="lb-badges-list">
                                {badges.map((b, i) => <span key={i} className="lb-badge">{b.icon} {b.label}</span>)}
                            </div>
                        </div>
                    );
        })()} />;
    const rightPanel=<Activity {...context} stats={showTrends} setStats={setShowTrends} history={history} kind={kind}
        copy={sender=>{copyText(sender);showToast(t("airdropAddressCopied"))}}
        inspect={hash=>setLookupRequest({hash})}/>;

    return (
        <>
            <nav className="airdrop-mobile-workspace-tabs" aria-label={translator(lang)("Không gian làm việc","Airdrop workspace")}>
                <button type="button" className={mobileWorkspace === "send" ? "active" : ""} onClick={() => setMobileWorkspace("send")}><Send size={15}/> {translator(lang)("Gửi","Send")}</button>
                <button type="button" className={mobileWorkspace === "leaderboard" ? "active" : ""} onClick={() => setMobileWorkspace("leaderboard")}><Trophy size={15}/> {tr("Xếp hạng",t("lbTab") || "Leaderboard")}</button>
                <button type="button" className={mobileWorkspace === "history" ? (showTrends ? "active trends-on":"active") : ""} onClick={() => {setMobileWorkspace("history");setShowTrends(false)}}><Clock3 size={15}/> {t("histTab") || "History"}</button>
                <button type="button" className={"mobile-trends"+(mobileWorkspace==="history"&&showTrends?" active":"")} onClick={()=>{setMobileWorkspace("history");setShowTrends(true)}}><ChartColumn size={15}/> {tr("Thống kê","Analytics")}</button>
            </nav>
            <div className={"airdrop-layout-3col mobile-workspace-" + mobileWorkspace}>
                {leaderboardPanel}
                {mainPanel}
                {rightPanel}
            </div>
            <DistributorHub lang={lang} access={access} lookupRequest={lookupRequest}/>
            {/* Profile Edit Modal — rendered at top level to escape stacking context */}
            {showProfileEdit && (
                <div className="lb-profile-modal-overlay" onClick={() => setShowProfileEdit(false)}>
                    <div className="lb-profile-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
                        <div className="lb-profile-title">{t("editProfile") || "Edit Profile"}</div>
                        <div className="lb-profile-avatar-row">
                            {AVATARS.map((a, i) => (
                                <button key={i} className={`lb-avatar-btn ${profileForm.avatar === i ? "active" : ""}`} onClick={() => setProfileForm(f => ({ ...f, avatar: i }))}>{a}</button>
                            ))}
                        </div>
                        <div className="lb-profile-field">
                            <label>{t("profileNickname") || "Nickname"}</label>
                            <input value={profileForm.name} onChange={e => setProfileForm(f => ({ ...f, name: e.target.value }))} placeholder={t("typeNickname") || "Type nickname..."} maxLength={20} />
                        </div>
                        <div className="lb-profile-field">
                            <label>Telegram</label>
                            <input value={profileForm.telegram} onChange={e => setProfileForm(f => ({ ...f, telegram: e.target.value }))} placeholder="@username" maxLength={30} />
                        </div>
                        <div className="lb-profile-field">
                            <label>X (Twitter)</label>
                            <input value={profileForm.twitter} onChange={e => setProfileForm(f => ({ ...f, twitter: e.target.value }))} placeholder="@handle" maxLength={30} />
                        </div>
                        <div className="lb-profile-actions">
                            <button className="lb-profile-cancel" onClick={() => setShowProfileEdit(false)}>{t("airdropBack") || "Cancel"}</button>
                            <button className="lb-profile-save" onClick={saveProfile} disabled={profileEditsLeft <= 0}>{t("profileSaveBtn") || "Save Profile"}</button>
                        </div>
                        <div className="lb-profile-edits-left">{profileEditsLeft > 0 ? `${profileEditsLeft} ${t("profileEditsRemaining") || "edits remaining"}` : t("profileNoEdits") || "No edits remaining"}</div>
                    </div>
                </div>
            )}
            {/* View Profile Modal */}
            {viewProfileAddr && (() => {
                const vp = profileMap[viewProfileAddr.toLowerCase()];
                const vRow = leaderboardData.find((r: any) => r.address?.toLowerCase() === viewProfileAddr.toLowerCase());
                const vAmt = vRow ? Number(vRow.total_amount) / 10**tokenDecimals : 0;
                const vCount = vRow ? Number(vRow.total_airdrops || 0) : 0;
                const vRecip = vRow ? Number(vRow.total_recipients || 0) : 0;
                const vName = vp?.name || vRow?.name;
                const vAvatar = vp ? AVATARS[vp.avatar] || AVATARS[0] : "🐱";
                const isViewMe = address?.toLowerCase() === viewProfileAddr.toLowerCase();
                return (
                    <div className="lb-profile-modal-overlay" onClick={() => setViewProfileAddr(null)}>
                        <div className="lb-profile-modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
                            <div className="lb-profile-view-avatar">{vAvatar}</div>
                            <div className="lb-profile-view-name">{vName}</div>
                            <div className="lb-profile-view-address">
                                <a href={`${XLAYER_EXPLORER}/address/${viewProfileAddr}`} target="_blank" rel="noopener noreferrer" title={viewProfileAddr}>{compact(viewProfileAddr)}</a>
                            </div>
                            <div className="lb-profile-view-stats">
                                <div className="lb-profile-view-stat">
                                    <span className="lb-profile-view-stat-num">{vAmt > 1e6 ? `${(vAmt / 1e6).toFixed(1)}M` : vAmt > 1e3 ? `${(vAmt / 1e3).toFixed(1)}K` : vAmt.toLocaleString()}</span>
                                    <span className="lb-profile-view-stat-label">{t("lbTotalAmount") || "Total"}</span>
                                </div>
                                <div className="lb-profile-view-stat">
                                    <span className="lb-profile-view-stat-num">{vCount}</span>
                                    <span className="lb-profile-view-stat-label">{t("lbAirdrops") || "Airdrops"}</span>
                                </div>
                                <div className="lb-profile-view-stat">
                                    <span className="lb-profile-view-stat-num">{vRecip}</span>
                                    <span className="lb-profile-view-stat-label">{t("lbRecipients") || "Recipients"}</span>
                                </div>
                            </div>
                            {(vp?.telegram || vp?.twitter) && (
                                <div className="lb-profile-view-socials">
                                    {vp?.telegram && <div className="lb-profile-view-social">📱 <a href={`https://t.me/${vp.telegram.replace("@", "")}`} target="_blank" rel="noopener noreferrer">{vp.telegram}</a></div>}
                                    {vp?.twitter && <div className="lb-profile-view-social">𝕏 <a href={`https://x.com/${vp.twitter.replace("@", "")}`} target="_blank" rel="noopener noreferrer">{vp.twitter}</a></div>}
                                </div>
                            )}
                            <div className="lb-profile-view-actions">
                                <button onClick={() => { copyText(viewProfileAddr); showToast(t("airdropAddressCopied")); }}><AIcon name="copy" size={11} /> {t("airdropCopyAddress") || "Copy"}</button>
                                <button onClick={() => window.open(`${XLAYER_EXPLORER}/address/${viewProfileAddr}`, "_blank")}><AIcon name="link" size={11} /> Explorer</button>
                                {isViewMe && <button onClick={() => { setViewProfileAddr(null); setShowProfileEdit(true); }}>✏️ {t("editProfile") || "Edit"}</button>}
                            </div>
                        </div>
                    </div>
                );
            })()}

        </>
    );
}
