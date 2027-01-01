'use client';

import React from 'react';
import { Count } from './StakingMotion';
import { ConnectButton } from "../../../components/wallet/WalletConnection";
import { StakingTranslations } from '../i18n';
import './panels.css';

interface StakePanelProps {
    locale?: string;
    estimatesAvailable?: boolean;
    t: (key: keyof StakingTranslations) => string;
    isTokenApproved: boolean;
    connected?: boolean;
    feeBps?: bigint;
    isLoading: boolean;
    stakeAmount: string;
    setStakeAmount: (value: string) => void;
    userBalance: number;
    selectedLockOption: number;
    setSelectedLockOption: (id: number) => void;
    LOCK_OPTIONS_INFO: Array<{ id: number; name: string; nameKey?: string; color: string; multiplier: number; days?: number }>;
    formatNumber: (value: number | bigint | undefined) => string;
    formatInputNumber: (value: string) => string;
    unformatInputNumber: (value: string) => string;
    handleStakePreset: (percent: number) => void;
    handleMaxStake: () => void;
    handleStake: () => void;
    approve: () => void;
    onClose: () => void;
    onCollapse?: () => void;
    style?: React.CSSProperties;
    isExpanded?: boolean;
    onExpand?: () => void;
    minStakeAmount?: bigint;
    maxStakePerWallet?: bigint;
    userTotalStaked?: bigint;
    rewardRate?: bigint;
    earlyUnstakePenalty?: number;
    totalShares?: bigint;
    rewardRatePerSecond?: bigint;
}

