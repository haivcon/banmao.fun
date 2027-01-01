"use client";
import { useEffect, useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAccount, usePublicClient } from "wagmi";
import { isAddress, formatEther, parseEther, type Address, erc20Abi } from "viem";
import { BANMAO_TOKEN } from "../components/airdropTypes";
import { translator } from "./locale";
import { displayBalance } from "./compact";
import { Search, Check, ExternalLink, Gem, Images, Layers, Wallet } from "lucide-react";
import { explorer } from "./network";
import { collectionAddress, enumerate, held, incoming, metadata, type Item } from "./inventory";
import styles from "./distributor.module.css";

type Token = {
    tokenAddress: string;
    symbol: string;
    balance?: string;
    name?: string;
    logoUrl?: string;
    valueUsd?: string;
};
export function tokenUSD(value: number) {
    if (!Number.isFinite(value) || value <= 0) return "";
    return value < 0.01 ? "< $0.01" : "≈ " + value.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
export function TokenIcon({ symbol, contract, logo }: { symbol: string; contract: string; logo?: string }) {
    const [broken, setBroken] = useState("");
    const local = [
        BANMAO_TOKEN,
        "0x0cc24c51bf89c00c5affbfcf5e856c25ecbdb48e",
        "0x87669801a1fad6dad9db70d27ac752f452989667",
        "0xdcc83b32b6b4e95a61951bfcc9d71967515c0fca",
    ].includes(contract.toLowerCase());
    const src = local
        ? "/tokens/" + contract.toLowerCase() + ".png"
        : logo &&
            /^https:\/\/([a-z0-9-]+\.)*(okx\.com|oklink\.com|okx\.org|okcoin\.com|bafang\.com|okxwallet\.com)\//i.test(
                logo,
            )
          ? logo
          : "";
    return (
        <span
            className={styles.tokenAvatar}
            style={{ backgroundColor: "hsl(" + (parseInt(contract.slice(-4), 16) % 360) + " 38% 35%)" }}
        >
            {src && broken !== src ? (
                <img alt="" src={src} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(src)} />
            ) : (
                symbol.slice(0, 2).toUpperCase()
            )}
        </span>
    );
}
export function TokenPickerDialog({
    lang,
    close,
    children,
}: {
    lang: string;
    close: () => void;
    children: React.ReactNode;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const t = translator(lang);
    useEffect(() => {
        const el = ref.current!;
        const before = document.body.style.overflow;
        el.showModal();
        document.body.style.overflow = "hidden";
        el.querySelector("input")?.focus({ preventScroll: true });
        return () => {
            el.close();
            document.body.style.overflow = before;
        };
    }, []);
    return (
        <dialog
            id="airdrop-custom-token"
            ref={ref}
            aria-labelledby="pick-title"
            className={styles.tokenDialog}
            onCancel={(e) => {
                e.preventDefault();
                close();
            }}
            onClick={(e) => {
                if (e.target === ref.current) close();
            }}
        >
            <div className={styles.dialogBody}>
                <div className={styles.dialogTitle}>
                    <strong id="pick-title">{t("Chọn token", "Select token")}</strong>
                    <button type="button" aria-label={t("Đóng", "Close")} onClick={close}>
                        ×
                    </button>
                </div>
                {children}
            </div>
        </dialog>
    );
}
export function TokenChoices({
    lang,
    select,
    disabled,
    recent,
    current,
    query,
    search,
    currentBalance,
    currentUSD,
}: {
    currentUSD?: number;
    current: string;
    currentBalance?: string;
    query: string;
    search: (value: string) => void;
    lang: string;
    select: (a: string, logo?: string) => void;
    disabled: boolean;
    recent: Token[];
}) {
    const t = translator(lang),
        { address } = useAccount(),
        client = usePublicClient({ chainId: 196 });
    const [manual, setManual] = useState(false);
    const [wallet, setWallet] = useState<Token[]>([]),
        [tab, setTab] = useState<"all" | "wallet" | "recent">("all"),
        [loading, setLoading] = useState(false);
    useEffect(() => {
        setWallet([]);
        if (!address) {
            setLoading(false);
            return;
        }
        const ac = new AbortController();
        setLoading(true);
        fetch("/api/okx/wallet-balances?chains=196&address=" + address, { signal: ac.signal })
            .then((r) => r.json())
            .then(async (d) => {
                const tokens: Token[] = (d.tokens || []).filter((x: Token) => isAddress(x.tokenAddress));
                if (!ac.signal.aborted) setWallet(tokens);
                if (client)
                    for (let i = 0; i < Math.min(tokens.length, 40) && !ac.signal.aborted; i += 6) {
                        await Promise.all(
                            tokens.slice(i, i + 6).map(async (x) => {
                                const name = await client
                                    .readContract({
                                        address: x.tokenAddress as Address,
                                        abi: erc20Abi,
                                        functionName: "name",
                                        authorizationList: undefined,
                                    })
                                    .catch(() => "");
                                if (!ac.signal.aborted)
                                    setWallet((prev) =>
                                        prev.map((y) => (y.tokenAddress === x.tokenAddress ? { ...y, name } : y)),
                                    );
                            }),
                        );
                    }
            })
            .catch(() => {})
            .finally(() => {
                if (!ac.signal.aborted) setLoading(false);
            });
        return () => ac.abort();
    }, [address, client]);
    const all = new Map<string, Token>([[BANMAO_TOKEN, { symbol: "BANMAO", tokenAddress: BANMAO_TOKEN }]]);
    for (const item of [...wallet, ...recent]) {
        const key = item.tokenAddress?.toLowerCase();
        if (!isAddress(key)) continue;
        if (!all.has(key)) all.set(key, item);
        else if (key === BANMAO_TOKEN && item.balance)
            Object.assign(all.get(key)!, { balance: item.balance, valueUsd: item.valueUsd });
    }
    const q = query.trim().toLowerCase();
    const worth = (x: Token) =>
        x.tokenAddress.toLowerCase() === current.toLowerCase() && currentUSD
            ? currentUSD
            : Number(x.valueUsd) || 0;
    const rows = Array.from(all.values())
        .sort((a, b) =>
            a.tokenAddress.toLowerCase() === BANMAO_TOKEN
                ? -1
                : b.tokenAddress.toLowerCase() === BANMAO_TOKEN
                  ? 1
                  : worth(b) - worth(a),
        )
        .filter((x) => {
            const key = x.tokenAddress.toLowerCase();
            if (!q && tab === "wallet" && !x.balance && !(key === current.toLowerCase() && currentBalance != null))
                return false;
            if (!q && tab === "recent" && !recent.some((r) => r.tokenAddress.toLowerCase() === key)) return false;
            return [key, x.symbol, x.name].some((v) => v?.toLowerCase().includes(q));
        });
    const custom =
        manual || (q.startsWith("0x") && q.length >= 42 && !rows.some((r) => r.tokenAddress.toLowerCase() === q));
    return (
        <div className={styles.chooser}>
            <div className={styles.findToken}>
                <Search size={18} aria-hidden />
                <input
                    id="send-token-address"
                    aria-label={t("Tìm token", "Search tokens")}
                    placeholder={manual ? "0x" : t("Tên, ký hiệu hoặc địa chỉ", "Name, symbol or address")}
                    autoComplete="off"
                    spellCheck={false}
                    value={query}
                    disabled={disabled}
                    onChange={(e) => search(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter" && isAddress(query.trim())) {
                            e.preventDefault();
                            select(query.trim(), rows.find((x) => x.tokenAddress.toLowerCase() === q)?.logoUrl);
                        }
                    }}
                />
                {custom && (
                    <button disabled={disabled || !isAddress(query.trim())} onClick={() => select(query.trim())}>
                        {t("Tải", "Load")}
                    </button>
                )}
            </div>
            {custom && q && !isAddress(query.trim()) && (
                <small role="alert">
                    {t("Kiểm tra địa chỉ hợp đồng X Layer.", "Check the X Layer contract address.")}
                </small>
            )}
            {custom && (
                <small className={styles.caution}>
                    {t(
                        "Token chưa xác minh. Đối chiếu địa chỉ hợp đồng trước khi chọn.",
                        "Unverified token. Check the contract address before selecting.",
                    )}
                </small>
            )}
            {!manual && (
                <>
                    <div className={styles.filters}>
                        {(["all", "wallet", "recent"] as const).map((key, i) => (
                            <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>
                                {[t("Tất cả", "All"), t("Trong ví", "Wallet"), t("Gần đây", "Recent")][i]}
                            </button>
                        ))}
                    </div>
                    <div className={styles.listHead}>
                        <span>Token</span>
                        <span>{t("Số dư", "Balance")}</span>
                    </div>
                    <div className={styles.pickerList} key={tab + q}>
                        {rows.map((x) => {
                            const key = x.tokenAddress.toLowerCase(),
                                selected = key === current.toLowerCase();
                            const balance = selected && currentBalance != null ? currentBalance : x.balance;
                            const name =
                                x.name?.trim().toLowerCase() !== x.symbol.trim().toLowerCase() ? x.name : "";
                            return (
                                <div key={key} className={styles.pickRow} data-current={selected}>
                                    <button
                                        type="button"
                                        disabled={disabled}
                                        aria-pressed={selected}
                                        onClick={() => select(x.tokenAddress, x.logoUrl)}
                                    >
                                        <TokenIcon symbol={x.symbol} contract={key} logo={x.logoUrl} />
                                        <span>
                                            <strong>{x.symbol}</strong>{" "}
                                            {selected && <Check size={15} aria-label={t("Đã chọn", "Selected")} />}
                                            {key === BANMAO_TOKEN ? (
                                                <small>{t("Mặc định", "Default")}</small>
                                            ) : (
                                                name && <small>{name}</small>
                                            )}
                                        </span>
                                        <b title={balance}>
                                            {balance != null ? displayBalance(balance) : "—"}
                                            <small>{tokenUSD(worth(x))}</small>
                                        </b>
                                    </button>
                                    <a
                                        href={explorer + "/token/" + x.tokenAddress}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {x.tokenAddress} <ExternalLink size={12} />
                                    </a>
                                </div>
                            );
                        })}
                        {!rows.length && !loading && !custom && (
                            <small>{t("Không tìm thấy token", "No matching tokens")}</small>
                        )}
                    </div>
                </>
            )}
            <button
                className={styles.importToken}
                onClick={() => {
                    setManual(!manual);
                    search("");
                    document.getElementById("send-token-address")?.focus();
                }}
            >
                {manual
                    ? t("← Danh sách token", "← Token list")
                    : t("＋ Nhập token tùy chỉnh", "＋ Import custom token")}
            </button>
            {!address ? (
                <small>{t("Kết nối ví để xem số dư", "Connect to see wallet balances")}</small>
            ) : loading ? (
                <small>{t("Đang tải…", "Loading…")}</small>
            ) : (
                !wallet.length && (
                    <small>
                        {t(
                            "Không có dữ liệu ví. Dán địa chỉ hợp đồng vào ô tìm kiếm.",
                            "No wallet data. Paste a contract address to load it.",
                        )}
                    </small>
                )
            )}
        </div>
    );
}

