"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useReadContract } from "wagmi";
import { formatEther } from "viem";
import { CircleHelp, History, LockKeyhole } from "lucide-react";
import { ConnectButton } from "../../components/wallet/WalletConnection";
import { estimatedNetApr } from "../lib/overviewMetrics";
import { STAKING_ABI, STAKING_CONTRACT_ADDRESS } from "./contracts";
import { useStakingTranslations } from "./i18n";
import { useStaking } from "./useStaking";
import { useSound } from "./hooks/useSound";
import { StatsPanel, StakePanel, UnstakePanel, ClaimPanel, CompoundPanel, RightSidebar, LeftSidebar, ClaimHistoryPanel } from "./components";
import { useClaimHistory } from "./hooks/useClaimHistory";
import "./staking.css";
import "./workspace.css";

export default function StakingPage() {
    const { t, lang } = useStakingTranslations();
    const { playClick } = useSound();
    const [expandedPanel, setExpandedPanel] = useState<"stats" | "stake" | "unstake" | "claim" | "compound">("stake");
    const [section, setSection] = useState("trade");
    const [help, setHelp] = useState(false);
    const [history, setHistory] = useState(false);
    const { data: stakers } = useReadContract({
        address: STAKING_CONTRACT_ADDRESS, abi: STAKING_ABI,
        functionName: "getTotalStakers", chainId: 196, query: { refetchInterval: 60000 },
    });
    const [selectedLockOption, setSelectedLockOption] = useState(1); // 30 days default
    const [stakeAmount, setStakeAmount] = useState("");
    const [unstakeAmount, setUnstakeAmount] = useState("");

    const [txStatus, setTxStatus] = useState("");
    // Use the staking hook
    const {
        isConnected,
        address,
        userInfo,
        userSummary,
        stakeIds,
        vipTier,
        tokenBalance,
        allowance,
        pendingReward,
        globalStats,
        healthCheck,
        devFee,
        approve,
        stake,
        unstake,
        unstakeById,
        unstakePartial,
        claimReward,
        autoCompound,
        relock,
        refetchAll,
        isWritePending,
        isConfirming,
        isConfirmed,
        writeError,
        needsApproval,
        LOCK_OPTIONS_INFO,
        hasRpcError,
    } = useStaking();

    // Claim history hook - shows ALL claims from everyone (public)
    const { claimHistory, isLoading: isClaimHistoryLoading, error: claimHistoryError } = useClaimHistory(isConfirmed);

    // Handle transaction status
    useEffect(() => {
        if (isWritePending) {
            setTxStatus(t("stakingWaitWallet"));
        } else if (isConfirming) {
            setTxStatus(t("stakingTxPending"));
        } else if (isConfirmed) {
            setTxStatus(t("stakingTxSuccess"));
            setStakeAmount("");
            setUnstakeAmount("");
            const timer = setTimeout(() => setTxStatus(""), 3000);
            return () => clearTimeout(timer);
        } else if (writeError) {
            setTxStatus(`Error: ${writeError.message.slice(0, 50)}...`);
            const timer = setTimeout(() => setTxStatus(""), 5000);
            return () => clearTimeout(timer);
        }
    }, [isWritePending, isConfirming, isConfirmed, writeError, t]);

    const formatNumber = (value: number | bigint | undefined) => value === undefined ? "—" :
        (typeof value === "bigint" ? Number(formatEther(value)) : value).toLocaleString(lang, { maximumFractionDigits: 2 });
    // Get user balance
    const userBalance = tokenBalance ? Number(formatEther(tokenBalance)) : 0;

    // Keep the approval action explicit when the current amount exceeds the allowance.
    const isTokenApproved = allowance > 0n && (!Number(stakeAmount) || !needsApproval(Number(stakeAmount).toFixed(2)));

    // Format OKB

    // Format number with commas for input display
    const formatInputNumber = (val: string) => {
        if (!val) return '';
        const parts = val.split('.');
        parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
        return parts.join('.');
    };

    // Remove commas for calculation
    const unformatInputNumber = (val: string) => {
        return val.replace(/,/g, '');
    };

    // Is loading
    const isLoading = isWritePending || isConfirming;

    // Helper to get safe max stakeable amount (considering wallet balance and contract limits)
    const getSafeMaxStake = useCallback(() => {
        const currentStaked = userInfo?.amount ? Number(formatEther(userInfo.amount)) : 0;
        const maxTotalCap = globalStats.maxStake > BigInt(0) ? Number(formatEther(globalStats.maxStake)) : Infinity;

        // Calculate how much more this user can stake before hitting the wallet limit
        const remainingLimit = maxTotalCap !== Infinity ? Math.max(0, maxTotalCap - currentStaked) : Infinity;

        // Final cap is the smaller of: their balance OR their remaining contract limit
        return Math.min(remainingLimit, userBalance);
    }, [globalStats.maxStake, userInfo?.amount, userBalance]);

    // Handle stake
    const handleStake = async () => {
        // Guard: contract paused
        if (globalStats.isPaused) return;
        let rawAmount = unformatInputNumber(stakeAmount);
        if (!rawAmount || isNaN(parseFloat(rawAmount)) || parseFloat(rawAmount) <= 0) return;
        // Guard: minStake not yet loaded from contract
        if (globalStats.minStake === BigInt(0)) return;

        const max = getSafeMaxStake();
        const min = Number(formatEther(globalStats.minStake));

        let val = parseFloat(rawAmount);
        if (val < min) val = min;
        if (val > max) val = max;

        // Update UI state so user sees the adjustment
        const correctedAmount = val.toFixed(2);
        setStakeAmount(correctedAmount);
        rawAmount = correctedAmount;

        // Check if approval needed
        if (needsApproval(rawAmount)) {
            setTxStatus(t('processing'));
            await approve();
            return;
        }

        setTxStatus(t('processing'));
        await stake(rawAmount, selectedLockOption);
    };

    // Handle unstake
    const handleUnstake = async () => {
        let rawAmount = unformatInputNumber(unstakeAmount);
        if (!rawAmount || isNaN(parseFloat(rawAmount)) || parseFloat(rawAmount) <= 0) return;

        // Final safety cap (can't unstake more than you have)
        const maxAvailable = userInfo?.amount ? Number(formatEther(userInfo.amount)) : 0;
        let val = parseFloat(rawAmount);
        if (val > maxAvailable) val = maxAvailable;

        const correctedAmount = val.toFixed(2);
        setUnstakeAmount(correctedAmount);
        rawAmount = correctedAmount;

        setTxStatus(t('processing'));
        await unstake(rawAmount);
    };

    // Handle claim
    const handleClaim = async () => {
        setTxStatus(t('processing'));
        await claimReward();
    };

    // Handle compound
    const handleCompound = async () => {
        setTxStatus(t('processing'));
        await autoCompound();
    };

    // Handle relock (V30)
    const handleRelock = async (stakeId: number, newLockOptionId: number) => {
        setTxStatus(t('processing'));
        await relock(stakeId, newLockOptionId);
    };

    // Handle donate

    // Handle max buttons
    const handleMaxStake = () => {
        const safeMax = getSafeMaxStake();
        setStakeAmount(safeMax.toFixed(2));
    };

    const handleMaxUnstake = () => {
        if (userInfo) setUnstakeAmount(formatEther(userInfo.amount));
    };

    // Preset button calculation helper
    const handleStakePreset = (percent: number) => {
        const safeMax = getSafeMaxStake();
        const amount = Math.min(userBalance * percent, safeMax);
        setStakeAmount(amount.toFixed(2));
    };

    const handleUnstakePreset = (percent: number) => {
        if (!userInfo) return;
        const total = Number(formatEther(userInfo.amount));
        setUnstakeAmount((total * percent).toFixed(2));
    };

    const [defiEnabled, setDefiEnabled] = useState(true);
    const [checkingAccess, setCheckingAccess] = useState(true);

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const saved = localStorage.getItem('DEFI_ENABLED');
            setDefiEnabled(saved !== 'false');
        }
        setCheckingAccess(false);
    }, []);

    // Show loading while checking access
    if (checkingAccess) {
        return (
            <div className="staking-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
                <div style={{ color: 'var(--hub-ink)', fontSize: '18px' }}>{t('loading')}</div>
            </div>
        );
    }

    // Show disabled screen if DeFi is turned off
    if (!defiEnabled) {
        return (
            <div className="staking-page" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', gap: '20px' }}>
                <div style={{ fontSize: '80px' }}>🚫</div>
                <h1 style={{ color: 'var(--hub-ink)', fontSize: '28px', margin: 0 }}>
                    {t('defiDisabled')}
                </h1>
                <p style={{ color: '#94a3b8', fontSize: '16px', textAlign: 'center', maxWidth: '400px' }}>
                    {t('defiDisabledDesc')}
                </p>
                <Link href="/" style={{
                    padding: '12px 24px',
                    background: 'linear-gradient(135deg, #a855f7, #6366f1)',
                    color: 'var(--hub-ink)',
                    borderRadius: '10px',
                    textDecoration: 'none',
                    fontWeight: 600
                }}>
                    ← {t('defiBackHome')}
                </Link>
            </div>
        );
    }

    const apr = estimatedNetApr(globalStats.rewardRate, globalStats.totalShares, globalStats.rewardBucket, devFee,
        LOCK_OPTIONS_INFO.map(option => BigInt(Math.round(option.multiplier * 10000))));
    const actions = {stake: t('orbStake'), unstake: t('orbUnstake'), claim: t('orbClaim'), compound: t('orbCompound'), stats: t('orbStats')};
    const select = (key: keyof typeof actions) => {
        playClick();
        setExpandedPanel(key);
        setSection('trade');
    };
    return (
        <div className="staking-page stake-desk" data-view={section}>
            <header className="desk-heading">
                <h1><LockKeyhole size={22} /> Staking</h1>
                <button aria-expanded={history} onClick={() => setHistory(!history)}><History size={17}/>{t('claimHistoryTitle')}</button>
                <button aria-label={t('tourWelcomeTitle')} aria-expanded={help} onClick={() => setHelp(!help)}><CircleHelp size={19}/></button>
            </header>
            {help && <aside className="desk-help">
                <p>{t("tourStakeOrbDesc")}</p><p>{t("tourUnstakeOrbDesc")}</p>
                <p>{t("tourClaimOrbDesc")}</p><p>{t("tourCompoundOrbDesc")}</p>
            </aside>}
            {globalStats.isPaused && <p role="alert">{lang === "vi" ? "Hợp đồng đã tạm dừng giao dịch." : "Contract paused. Transactions are disabled."}</p>}
            {hasRpcError && !globalStats.isPaused && <p role="alert">{lang === "vi" ? "Lỗi kết nối RPC. Dữ liệu có thể chưa cập nhật." : "RPC connection issue. Data may be stale."}</p>}
            {txStatus && <p role="status">{txStatus}</p>}
            {history && <div className="desk-history">
            <ClaimHistoryPanel
                claimHistory={claimHistory}
                isLoading={isClaimHistoryLoading}
                hasError={!!claimHistoryError}
                t={t}
            />
            </div>}
            <div className="desk-summary">
                <div>TVL <b>{hasRpcError ? "—" : formatNumber(globalStats.totalStaked)}</b></div>
                <div>{t("sphereRewardPool")}<b>{hasRpcError ? "—" : formatNumber(globalStats.rewardBucket)}</b></div>
                <div>{t("stakers")}<b>{stakers?.toString() ?? "—"}</b></div>
                <div>Max APR <b>{hasRpcError || apr === undefined ? "—" : apr.toFixed(2) + "%"}</b></div>
            </div>
            <nav className="desk-switch">
                {Object.entries({trade: "Staking", position: t("statsMyStake"), ranks: t("leaderboardTitle")}).map(([key,label]) =>
                    <button key={key} aria-pressed={section === key} onClick={() => setSection(key)}>{label}</button>)}
            </nav>
            <div className="desk-columns">
                <aside className="desk-position">
                    <h2>{t('statsMyStake')}</h2>
                    <div className="reward-globe" aria-hidden="true" />
                    <span>{t("staked")}</span>
                    <strong>{isConnected ? formatNumber(userInfo?.amount) : "—"} BANMAO</strong>
                    <span>{t("pendingRewards")}</span>
                    <strong>{isConnected ? Number(formatEther(pendingReward)).toLocaleString(lang, {maximumFractionDigits: 6}) : "—"}</strong>
                    <button onClick={() => select("claim")}>{actions.claim}</button>
                    <button onClick={() => select("unstake")}>{actions.unstake} · {stakeIds?.length ?? 0}</button>
                    <button onClick={() => select("compound")}>{actions.compound}</button>
                    <button onClick={() => select("stats")}>{actions.stats}</button>
                </aside>
                <section className="desk-form">
                    <nav className="desk-tabs">
                        {(["stake","unstake","claim"] as const).map(key =>
                            <button key={key} aria-pressed={expandedPanel === key} onClick={() => select(key)}>{actions[key]}</button>)}
                    </nav>
                    {!isConnected && expandedPanel !== "stake" && expandedPanel !== "stats"
                        ? <div className="desk-connect"><ConnectButton showBalance={false}/></div> :
                        <>
                    {expandedPanel === 'stats' && (
                        <StatsPanel
                            t={t}
                            globalStats={globalStats}
                            healthCheck={healthCheck}
                            userInfo={userInfo}
                            isConnected={isConnected}
                            pendingReward={pendingReward}
                            vipTier={vipTier}
                            walletBalance={userBalance}
                            formatNumber={formatNumber}
                            onClose={() => setExpandedPanel('stake')}
                            isExpanded={true}
                        />
                    )}
                    {expandedPanel === 'stake' && (
                        <StakePanel
                            t={t}
                            isTokenApproved={isTokenApproved}
                            connected={isConnected}
                            feeBps={devFee}
                            isLoading={isLoading}
                            stakeAmount={stakeAmount}
                            setStakeAmount={setStakeAmount}
                            userBalance={userBalance}
                            selectedLockOption={selectedLockOption}
                            setSelectedLockOption={setSelectedLockOption}
                            LOCK_OPTIONS_INFO={LOCK_OPTIONS_INFO}
                            formatNumber={formatNumber}
                            formatInputNumber={formatInputNumber}
                            unformatInputNumber={unformatInputNumber}
                            handleStakePreset={handleStakePreset}
                            handleMaxStake={handleMaxStake}
                            handleStake={handleStake}
                            approve={approve}
                            onClose={() => setExpandedPanel('stake')}
                            isExpanded={true}
                            minStakeAmount={globalStats?.minStake}
                            maxStakePerWallet={globalStats?.maxStake}
                            userTotalStaked={userInfo?.amount}
                            rewardRate={globalStats?.rewardRate}
                            earlyUnstakePenalty={globalStats?.penalty ? Number(globalStats.penalty) : undefined}
                            totalShares={globalStats?.totalShares}
                            rewardRatePerSecond={globalStats?.rewardRate}
                        />
                    )}
                    {expandedPanel === 'unstake' && (
                        <UnstakePanel
                            t={t}
                            isLoading={isLoading}
                            unstakeAmount={unstakeAmount}
                            setUnstakeAmount={setUnstakeAmount}
                            userInfo={userInfo}
                            isConnected={isConnected}
                            formatNumber={formatNumber}
                            formatInputNumber={formatInputNumber}
                            unformatInputNumber={unformatInputNumber}
                            handleUnstakePreset={handleUnstakePreset}
                            handleMaxUnstake={handleMaxUnstake}
                            handleUnstake={handleUnstake}
                            onClose={() => setExpandedPanel('stake')}
                            isExpanded={true}
                            address={address}
                            stakeIds={stakeIds}
                            onUnstakeById={unstakeById}
                            onUnstakePartial={unstakePartial}
                            earlyUnstakePenalty={globalStats?.penalty ? Number(globalStats.penalty) : undefined}
                            gracePeriodDuration={globalStats?.gracePeriod ? Number(globalStats.gracePeriod) : undefined}
                            LOCK_OPTIONS_INFO={LOCK_OPTIONS_INFO}
                            onRelock={handleRelock}
                            pendingReward={pendingReward}
                            totalShares={globalStats?.totalShares}
                            rewardRatePerSecond={globalStats?.rewardRate}
                        />
                    )}
                    {expandedPanel === 'claim' && (
                        <ClaimPanel
                            t={t}
                            isLoading={isLoading}
                            pendingReward={pendingReward}
                            formatNumber={formatNumber}
                            handleClaim={handleClaim}
                            onClose={() => setExpandedPanel('stake')}
                            isExpanded={true}
                            address={address}
                            stakeIds={stakeIds}
                            userTotalShares={userSummary?.totalShares}
                            globalTotalShares={globalStats?.totalShares}
                            rewardRatePerSecond={globalStats?.rewardRate}
                            devFee={devFee}
                            lockOptionsInfo={LOCK_OPTIONS_INFO}
                            lang={lang}
                            rewardBucket={globalStats?.rewardBucket}
                        />
                    )}
                    {expandedPanel === 'compound' && (
                        <CompoundPanel
                            t={t}
                            isLoading={isLoading}
                            handleCompound={handleCompound}
                            onClose={() => setExpandedPanel('stake')}
                            isExpanded={true}
                        />
                    )}
                        </>}
                </section>
                <aside className="desk-community">
            <LeftSidebar
                formatNumber={formatNumber}
                address={address}
                LOCK_OPTIONS_INFO={LOCK_OPTIONS_INFO}
            />

            <RightSidebar
                isConnected={isConnected}
                formatNumber={formatNumber}
                address={address}
                globalStats={{ rewardBucket: globalStats?.rewardBucket }}
                onRefresh={refetchAll}
            />

                </aside>
            </div>
        </div>
    );
}