export function StakePanel({
    t, locale, estimatesAvailable = true, connected = true, feeBps = 200n, isTokenApproved, isLoading, stakeAmount, setStakeAmount,
    userBalance, selectedLockOption, setSelectedLockOption, LOCK_OPTIONS_INFO,
    formatNumber, formatInputNumber, unformatInputNumber,
    handleStakePreset, handleMaxStake, handleStake, approve, onClose, onCollapse, style,
    isExpanded, onExpand,
    minStakeAmount, maxStakePerWallet, userTotalStaked, rewardRate, earlyUnstakePenalty,
    totalShares, rewardRatePerSecond
}: StakePanelProps) {

    const selectedOption = LOCK_OPTIONS_INFO.find(o => o.id === selectedLockOption);
    const stakeNum = parseFloat(stakeAmount) || 0;

    const minAmount = minStakeAmount ? Number(minStakeAmount) / 1e18 : 0;
    const maxAmount = maxStakePerWallet ? Number(maxStakePerWallet) / 1e18 : Infinity;
    const currentStaked = userTotalStaked ? Number(userTotalStaked) / 1e18 : 0;
    const remainingAllowance = maxAmount - currentStaked;

    const isAmountTooLow = stakeNum > 0 && stakeNum < minAmount;
    const isAmountTooHigh = stakeNum > 0 && stakeNum > remainingAllowance;
    const isValidAmount = stakeNum > 0 && !isAmountTooLow && !isAmountTooHigh && stakeNum <= userBalance;

    // Unified content for both compact and expanded views
    const renderContent = () => (
        <div className={`stake-panel-content ${isExpanded ? 'expanded' : 'compact'}`}>
            <>
                    {/* Balance Info Row */}
                    <div className="stake-info-grid">
                        <div className="info-box">
                            <span className="info-box-label">{t('balance')}</span>
                            <span className="info-box-value">{connected ? formatNumber(userBalance) : "—"}</span>
                        </div>
                        <div className="info-box">
                            <span className="info-box-label">{t('staked')}</span>
                            <span className="info-box-value">{connected ? formatNumber(userTotalStaked || BigInt(0)) : "—"}</span>
                        </div>
                    </div>

                    {/* Lock Options */}
                    {/* Amount Input */}
                    <div className="amount-section">
                        <label className="section-title" htmlFor="stake-value">{t('stakeAmount')}</label>
                        <div className="input-group">
                            <input id="stake-value"
                                type="text" inputMode="decimal" aria-label={t("stakeAmount")}
                                data-banmao-ai-id="staking.amount"
                                data-banmao-ai-label="BANMAO stake amount"
                                data-banmao-ai-action="fill"
                                data-banmao-ai-risk="reversible"
                                placeholder="0.00"
                                value={formatInputNumber(stakeAmount)}
                                onChange={(e) => {
                                    const rawValue = unformatInputNumber(e.target.value).replace(/[^0-9.]/g, '');
                                    if (/^\d{0,20}(?:\.\d{0,18})?$/.test(rawValue)) setStakeAmount(rawValue);
                                }}
                                onClick={(e) => e.stopPropagation()}
                                className="stake-input"
                            />
                            <span className="input-token">$BANMAO</span>
                        </div>
                        <div className="preset-row">
                            <button disabled={!connected} onClick={(e) => { e.stopPropagation(); handleStakePreset(0.25); }}>25%</button>
                            <button disabled={!connected} onClick={(e) => { e.stopPropagation(); handleStakePreset(0.50); }}>50%</button>
                            <button disabled={!connected} onClick={(e) => { e.stopPropagation(); handleStakePreset(0.75); }}>75%</button>
                            <button disabled={!connected} onClick={(e) => { e.stopPropagation(); handleMaxStake(); }}>MAX</button>
                        </div>
                    </div>

                    <div className="lock-section">
                        <label className="section-title">{t('selectLockDuration')}</label>
                        <div className="lock-grid">
                            {LOCK_OPTIONS_INFO.map((option) => (
                                <button type="button" aria-pressed={selectedLockOption === option.id}
                                    key={option.id} data-tier={option.id}
                                    className={`lock-card ${selectedLockOption === option.id ? 'selected' : ''}`}
                                    onClick={(e) => { e.stopPropagation(); setSelectedLockOption(option.id); }}
                                >
                                    <div className="lock-card-name">
                                        {option.nameKey ? t(option.nameKey as keyof StakingTranslations) : option.name}
                                    </div>
                                    <div className="lock-card-multiplier">{selectedLockOption === option.id ? <Count locale={locale} value={option.multiplier} digits={4} suffix="x"/> : option.multiplier + "x"}</div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Reward Calculator Section */}
                    {estimatesAvailable && stakeNum > 0 && !!rewardRatePerSecond && !!totalShares && (
                        <div className="reward-calculator" style={{
                            background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.1) 0%, rgba(6, 182, 212, 0.1) 100%)',
                            borderRadius: '12px',
                            padding: '12px',
                            marginTop: '12px',
                            border: '1px solid rgba(34, 197, 94, 0.3)'
                        }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--hub-ok)', marginBottom: '10px', textAlign: 'center' }}>
                                {t('estimatedEarnings')}
                            </div>

                            {(() => {
                                const shares = Number(totalShares) / 1e18;
                                const rate = Number(rewardRatePerSecond) / 1e18;
                                const devFee = Number(feeBps) / 100;
                                const rows = LOCK_OPTIONS_INFO.map(option => {
                                    const added = stakeNum * option.multiplier;
                                    const fraction = added / (shares + added);
                                    const daily = rate * fraction * 86400 * (1 - devFee / 100);
                                    const days = option.days ?? 0;
                                    return {option, days, fraction, daily, total:daily * days, apr:daily * 36500 / stakeNum};
                                });
                                const max = Math.max(...rows.map(row => row.total));
                                const selected = rows.find(row => row.option.id === selectedLockOption);
                                if (!selected) return null;
                                const {daily:netRewardPerDay, total:netTotalReward, days:lockDays} = selected;
                                const userPercentage = selected.fraction * 100;
                                const unlock = new Date(Date.now() + lockDays * 86400000);
                                const display = (n: number) => n.toLocaleString(locale, {maximumFractionDigits: 6});

                                return (
                                    <div style={{ fontSize: '11px', color: 'var(--hub-ink)' }}>
                                        <dl className="estimate-grid">
                                            <div><dt>APR</dt><dd><Count value={selected.apr} locale={locale} fixed suffix="%"/></dd></div>
                                            <div><dt>{t('unlock')}</dt><dd>{unlock.toLocaleDateString(locale, {day:'numeric', month:'short', year:'numeric'})}</dd></div>
                                            <div><dt>BANMAO / {t('perDay')}</dt><dd><Count locale={locale} value={netRewardPerDay} digits={6}/></dd></div>
                                            <div><dt>{selectedOption?.nameKey ? t(selectedOption.nameKey as keyof StakingTranslations) : selectedOption?.name}</dt><dd><Count locale={locale} value={netTotalReward} digits={6}/> BANMAO</dd></div>
                                        </dl>
                                        <p className="estimate-month">{t('monthlyEarnings')} · {display(netRewardPerDay * 30)} BANMAO</p>
                                        <div className="yield-bars">
                                            <div><span>{t("selectLockDuration")}</span><span>BANMAO</span><span>APR</span></div>
                                            {rows.map(({option, total, apr}) =>
                                                <button key={option.id} type="button" data-tier={option.id}
                                                    aria-pressed={option.id === selectedLockOption}
                                                    onClick={() => setSelectedLockOption(option.id)}>
                                                    <span>{option.nameKey ? t(option.nameKey as keyof StakingTranslations) : option.name}</span>
                                                    <i aria-hidden="true"><i style={{transform:"scaleX("+(max ? total/max : 0)+")"}}/></i>
                                                    <span>{total.toLocaleString(locale,{maximumFractionDigits:3})}</span>
                                                    <span>{apr.toFixed(2)}%</span>
                                                </button>)}
                                        </div>
                                        <details className="estimate-more">
                                            <summary>{t('estimateAfterFee').replace('2%', devFee + '%')}</summary>
                                            <p>{t('perHour')} {display(netRewardPerDay / 24)} BANMAO</p>
                                            <p>{t('poolPercentNote')} {display(userPercentage)}%</p>
                                            <p>{t('principalLabel')} {display(stakeNum)} BANMAO</p>
                                        </details>
                                        <div style={{ fontSize: '12px', color: 'var(--hub-ink)', marginTop: '8px', textAlign: 'center' }}>
                                            {t('estimateDisclaimer')}
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>
                    )}

                    {/* Validation */}
                    {isAmountTooLow && (
                        <div className="validation-msg error">⚠️ Min: {formatNumber(minStakeAmount)}</div>
                    )}
                    {connected && stakeNum > userBalance && (
                        <div className="validation-msg error">{t('insufficientBalance')}</div>
                    )}

                    {!connected ? <div className="desk-connect"><ConnectButton showBalance={false} /></div> : !isTokenApproved ? (
                <div className="approve-section">
                    <div className="approve-icon">🔓</div>
                    <h3>{t('approveToken')}</h3>
                    <p>{t('approveDesc')}</p>
                    <button
                        className="btn-approve"
                        onClick={(e) => { e.stopPropagation(); approve(); }}
                        disabled={isLoading}
                    >
                        {isLoading ? t('processing') : '✅ ' + t('stakingApprove')}
                    </button>
                </div>
                    ) : (
                    <button
                        className="btn-stake"
                        data-banmao-ai-id="staking.submit"
                        data-banmao-ai-label="Review and submit BANMAO stake"
                        data-banmao-ai-action="activate"
                        data-banmao-ai-risk="transaction"
                        onClick={(e) => { e.stopPropagation(); handleStake(); }}
                        disabled={!isValidAmount || isLoading}
                    >
                        {isLoading ? t('processing') : '🚀 ' + t('confirmStake')}
                    </button>
                    )}
                </>
        </div >
    );

    // ============ EXPANDED PANEL ============
    if (isExpanded) {
        return (
            <div
                className="circular-panel-component circular-panel-expanded panel-stake"
                onClick={(e) => e.stopPropagation()}
            >
                <div className="circular-panel-header">
                    <h2 className="circular-panel-title">🔒 {t('panelStake')}</h2>
                </div>
                <div className="circular-panel-content">
                    {renderContent()}
                </div>
                <button className="circular-panel-close" onClick={(e) => { e.stopPropagation(); onCollapse ? onCollapse() : onClose(); }}>
                    {t('closeBtn')}
                </button>
            </div>
        );
    }

    // ============ COMPACT PANEL ============
    return (
        <div className="circular-panel-component panel-stake" style={style} onClick={onExpand}>
            <div className="circular-panel-header">
                <h2 className="circular-panel-title">🔒 {t('panelStake')}</h2>
                <button className="circular-panel-close" onClick={(e) => { e.stopPropagation(); onClose(); }}>✕</button>
            </div>
            <div className="circular-panel-content">
                {renderContent()}
            </div>
        </div>
    );
}