type Props = {
    price: number;
    phase: number;
    equal: boolean;
    setEqual: (v: boolean) => void;
    lang: string;
    kind: number;
    raw: string;
    change: (v: string) => void;
    collection: string;
    choose: (v: string) => void;
    balance?: bigint;
};
export function AssetStudio(p: Props) {
    const { address } = useAccount();
    const t = translator(p.lang);
    const [draft, setDraft] = useState("");
    const next = collectionAddress(draft.trim());
    function selectCollection(value: string) {
        if (p.collection && value.toLowerCase() !== p.collection.toLowerCase() && p.raw.trim()) {
            if (!window.confirm(t("Xóa danh sách để đổi bộ sưu tập?", "Clear rows to switch collection?"))) return;
            p.change("");
        }
        p.choose(value);
        setDraft("");
    }
    return (
        <div className={styles.studio}>
            {p.kind >= 2 && p.phase === 0 && (
                <>
                    <div className={styles.assetIntro}>
                        {p.kind === 2 ? <Images /> : <Layers />}
                        <div>
                            <strong>
                                {p.kind === 2
                                    ? t("NFT đơn bản", "Unique NFTs")
                                    : t("NFT nhiều bản", "Multi-edition NFTs")}
                            </strong>
                            <small>
                                {p.kind === 2
                                    ? t(
                                          "Chọn một ID riêng cho mỗi lượt gửi. Mỗi NFT chỉ gửi được một lần.",
                                          "Choose a distinct ID per transfer. Each NFT can be sent once.",
                                      )
                                    : t(
                                          "Một ID có thể gửi cho nhiều ví. Đặt số bản cho từng ví ở bước số lượng.",
                                          "Reuse an ID across wallets. Set copies per wallet in the amount step.",
                                      )}
                            </small>
                        </div>
                    </div>
                    <form
                        className={styles.collectionForm}
                        onSubmit={(e) => {
                            e.preventDefault();
                            if (next) selectCollection(next);
                        }}
                    >
                        <label htmlFor="collection-address">
                            {p.collection
                                ? t("Đổi bộ sưu tập", "Change collection")
                                : t("Địa chỉ bộ sưu tập", "Collection address")}
                        </label>
                        <div className={styles.row}>
                            <input
                                id="collection-address"
                                value={draft}
                                onChange={(e) => setDraft(e.target.value.trim())}
                                placeholder="0x"
                                spellCheck={false}
                                aria-invalid={!!draft && !next}
                            />
                            <button disabled={!next} type="submit">
                                {t("Tải bộ sưu tập", "Load collection")}
                            </button>
                        </div>
                        {draft && !next && (
                            <small role="alert">
                                {t("Nhập địa chỉ hợp đồng hợp lệ.", "Enter a valid contract address.")}
                            </small>
                        )}
                    </form>
                    {p.collection && (
                        <button type="button" onClick={() => selectCollection("")}>
                            {t("Xem tất cả NFT trong ví", "View all wallet NFTs")}
                        </button>
                    )}
                </>
            )}
            {p.kind === 1 ? (
                <Native {...p} />
            ) : (
                <Gallery key={address + "-" + p.kind + "-" + p.collection} {...p} />
            )}
        </div>
    );
}
function Native({ price, phase, raw, change, lang, balance, equal, setEqual }: Props) {
    const t = translator(lang);
    const [amount, setAmount] = useState(() => (equal ? raw.split("\n")[0].split(",")[1] || "" : "")),
        [wallets, setWallets] = useState(() =>
            equal
                ? raw
                      .split("\n")
                      .map((x) => x.split(",")[0])
                      .join("\n")
                : "",
        );
    function update(w: string, a: string) {
        setWallets(w);
        setAmount(a);
        change(
            w
                .split(/[\s,;]+/)
                .filter(Boolean)
                .map((v) => v + "," + a)
                .join("\n"),
        );
    }
    let remaining = "";
    try {
        const lines = raw
            .trim()
            .split(/\r?\n/)
            .filter((x) => x && !/^(address|wallet|recipient)[,;\s]/i.test(x));
        const total = lines.reduce((s, x) => {
            const a = x.trim().split(/[,;\s]+/)[1];
            if (!/^\d+(\.\d{1,18})?$/.test(a)) throw Error();
            return s + parseEther(a);
        }, 0n);
        if (balance != null) remaining = formatEther(balance - total);
    } catch {}
    return (
        <>
            <div className={styles.assetHead}>
                <div className={styles.assetIntro}>
                    <Gem />
                    <div>
                        <strong>OKB</strong>
                        <small>
                            X Layer · {t("Đồng gốc", "Native")} {price > 0 && " · " + tokenUSD(price)}
                        </small>
                    </div>
                </div>
                <span className={styles.chosenBalance}>
                    <small>{t("Số dư", "Balance")}</small>
                    <strong>{balance == null ? "—" : displayBalance(formatEther(balance)) + " OKB"}</strong>
                    {balance != null && price > 0 && (
                        <small>{tokenUSD(Number(formatEther(balance)) * price)}</small>
                    )}
                </span>
            </div>
            {phase === 0 && (
                <small>
                    {t(
                        "Gửi trực tiếp từ ví, không cần cấp quyền. Hãy để lại đủ OKB cho phí dịch vụ và gas.",
                        "Send directly without approval. Reserve OKB for service fees and gas.",
                    )}
                </small>
            )}
            {phase <= 1 && (
                <div className={styles.nativeModes}>
                    <button
                        aria-pressed={equal}
                        onClick={() => {
                            if (!equal) {
                                const rows = raw
                                    .trim()
                                    .split(/\r?\n/)
                                    .filter((x) => x && !/^(address|wallet|recipient)[,;\s]/i.test(x))
                                    .map((x) => x.trim().split(/[,;\s]+/));
                                if (
                                    raw &&
                                    !window.confirm(
                                        t(
                                            "Thay số lượng từng ví bằng một mức chung?",
                                            "Replace per-wallet amounts with one amount?",
                                        ),
                                    )
                                )
                                    return;
                                update(rows.map((x) => x[0]).join("\n"), rows[0]?.[1] || "");
                                setEqual(true);
                            }
                        }}
                    >
                        {t("Chia đều", "Equal")}
                        {phase === 0 && (
                            <small>{t("Cùng một mức cho mọi ví", "Same amount for all wallets")}</small>
                        )}
                    </button>
                    <button aria-pressed={!equal} onClick={() => setEqual(false)}>
                        {t("Tùy chỉnh / CSV", "Custom / CSV")}
                        {phase === 0 && (
                            <small>{t("Số lượng riêng cho từng ví", "Individual wallet amounts")}</small>
                        )}
                    </button>
                </div>
            )}
            {equal && (
                <>
                    {phase === 1 && (
                        <label>
                            {t("Mỗi dòng một ví", "One wallet per line")}
                            <textarea
                                rows={3}
                                placeholder="0x"
                                value={wallets}
                                onChange={(e) => update(e.target.value, amount)}
                            />
                        </label>
                    )}
                    {phase === 2 && (
                        <label>
                            {t("OKB mỗi ví", "OKB per wallet")}
                            <input
                                inputMode="decimal"
                                placeholder="0.001"
                                value={amount}
                                onChange={(e) => update(wallets, e.target.value.trim())}
                            />
                        </label>
                    )}
                </>
            )}
            {phase === 2 && remaining && (
                <small>
                    {t("Còn lại trước phí và gas", "Remaining before fees and gas")} ·{" "}
                    {remaining.startsWith("-") ? remaining : displayBalance(remaining)} OKB
                </small>
            )}
        </>
    );
}
type Candidate = Pick<Item, "contract" | "id">;
function previousCandidates(key: string): Candidate[] {
    try {
        const saved = JSON.parse(sessionStorage.getItem(key) || "[]");
        return saved.filter((x: Candidate) => isAddress(x.contract) && /^\d{1,78}$/.test(x.id)).slice(0, 120);
    } catch {
        return [];
    }
}

function Gallery({ phase, kind, raw, change, collection, choose, lang }: Props) {
    const { address } = useAccount(),
        client = usePublicClient({ chainId: 196 }),
        t = translator(lang);
    const cache = useQueryClient();
    const contract = collectionAddress(collection),
        multi = kind === 3;
    const [items, setItems] = useState<Item[]>([]),
        [busy, setBusy] = useState(false),
        [notice, setNotice] = useState("");
    const [id, setId] = useState(""),
        [bulk, setBulk] = useState(""),
        [page, setPage] = useState(1),
        [offset, setOffset] = useState(0n);
    const active = useRef<AbortController | null>(null);
    const lines = raw.split(/\r?\n/).filter((x) => x.trim());
    const rows = lines.map((x) => x.trim().split(/\s*[,;\t]\s*| +/));
    const header = /^(address|wallet|recipient)[,;\s]/i.test(lines[0] || "") ? 1 : 0;
    async function load(mode: "wallet" | "ids" | "enum") {
        if (!client || !address || (busy && !active.current?.signal.aborted)) return;
        const ac = new AbortController();
        active.current?.abort();
        active.current = ac;
        const signal = ac.signal;
        setBusy(true);
        setNotice("");
        try {
            let candidates: { contract: Address; id: bigint }[] = [];
            let fallback = false;
            let more = false;
            if (mode === "wallet") {
                const key = "airdrop:nft:196:" + address.toLowerCase() + ":" + kind;
                const saved = previousCandidates(key).filter(
                    (x) => !contract || x.contract.toLowerCase() === contract.toLowerCase(),
                );
                const params = new URLSearchParams({ address, kind: String(kind), page: String(page) });
                if (contract) params.set("collection", contract);
                try {
                    // Share work across tab remounts. Each consumer still verifies ownership below.
                    const data = await cache.fetchQuery({
                        queryKey: ["airdrop-inventory", params.toString()],
                        staleTime: 30_000,
                        retry: false,
                        queryFn: async (): Promise<{ items: Candidate[]; more: boolean }> => {
                            const r = await fetch("/api/airdrop-records/inventory?" + params, {
                                signal: AbortSignal.timeout(10500),
                            });
                            if (!r.ok) throw Error("Inventory unavailable");
                            return r.json();
                        },
                    });
                    if (signal.aborted) return;
                    more = data.more;
                    setPage(more ? page + 1 : 1);
                    candidates = data.items.map((x) => ({ contract: x.contract, id: BigInt(x.id) }));
                    if (!data.items.length && !data.more && page === 1) {
                        candidates = saved.map((x) => ({ contract: x.contract, id: BigInt(x.id) }));
                        const recent = await incoming(
                            client,
                            address,
                            kind,
                            await client.getBlockNumber(),
                            contract,
                        ).catch(() => []);
                        candidates.push(...recent);
                    }
                    if (data.items.length) {
                        const all = new Map(
                            [...data.items, ...previousCandidates(key)].map((x) => [
                                x.contract.toLowerCase() + "/" + x.id,
                                x,
                            ]),
                        );
                        try {
                            sessionStorage.setItem(key, JSON.stringify(Array.from(all.values()).slice(0, 120)));
                        } catch {
                            // Storage may be blocked in a wallet browser.
                        }
                    }
                } catch {
                    if (signal.aborted) return;
                    fallback = true;
                    candidates = saved.map((x) => ({ contract: x.contract, id: BigInt(x.id) }));
                    if (!candidates.length)
                        candidates = await incoming(
                            client,
                            address,
                            kind,
                            await client.getBlockNumber(),
                            contract,
                        );
                }
            } else if (contract && mode === "enum") {
                const data = await enumerate(client, address, contract, offset);
                candidates = data.ids.map((id) => ({ contract, id }));
                if (!signal.aborted) setOffset(offset + 16n < data.count ? offset + 16n : 0n);
            } else if (contract) {
                candidates = id
                    .trim()
                    .split(/[,;\s]+/)
                    .map((v) => {
                        if (!/^\d{1,78}$/.test(v)) throw Error();
                        return { contract, id: BigInt(v) };
                    });
                if (candidates.length > 50) throw Error();
            }
            const unique = Array.from(
                new Map(candidates.map((x) => [x.contract.toLowerCase() + "/" + x.id, x])).values(),
            );
            const owned: Item[] = [];
            let errors = 0;
            for (let i = 0; i < unique.length && !signal.aborted; i += 6) {
                await Promise.all(
                    unique.slice(i, i + 6).map(async (x) => {
                        try {
                            const n = await held(client, address, x.contract, kind, x.id);
                            if (n > 0n) owned.push({ contract: x.contract, id: String(x.id), balance: String(n) });
                        } catch {
                            errors++;
                        }
                    }),
                );
            }
            if (signal.aborted) return;
            setItems((prev) => {
                const map = new Map(prev.map((x) => [x.contract.toLowerCase() + "/" + x.id, x]));
                for (const x of unique) map.delete(x.contract.toLowerCase() + "/" + x.id);
                for (const x of owned) map.set(x.contract.toLowerCase() + "/" + x.id, x);
                return Array.from(map.values());
            });
            setNotice(
                (fallback
                    ? t(
                          "Dịch vụ NFT tạm gián đoạn. Chỉ kiểm tra ID đã lưu hoặc 100 block gần nhất. ",
                          "NFT index unavailable. Only saved IDs or the last 100 blocks were checked. ",
                      )
                    : "") +
                    (errors ? t("Một số ID không đọc được. ", "Some IDs could not be read. ") : "") +
                    (owned.length
                        ? ""
                        : t(
                              more
                                  ? "Chưa thấy NFT trên trang này. Nhấn Tải thêm để tìm tiếp."
                                  : "Chưa tìm thấy NFT ở lượt này. Thử lại hoặc nhập hợp đồng và ID.",
                              more
                                  ? "No NFTs on this page. Load more to keep looking."
                                  : "No NFTs found this time. Retry or enter a contract and IDs.",
                          )),
            );
        } catch {
            if (!signal.aborted)
                setNotice(
                    t(
                        "Không tải được. Kiểm tra RPC, chuẩn NFT hoặc nhập ID.",
                        "Unable to load. Check RPC, NFT standard or enter IDs.",
                    ),
                );
        } finally {
            if (!signal.aborted) setBusy(false);
        }
    }
    useEffect(() => {
        if (address && client && (!collection || contract)) void load("wallet");
        return () => active.current?.abort();
    }, [address, client, contract]);
    function add(x: Item) {
        if (!contract) {
            if (
                raw.trim() &&
                !window.confirm(t("Xóa dòng cũ để chọn bộ sưu tập?", "Clear old rows to choose this collection?"))
            )
                return;
            choose(x.contract);
        }
        change([...(contract ? lines : []), "," + x.id + (multi ? ",1" : "")].join("\n"));
    }
    function edit(i: number, j: number, value: string) {
        const row = rows[i].slice();
        row[j] = value.trim().replace(/[,;\s]/g, "");
        change(lines.map((v, k) => (k === i ? row.join(",") : v)).join("\n"));
    }
    return (
        <>
            {phase === 0 && (
                <>
                    <div className={styles.assetHead}>
                        <strong className={styles.walletTitle}>
                            <Wallet size={18} />
                            {t("Vật phẩm trong ví", "My NFTs")}
                        </strong>
                        <button
                            disabled={!address || busy || (!!collection && !contract)}
                            onClick={() => load("wallet")}
                        >
                            {busy
                                ? t("Đang đọc…", "Loading…")
                                : page > 1
                                  ? t("Tải thêm", "Load more")
                                  : t("Kiểm tra lại", "Refresh")}
                        </button>
                    </div>
                    <small>
                        {!address
                            ? t(
                                  "Kết nối ví để chọn NFT hoặc nhập thủ công bên dưới.",
                                  "Connect to select NFTs or enter manually below.",
                              )
                            : t(
                                  "NFT tự tải khi mở tab. Chọn một bộ sưu tập cho mỗi đợt.",
                                  "NFTs load automatically. Choose one collection per drop.",
                              )}
                    </small>
                    {contract && (
                        <>
                            <a href={explorer + "/token/" + contract} target="_blank" rel="noreferrer">
                                {collection} ↗
                            </a>
                            <div className={styles.row}>
                                <input
                                    aria-label="Token IDs"
                                    placeholder="Token IDs · 1, 42, 81"
                                    value={id}
                                    onChange={(e) => setId(e.target.value)}
                                />
                                <button disabled={!address || busy || !id} onClick={() => load("ids")}>
                                    {t("Kiểm tra ID", "Check IDs")}
                                </button>
                            </div>
                            {!multi && (
                                <button disabled={!address || busy} onClick={() => load("enum")}>
                                    {offset ? t("Tải thêm", "More") : t("Đọc NFT từ hợp đồng", "Read collection")}{" "}
                                    · ERC721Enumerable
                                </button>
                            )}
                        </>
                    )}
                    {notice && <small role="status">{notice}</small>}
                    {items.length > 0 && (
                        <div className={styles.gallery}>
                            {items.map((x) => (
                                <Tile
                                    key={x.contract + x.id}
                                    item={x}
                                    kind={kind}
                                    lang={lang}
                                    selected={rows.some((r) => r[1] === x.id)}
                                    select={() => add(x)}
                                />
                            ))}
                        </div>
                    )}
                    {contract && (
                        <button onClick={() => add({ contract, id: "", balance: "" })}>
                            ＋ {t("Thêm thủ công", "Add manually")}
                        </button>
                    )}
                </>
            )}
            {rows.length > header && (
                <>
                    <strong>
                        {t("Đã chọn", "Selected")} · {rows.length - header} {t("lượt gửi", "transfers")}
                    </strong>
                    {rows.slice(0, 100 + header).map((r, i) =>
                        i < header ? null : (
                            <div className={styles.itemRow} key={i}>
                                <label>
                                    Token ID
                                    <input
                                        inputMode="numeric"
                                        readOnly={phase !== 0}
                                        value={r[1] ?? ""}
                                        onChange={(e) => edit(i, 1, e.target.value)}
                                    />
                                </label>
                                {contract && /^\d{1,78}$/.test(r[1] || "") && BigInt(r[1]) < 1n << 256n && (
                                    <a
                                        className={styles.nftReview}
                                        href={nftURL(contract, r[1])}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label={t("Xem NFT", "View NFT") + " #" + r[1] + " · OKX"}
                                    >
                                        {t("Xem NFT", "View NFT")} <ExternalLink size={14} aria-hidden />
                                    </a>
                                )}
                                {phase === 2 && multi && (
                                    <label>
                                        {t("Số lượng", "Quantity")}
                                        <input
                                            inputMode="numeric"
                                            value={r[2] ?? ""}
                                            onChange={(e) => edit(i, 2, e.target.value)}
                                        />
                                    </label>
                                )}
                                {phase > 0 && (
                                    <label>
                                        {t("Ví nhận", "Recipient")}
                                        <input
                                            placeholder="0x"
                                            readOnly={phase !== 1}
                                            value={r[0]}
                                            onChange={(e) => edit(i, 0, e.target.value)}
                                        />
                                    </label>
                                )}
                                {phase === 0 && (
                                    <button
                                        aria-label={t("Xóa dòng", "Remove row") + " " + (i + 1)}
                                        onClick={() => change(lines.filter((_, j) => j !== i).join("\n"))}
                                    >
                                        ×
                                    </button>
                                )}
                            </div>
                        ),
                    )}
                    {rows.length > 100 + header && (
                        <small>
                            {t(
                                "Chỉ hiển thị 100 dòng đầu. Sửa đầy đủ bên dưới.",
                                "Showing first 100 rows. Edit all below.",
                            )}
                        </small>
                    )}
                    <details hidden={phase !== 1}>
                        <summary>{t("Gán ví theo thứ tự", "Assign wallets in order")}</summary>
                        <textarea
                            rows={3}
                            placeholder={t("Mỗi dòng một ví", "One address per line")}
                            value={bulk}
                            onChange={(e) => setBulk(e.target.value)}
                        />
                        <button
                            disabled={
                                bulk.trim().split(/[\s,;]+/).length !== rows.length - header ||
                                !bulk
                                    .trim()
                                    .split(/[\s,;]+/)
                                    .every((a) => isAddress(a))
                            }
                            onClick={() => {
                                const list = bulk.trim().split(/[\s,;]+/);
                                change(
                                    rows
                                        .map((r, i) =>
                                            i < header ? lines[i] : [list[i - header], ...r.slice(1)].join(","),
                                        )
                                        .join("\n"),
                                );
                            }}
                        >
                            {t("Gán", "Assign")} · {rows.length - header}
                        </button>
                    </details>
                </>
            )}
        </>
    );
}
function nftURL(contract: Address, id: string) {
    return "https://web3.okx.com/nft/asset/xlayer/" + contract.toLowerCase() + "/" + BigInt(id).toString();
}

function Tile({
    item,
    kind,
    lang,
    selected,
    select,
}: {
    item: Item;
    kind: number;
    lang: string;
    selected: boolean;
    select: () => void;
}) {
    const client = usePublicClient({ chainId: 196 });
    const t = translator(lang);
    const disabled = kind === 2 && selected;
    const { data: collectionName } = useQuery({
        queryKey: ["nft-collection-name", 196, item.contract.toLowerCase()],
        enabled: !!client,
        retry: false,
        staleTime: 300000,
        queryFn: () =>
            client!.readContract({
                address: item.contract,
                abi: erc20Abi,
                functionName: "name",
                authorizationList: undefined,
            }),
    });
    const [meta, setMeta] = useState<Partial<Item>>({});
    useEffect(() => {
        const ac = new AbortController();
        if (client)
            metadata(client, item, kind, ac.signal)
                .then((x) => {
                    if (!ac.signal.aborted) setMeta(x);
                })
                .catch(() => {});
        return () => ac.abort();
    }, [client, item, kind]);
    return (
        <article className={styles.nftRow} data-selected={selected}>
            <div className={styles.nftIdentity}>
                <span className={styles.nftThumb}>
                    {meta.image ? (
                        <img
                            loading="lazy"
                            alt=""
                            referrerPolicy="no-referrer"
                            src={meta.image}
                            onError={() => setMeta({ ...meta, image: "" })}
                        />
                    ) : kind === 2 ? (
                        <Images size={22} />
                    ) : (
                        <Layers size={22} />
                    )}
                </span>
                <div>
                    <b dir="auto">
                        {meta.name?.trim() ||
                            collectionName?.trim().slice(0, 60) ||
                            (kind === 2 ? "ERC-721" : "ERC-1155")}
                    </b>
                    <small>
                        <b>#{item.id}</b> · {t("Trong ví", "Owned")} × {item.balance}
                    </small>
                </div>
            </div>
            <a
                className={styles.nftContract}
                href={explorer + "/token/" + item.contract}
                target="_blank"
                rel="noopener noreferrer"
            >
                {item.contract}
            </a>
            <div className={styles.nftActions}>
                <a
                    href={nftURL(item.contract, item.id)}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={t("Xem NFT", "View NFT") + " #" + item.id + " · OKX"}
                >
                    {t("Xem NFT", "View NFT")} <ExternalLink size={15} aria-hidden />
                </a>
                <button
                    type="button"
                    disabled={disabled}
                    onClick={select}
                    aria-label={
                        (disabled
                            ? t("Đã chọn", "Selected")
                            : selected
                              ? t("Thêm lượt", "Add again")
                              : t("Chọn", "Select")) +
                        " #" +
                        item.id
                    }
                >
                    {selected && <Check size={15} aria-hidden />}
                    {disabled
                        ? t("Đã chọn", "Selected")
                        : selected
                          ? t("Thêm lượt", "Add again")
                          : t("Chọn", "Select")}
                </button>
            </div>
        </article>
    );
}
