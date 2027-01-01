"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { translations, Language, LANGUAGES } from "./i18n";
import dynamic from "next/dynamic";
import "./airdrop.css";
import "./workspace.css";
import { configured, distributor, explorer } from "./distributor/network";

const AirdropPanel = dynamic(() => import("./components/AirdropPanel"), {
    ssr: false,
    loading: () => (
        <div className="airdrop-skeleton">
            <div className="airdrop-skeleton-line w60" />
            <div className="airdrop-skeleton-line w80" />
            <div className="airdrop-skeleton-line h40" />
            <div className="airdrop-skeleton-line w40" />
            <div className="airdrop-skeleton-line h40" />
            <div className="airdrop-skeleton-line w60" />
        </div>
    ),
});

// ===================== SPOTLIGHT TOUR (same pattern as /defi/burn) =====================
const AIRDROP_TOUR_STORAGE_KEY = "banmao_airdrop_tour_v2_dismissed";

type TourPosition = "top" | "bottom" | "left" | "right";
interface TourStep {
    selector: string;
    title: string;
    desc: string;
    position: TourPosition;
}

function AirdropTourModal({ t, theme, compact, onClose, onDismissForever }: { t: (key: string) => string; theme: "dark" | "light"; compact: boolean; onClose: () => void; onDismissForever: () => void }) {
    const [step, setStep] = useState(0);
    const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
    const [dontShowAgain, setDontShowAgain] = useState(false);

    const steps = useMemo<TourStep[]>(() => compact ? [
        { selector: ".airdrop-panel-header-v2", title: t("tourAirdropStep1Title"), desc: t("tourAirdropStep1Desc"), position: "bottom" },
        { selector: ".airdrop-token-selector", title: t("tourAirdropStep4Title"), desc: t("tourAirdropStep4Desc"), position: "bottom" },
        { selector: ".airdrop-execute-btn", title: t("tourAirdropStep7Title"), desc: t("tourAirdropStep7Desc"), position: "top" },
    ] : [
        { selector: ".airdrop-panel-header-v2", title: t("tourAirdropStep1Title"), desc: t("tourAirdropStep1Desc"), position: "bottom" },
        { selector: ".airdrop-data-tabs", title: t("tourAirdropStep2Title"), desc: t("tourAirdropStep2Desc"), position: "bottom" },
        { selector: ".airdrop-tab[data-tab='manual']", title: t("tourManualTitle"), desc: t("tourManualDesc"), position: "bottom" },
        { selector: ".airdrop-tab[data-tab='scan']", title: t("tourScanTitle"), desc: t("tourScanDesc"), position: "bottom" },
        { selector: ".airdrop-tab[data-tab='csv']", title: t("tourCsvTitle"), desc: t("tourCsvDesc"), position: "bottom" },
        { selector: ".airdrop-token-selector", title: t("tourAirdropStep4Title"), desc: t("tourAirdropStep4Desc"), position: "bottom" },
        { selector: ".airdrop-amount-section", title: t("tourAirdropStep5Title"), desc: t("tourAirdropStep5Desc"), position: "top" },
        { selector: ".airdrop-balance-gas-row", title: t("tourAirdropStep6Title"), desc: t("tourAirdropStep6Desc"), position: "top" },
        { selector: "[data-distributor-picker]", title: t("tourSpeedTitle"), desc: t("tourSpeedDesc"), position: "top" },
        { selector: ".airdrop-execute-btn", title: t("tourAirdropStep7Title"), desc: t("tourAirdropStep7Desc"), position: "top" },
    ], [compact, t]);

    useEffect(() => {
        const currentStep = steps[step];
        if (!currentStep) return;

        let cancelled = false;
        let frame = 0;
        let retryTimer: ReturnType<typeof setTimeout> | undefined;
        let attempts = 0;
        let observedTarget: HTMLElement | null = null;

        const isVisibleTarget = (element: Element): element is HTMLElement => {
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden";
        };

        const findVisibleTarget = () =>
            Array.from(document.querySelectorAll(currentStep.selector))
                .find(isVisibleTarget) as HTMLElement | undefined;

        const measure = () => {
            if (cancelled) return;
            const element = findVisibleTarget();
            if (element) {
                if (observedTarget !== element) {
                    if (observedTarget) resizeObserver.unobserve(observedTarget);
                    observedTarget = element;
                    resizeObserver.observe(element);
                }
                setTargetRect(element.getBoundingClientRect());
                return;
            }

            if (observedTarget) {
                resizeObserver.unobserve(observedTarget);
                observedTarget = null;
            }
            setTargetRect(null);
            if (attempts++ < 20) retryTimer = setTimeout(findAndReveal, 80);
        };

        const findAndReveal = () => {
            if (cancelled) return;

            // Switch modes first, then wait for React to commit the newly visible controls.
            if ([2, 5, 6, 7, 8, 9].includes(step)) {
                const manualBtn = document.querySelector<HTMLElement>(".airdrop-tab[data-tab='manual']");
                const activeTab = document.querySelector(".airdrop-tab.active");
                if (manualBtn && activeTab && !activeTab.matches("[data-tab='manual']")) {
                    manualBtn.click();
                    retryTimer = setTimeout(findAndReveal, 80);
                    return;
                }
            }

            const element = findVisibleTarget();
            if (!element) {
                setTargetRect(null);
                if (attempts++ < 20) retryTimer = setTimeout(findAndReveal, 80);
                return;
            }

            const targetPosition = window.getComputedStyle(element).position;
            if (targetPosition !== "fixed" && targetPosition !== "sticky") {
                element.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
            }
            frame = requestAnimationFrame(() => {
                frame = requestAnimationFrame(measure);
            });
        };

        const updatePosition = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(measure);
        };

        const resizeObserver = new ResizeObserver(updatePosition);
        const mutationObserver = new MutationObserver(() => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(findAndReveal);
        });

        setTargetRect(null);
        frame = requestAnimationFrame(findAndReveal);
        const pageRoot = document.querySelector(".defi-airdrop-page");
        if (pageRoot) {
            mutationObserver.observe(pageRoot, {
                childList: true,
                subtree: true,
                attributes: true,
                attributeFilter: ["class", "data-tab"],
            });
        }
        window.addEventListener("resize", updatePosition);
        window.addEventListener("scroll", updatePosition, { passive: true });

        return () => {
            cancelled = true;
            cancelAnimationFrame(frame);
            if (retryTimer) clearTimeout(retryTimer);
            resizeObserver.disconnect();
            mutationObserver.disconnect();
            window.removeEventListener("resize", updatePosition);
            window.removeEventListener("scroll", updatePosition);
        };
    }, [step, steps]);

    const getTooltipStyle = (): React.CSSProperties => {
        const tooltipWidth = 340;
        const safeMargin = 10;
        const tooltipHeight = Math.min(360, window.innerHeight - safeMargin * 2);
        const padding = 16;

        if (!targetRect) {
            return { top: "50%", left: "50%", transform: "translate(-50%, -50%)", maxWidth: `calc(100vw - ${safeMargin * 2}px)` };
        }

        const position = steps[step]?.position || "bottom";
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let top: number | undefined, left: number | undefined, bottom: number | undefined, right: number | undefined;

        switch (position) {
            case "bottom": top = targetRect.bottom + padding; left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2; break;
            case "top": bottom = vh - targetRect.top + padding; left = targetRect.left + targetRect.width / 2 - tooltipWidth / 2; break;
            case "left": top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2; right = vw - targetRect.left + padding; break;
            case "right": top = targetRect.top + targetRect.height / 2 - tooltipHeight / 2; left = targetRect.right + padding; break;
        }

        const actualWidth = Math.min(tooltipWidth, vw - safeMargin * 2);
        if (left !== undefined) left = Math.max(safeMargin, Math.min(left, vw - actualWidth - safeMargin));
        if (right !== undefined) right = Math.max(safeMargin, Math.min(right, vw - actualWidth - safeMargin));
        if (top !== undefined) top = Math.max(safeMargin, Math.min(top, vh - tooltipHeight - safeMargin));
        if (bottom !== undefined) bottom = Math.max(safeMargin, Math.min(bottom, vh - tooltipHeight - safeMargin));

        const style: React.CSSProperties = {
            maxWidth: `calc(100vw - ${safeMargin * 2}px)`,
            width: Math.min(tooltipWidth, vw - safeMargin * 2),
            maxHeight: `calc(100dvh - ${safeMargin * 2}px)`,
            overflowY: "auto",
        };
        if (top !== undefined) style.top = top;
        if (left !== undefined) style.left = left;
        if (right !== undefined) style.right = right;
        if (bottom !== undefined) style.bottom = bottom;
        return style;
    };

    return createPortal(
        <>
            <style>{`
                @keyframes airdrop-spotlight-pulse {
                    0%, 100% { box-shadow: 0 0 0 4px rgba(249, 115, 22, 0.6), 0 0 20px rgba(249, 115, 22, 0.4); }
                    50% { box-shadow: 0 0 0 8px rgba(249, 115, 22, 0.4), 0 0 40px rgba(249, 115, 22, 0.6); }
                }
                @keyframes airdrop-hand-bounce {
                    0%, 100% { transform: translate(-50%, -50%) translateY(0) rotate(-15deg); }
                    50% { transform: translate(-50%, -50%) translateY(-12px) rotate(-15deg); }
                }
                @keyframes airdrop-tooltip-slide {
                    0% { opacity: 0; transform: translateY(20px) scale(0.95); }
                    100% { opacity: 1; transform: translateY(0) scale(1); }
                }
            `}</style>

            {/* Dark overlay with spotlight cutout */}
            <div className="airdrop-tour-layer" style={{ position: "fixed", inset: 0, zIndex: 99990, pointerEvents: "none" }}>
                <svg style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "auto" }} onClick={onClose}>
                    <defs>
                        <mask id="airdrop-spotlight-mask">
                            <rect x="0" y="0" width="100%" height="100%" fill="white" />
                            {targetRect && (
                                <rect
                                    x={targetRect.left - 12}
                                    y={targetRect.top - 12}
                                    width={targetRect.width + 24}
                                    height={targetRect.height + 24}
                                    rx="14" fill="black"
                                />
                            )}
                        </mask>
                    </defs>
                    <rect x="0" y="0" width="100%" height="100%" fill="rgba(0, 0, 0, 0.8)" mask="url(#airdrop-spotlight-mask)" />
                </svg>

                {/* Spotlight border */}
                {targetRect && (
                    <div style={{
                        position: "fixed", left: targetRect.left - 12, top: targetRect.top - 12,
                        width: targetRect.width + 24, height: targetRect.height + 24,
                        borderRadius: "14px", border: "3px solid #f97316",
                        pointerEvents: "none", zIndex: 99995,
                        animation: "airdrop-spotlight-pulse 2s ease-in-out infinite",
                        transition: "all 0.4s ease-out",
                    }} />
                )}

                {/* Pointing hand */}
                {targetRect && (
                    <div style={{
                        position: "fixed", left: targetRect.right + 10, top: targetRect.bottom + 10,
                        fontSize: "36px", filter: "drop-shadow(0 4px 12px rgba(0,0,0,0.6))",
                        animation: "airdrop-hand-bounce 0.8s ease-in-out infinite",
                        pointerEvents: "none", zIndex: 99996, transition: "all 0.4s ease-out",
                    }}>👆</div>
                )}

                {/* Tooltip */}
                <div
                    key={step}
                    className="airdrop-tour-tooltip"
                    role="dialog"
                    aria-modal="true"
                    aria-label={steps[step].title}
                    style={{
                        position: "fixed", ...getTooltipStyle(),
                        background: theme === "light" ? "linear-gradient(145deg, #f7f2ed, #efe8e0)" : "linear-gradient(145deg, rgba(35, 25, 60, 0.98), rgba(20, 12, 45, 0.98))",
                        backdropFilter: "blur(24px)", borderRadius: "20px",
                        border: theme === "light" ? "2px solid rgba(234, 88, 12, 0.3)" : "2px solid rgba(249, 115, 22, 0.5)",
                        boxShadow: theme === "light" ? "0 20px 60px rgba(0, 0, 0, 0.15), 0 0 40px rgba(249, 115, 22, 0.1)" : "0 20px 60px rgba(0, 0, 0, 0.6), 0 0 40px rgba(249, 115, 22, 0.25)",
                        padding: "16px", zIndex: 99997, pointerEvents: "auto",
                        animation: "airdrop-tooltip-slide 0.4s ease-out forwards",
                        boxSizing: "border-box",
                    }}
                    onClick={e => e.stopPropagation()}
                >
                    {/* Progress dots */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
                        <div style={{ display: "flex", gap: "4px" }}>
                            {steps.map((_, idx) => (
                                <div key={idx} style={{
                                    width: idx === step ? "20px" : "8px", height: "8px", borderRadius: "4px",
                                    background: idx === step ? "linear-gradient(90deg, #f97316, #fbbf24)" : idx < step ? "#22c55e" : theme === "light" ? "rgba(0,0,0,0.12)" : "rgba(255,255,255,0.2)",
                                    transition: "all 0.3s", cursor: "pointer",
                                }} onClick={() => setStep(idx)} />
                            ))}
                        </div>
                        <span style={{ fontSize: "12px", color: "#f97316" }}>{step + 1}/{steps.length}</span>
                    </div>

                    {/* Title */}
                    <h3 style={{ margin: "0 0 8px 0", fontSize: "16px", fontWeight: 700, color: "#ea580c", textShadow: theme === "light" ? "none" : "0 0 10px rgba(249, 115, 22, 0.5)" }}>
                        {steps[step].title}
                    </h3>

                    {/* Description */}
                    <p style={{ margin: "0 0 16px 0", fontSize: "13px", lineHeight: 1.6, overflowWrap:"anywhere", color: theme === "light" ? "#4a4555" : "#e2e8f0" }}>
                        {steps[step].desc}
                    </p>

                    {/* Navigation + Don't show again */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <button onClick={() => { if (dontShowAgain) onDismissForever(); onClose(); }} style={{ padding: "8px 16px", background: "transparent", border: theme === "light" ? "1px solid rgba(0,0,0,0.15)" : "1px solid rgba(255,255,255,0.2)", borderRadius: "20px", color: theme === "light" ? "#8a8595" : "rgba(255,255,255,0.6)", fontSize: "12px", cursor: "pointer" }}>
                                ✕ Skip
                            </button>
                            <div style={{ display: "flex", gap: "8px" }}>
                                {step > 0 && (
                                    <button onClick={() => setStep(s => s - 1)} style={{ padding: "8px 16px", background: theme === "light" ? "rgba(0,0,0,0.04)" : "rgba(255,255,255,0.1)", border: theme === "light" ? "1px solid rgba(0,0,0,0.1)" : "1px solid rgba(255,255,255,0.2)", borderRadius: "20px", color: theme === "light" ? "#1a1a2e" : "#e2e8f0", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                                        {t("guidePrev")}
                                    </button>
                                )}
                                <button onClick={() => { if (step < steps.length - 1) setStep(s => s + 1); else { if (dontShowAgain) onDismissForever(); onClose(); } }} style={{
                                    padding: "8px 20px",
                                    background: step === steps.length - 1 ? "linear-gradient(135deg, #22c55e, #16a34a)" : "linear-gradient(135deg, #f97316, #ea580c)",
                                    border: "none", borderRadius: "20px", color: "white", fontSize: "12px", fontWeight: 700, cursor: "pointer",
                                    boxShadow: "0 0 15px rgba(249, 115, 22, 0.4)",
                                }}>
                                    {step === steps.length - 1 ? `${t("guideStart")} ✅` : `${t("guideNext")}`}
                                </button>
                            </div>
                        </div>
                        {/* Don't show again checkbox */}
                        <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "11px", color: theme === "light" ? "rgba(0,0,0,0.35)" : "rgba(255,255,255,0.4)", justifyContent: "center" }}>
                            <input
                                type="checkbox"
                                checked={dontShowAgain}
                                onChange={e => setDontShowAgain(e.target.checked)}
                                style={{ accentColor: "#f97316", width: "14px", height: "14px", cursor: "pointer" }}
                            />
                            {t("tourDontShowAgain")}
                        </label>
                    </div>
                </div>
            </div>
        </>,
        document.body
    );
}

// ===================== MAIN PAGE =====================
function TechnicalDetails({ lang }: { lang: string }) {
    const vi = lang === "vi";
    const groups = [
    {
        title: vi ? "Gửi tài sản và tính phí" : "Transfers and fees",
        rows: [
            ["sendBatch", vi ? "Mỗi lô dùng một tài sản, tối đa 200 lượt chuyển. Nếu một lượt lỗi, toàn bộ lô đó hoàn tác." : "One asset per batch, up to 200 transfers. A failed transfer reverts that entire batch."],
            ["OKB · ERC-20", vi ? "Gửi cùng mức hoặc theo từng ví. Có thể gửi kèm một mức OKB cho mỗi lượt chuyển token hoặc NFT." : "Send equal or custom amounts. Token and NFT transfers can include a fixed OKB top-up per transfer."],
            ["ERC-721 · ERC-1155", vi ? "ERC-721 dùng một ID riêng mỗi lượt. ERC-1155 cho phép dùng chung ID hoặc chọn từng ID và số bản." : "Use a unique ID per ERC-721 transfer. ERC-1155 supports shared or individual IDs and quantities."],
            ["quote", vi ? "Phí dịch vụ bằng số lượt nhân đơn giá Standard hoặc Quantum, tối đa 0.0001 OKB mỗi lượt. Phí bằng 0 nếu ví được miễn hoặc hợp đồng đã tắt thu phí. Gas tính riêng." : "Transfers × Standard or Quantum rate, capped at 0.0001 OKB per transfer. Disabled fees or exempt wallets pay zero. Gas is separate."],
        ],
    },
    {
        title: vi ? "Quyền trên hợp đồng tài sản" : "Asset contract permissions",
        rows: [
            ["approve · allowance", vi ? "Đặt và xem hạn mức ERC-20 của MultiSender. Đặt về 0 để thu hồi. OKB không cần cấp quyền." : "Set and read MultiSender’s ERC-20 allowance. Set it to zero to revoke. Native OKB needs no approval."],
            ["setApprovalForAll · isApprovedForAll", vi ? "Cấp, thu hồi hoặc kiểm tra quyền chuyển toàn bộ NFT của ví trong bộ sưu tập đã chọn." : "Grant, revoke or check operator access to all of your NFTs in the selected collection."],
        ],
    },
    {
        title: vi ? "Phương thức gửi và xác minh" : "Signing and verification",
        rows: [
            ["Standard · Quantum", vi ? "Standard dùng giao dịch ví thông thường. Quantum kiểm tra thêm chữ ký ML-DSA-65 cho dữ liệu lô, phí, mạng, hợp đồng và ví gửi." : "Standard uses a wallet transaction. Quantum also verifies an ML-DSA-65 signature covering the batch, fee, chain, contract and sender."],
            ["nonces · deadline", vi ? "Mỗi lần xác minh dùng số thứ tự riêng. Hạn chữ ký không quá 7 ngày kể từ lúc hợp đồng kiểm tra." : "Each verification uses a distinct nonce. The deadline must be within seven days of verification."],
            ["registerQuantumKey · rotateQuantumKey", vi ? "Ghim khóa Quantum cho ví. Đổi hoặc bỏ ghim cần chữ ký của khóa hiện tại. Ghim khóa không chặn Standard." : "Pin a Quantum key. Rotation or removal requires the current key’s signature. Standard remains available."],
            ["Sent · QuantumVerified", vi ? "Sent ghi tổng lượng gửi, số lượt, OKB kèm và phí. Panel tra cứu đối chiếu ví gửi và mã băm với sự kiện QuantumVerified." : "Sent records total, count, top-up and fee. The checker matches sender and digest against QuantumVerified."],
        ],
    },
    {
        title: vi ? "Quản trị hợp đồng" : "Contract administration",
        rows: [
            ["setPaused · setFees · setExempt", vi ? "Chủ hợp đồng có thể tạm dừng các thao tác gửi, đăng ký và đổi khóa. Chủ hợp đồng cũng có thể điều chỉnh phí hoặc miễn phí theo ví." : "The owner can pause sending and key changes, adjust rates and exempt wallets."],
            ["setTreasury · withdrawFees", vi ? "Đặt ví kho bạc và chuyển phí dịch vụ đã thu về ví này." : "Set the treasury and withdraw collected service fees to it."],
            ["rescueERC20 · rescueERC721 · rescueERC1155 · rescueExcessOKB", vi ? "Chuyển tài sản nằm trong hợp đồng về kho bạc. Chỉ phần OKB ngoài phí đã thu được thu hồi theo cách này." : "Move assets held by the contract to the treasury. Only OKB in excess of collected fees can be rescued."],
            ["transferOwnership · acceptOwnership", vi ? "Chủ hiện tại đề cử địa chỉ mới. Ví được đề cử phải chấp nhận mới hoàn tất chuyển quyền." : "The current owner nominates a successor, who must accept to complete the transfer."],
        ],
    },
    {
        title: vi ? "Công nghệ sử dụng" : "Technology stack",
        rows: [
            ["X Layer · Chain ID 196", vi ? "Thực thi hợp đồng EVM, trả gas bằng OKB. OKX Explorer hiển thị giao dịch và sự kiện." : "Executes EVM contracts with OKB for gas. OKX Explorer displays transactions and logs."],
            ["Solidity 0.8.30 · OpenZeppelin", vi ? "SafeERC20 xử lý chuyển token. ReentrancyGuard chặn gọi lồng lại. Pausable và Ownable2Step kiểm soát vận hành." : "SafeERC20 handles tokens, ReentrancyGuard prevents re-entry, and Pausable and Ownable2Step manage operations."],
            ["Keccak-256 · ML-DSA-65", vi ? "Hợp đồng băm dữ liệu lô và gọi bộ xác minh chữ ký tích hợp trên X Layer cho Quantum." : "The contract hashes batch data and uses the X Layer signature precompile for Quantum."],
            ["Next.js · React · TypeScript", vi ? "Giao diện chọn tài sản, kiểm tra dữ liệu nhập và hiển thị biên nhận." : "Asset selection, input validation and receipt rendering."],
            ["Wagmi · Viem · TanStack Query", vi ? "Kết nối ví, đọc trạng thái hợp đồng, mô phỏng giao dịch trước khi gửi và cập nhật kết quả." : "Wallet connection, contract reads, transaction simulation and result updates."],
        ],
    },
    ];
    return (
        <details className="airdrop-technical">
            <summary>{vi ? "Thông tin kỹ thuật" : "Technical details"}</summary>
            <div className="technical-guide">
                <header>
                    <strong>BanmaoMultiSender</strong>
                    {configured && <a href={explorer + "/address/" + distributor} target="_blank" rel="noreferrer">
                        {vi ? "Xem hợp đồng" : "View contract"} ↗
                    </a>}
                </header>
                {groups.map(({ title, rows }) => (
                    <section key={title}>
                        <h4>{title}</h4>
                        <dl>{rows.map(([name, description]) => (
                            <div key={name}>
                                <dt>{name}</dt>
                                <dd>{description}</dd>
                            </div>
                        ))}</dl>
                    </section>
                ))}
            </div>
        </details>
    );
}

export default function AirdropPage() {
    const [lang, setLang] = useState<Language>("en");
    const [showTour, setShowTour] = useState(false);
    const [showTourPrompt, setShowTourPrompt] = useState(false);
    const [compactTour, setCompactTour] = useState(false);
    const [theme, setTheme] = useState<"dark" | "light">("dark");
    const [footerStats, setFooterStats] = useState<any>(null);
    const [footerCopied, setFooterCopied] = useState<string | null>(null);

    // #6 Fetch footer stats
    useEffect(() => {
        fetch("/api/airdrop-records?type=stats").then(r => r.json()).then(d => { if (d.success) setFooterStats(d.data); }).catch(() => {});
    }, []);

    const copyAddr = (addr: string) => {
        navigator.clipboard.writeText(addr);
        setFooterCopied(addr);
        setTimeout(() => setFooterCopied(null), 2000);
    };

    useEffect(() => {
        // Auto-detect browser language on first visit
        const saved = localStorage.getItem("banmao_language") as Language;
        if (saved && LANGUAGES.some(l => l.code === saved)) {
            setLang(saved);
        } else {
            // Map browser language to closest supported
            const browserLang = (navigator.language || "en").toLowerCase();
            const langMap: Record<string, Language> = {
                "vi": "vi", "zh": "zh", "ko": "ko", "ru": "ru", "id": "id",
                "ms": "id", // Malay · Indonesian
            };
            const prefix = browserLang.split("-")[0];
            const detected = langMap[prefix] || "en";
            setLang(detected);
            localStorage.setItem("banmao_language", detected);
        }
        // Theme: default dark, only override if user explicitly saved
        const savedTheme = localStorage.getItem("banmao_theme") as "dark" | "light";
        if (savedTheme) setTheme(savedTheme);

        const syncLanguage = (event: Event) => {
            const nextLanguage = (event as CustomEvent<Language>).detail;
            if (LANGUAGES.some(language => language.code === nextLanguage)) {
                setLang(nextLanguage);
            }
        };
        window.addEventListener("banmao:language-change", syncLanguage);
        return () => window.removeEventListener("banmao:language-change", syncLanguage);
    }, []);

    // Open only after the first target has been committed and is measurable.
    useEffect(() => {
        const dismissed = localStorage.getItem(AIRDROP_TOUR_STORAGE_KEY);
        if (dismissed) return;

        const isCompact = window.matchMedia("(max-width: 768px)").matches;
        setCompactTour(isCompact);
        if (isCompact) {
            setShowTourPrompt(true);
            return;
        }

        let cancelled = false;
        let attempts = 0;
        let timer: ReturnType<typeof setTimeout>;

        const waitForFirstTarget = () => {
            if (cancelled) return;
            const target = document.querySelector(".airdrop-panel-header-v2");
            const rect = target?.getBoundingClientRect();
            if (target && rect && rect.width > 0 && rect.height > 0) {
                setShowTour(true);
                return;
            }
            if (attempts++ < 20) timer = setTimeout(waitForFirstTarget, 100);
        };

        timer = setTimeout(waitForFirstTarget, 300);
        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, []);

    // Apply theme
    useEffect(() => {
        document.documentElement.setAttribute("data-theme", theme);
    }, [theme]);

    const t = useCallback((key: string) =>
        (translations[lang] as any)?.[key] || (translations.en as any)?.[key] || key
    , [lang]);

    const toggleTheme = () => {
        const next = theme === "dark" ? "light" : "dark";
        setTheme(next);
        localStorage.setItem("banmao_theme", next);
    };

    // Sound effects (#8) - Web Audio API synthesized sounds
    const audioCtxRef = React.useRef<AudioContext | null>(null);
    const getAudioCtx = () => {
        if (!audioCtxRef.current) audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        return audioCtxRef.current;
    };
    const playTone = (freq: number, duration: number, vol = 0.1, type: OscillatorType = "sine") => {
        try {
            const ctx = getAudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = type;
            osc.frequency.value = freq;
            gain.gain.value = vol;
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + duration);
        } catch {}
    };
    const playClick = () => playTone(800, 0.08, 0.06);
    const playHover = () => playTone(600, 0.04, 0.03);
    const playSuccess = () => { playTone(523, 0.15, 0.08); setTimeout(() => playTone(659, 0.15, 0.08), 100); setTimeout(() => playTone(784, 0.25, 0.1), 200); };
    const playError = () => { playTone(400, 0.15, 0.08, "sawtooth"); setTimeout(() => playTone(300, 0.2, 0.08, "sawtooth"), 120); };

    return (
        <div className={`defi-airdrop-page ${theme}`}>
            {/* Page tools — global navigation, language and wallet live in the DeFi shell. */}
            <header className="defi-airdrop-header">
                <div className="defi-airdrop-nav">
                    <div className="defi-airdrop-brand">
                        <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M12 2C7.03 2 3 6.03 3 11h18c0-4.97-4.03-9-9-9z" />
                            <path d="M3 11l9 11 9-11" />
                            <line x1="12" y1="22" x2="12" y2="15" />
                            <path d="M8 11c0-3 1-6 4-9" />
                            <path d="M16 11c0-3-1-6-4-9" />
                        </svg>
                        <span>{t("headerBrand") || "Token Airdrop"}</span>
                    </div>
                </div>
                <div className="defi-airdrop-actions">
                    <button type="button" className="defi-airdrop-help-btn" onClick={() => {window.dispatchEvent(new Event("airdrop:tour"));setShowTour(true);}} title={t("guideHelpBtn")} aria-label={t("guideHelpBtn") || "Help & Guide"}>
                        ?
                    </button>
                    <button type="button" className="defi-airdrop-theme-btn" onClick={toggleTheme} title={theme === "dark" ? "Light mode" : "Dark mode"} aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
                        {theme === "dark" ? "☀️" : "🌙"}
                    </button>
                </div>
            </header>

            {/* Main Content */}
            <main className="defi-airdrop-main">
                {showTourPrompt && (
                    <aside className="airdrop-tour-prompt" aria-label={lang === "vi" ? "Hướng dẫn nhanh" : "Quick guide"}>
                        <div>
                            <strong>{lang === "vi" ? "Mới dùng Airdrop?" : "New to Airdrop?"}</strong>
                            <span>{lang === "vi" ? "Xem hướng dẫn nhanh trong 3 bước." : "Take a compact 3-step tour."}</span>
                        </div>
                        <div className="airdrop-tour-prompt-actions">
                            <button type="button" onClick={() => {
                                localStorage.setItem(AIRDROP_TOUR_STORAGE_KEY, "1");
                                setShowTourPrompt(false);
                            }}>{lang === "vi" ? "Bỏ qua" : "Not now"}</button>
                            <button type="button" className="primary" onClick={() => {
                                window.dispatchEvent(new Event("airdrop:tour"));
                                setCompactTour(true);
                                setShowTourPrompt(false);
                                setShowTour(true);
                            }}>{lang === "vi" ? "Bắt đầu" : "Start"}</button>
                        </div>
                    </aside>
                )}
                <AirdropPanel
                    t={t}
                    lang={lang}
                    playClick={playClick}
                    playHover={playHover}
                    playSuccess={playSuccess}
                    playError={playError}
                />
            </main>

            {/* Footer - Contract & Tech Info */}
            <footer className="airdrop-footer">
                <div className="airdrop-footer-inner">
                    {/* #6 Live Stats */}
                    {footerStats && (
                        <div className="airdrop-footer-section airdrop-footer-stats">
                            <div className="footer-stat-card">
                                <span className="footer-stat-value">{Number(footerStats.total_airdrops || 0).toLocaleString()}</span>
                                <span className="footer-stat-label">{lang === "vi" ? "Lượt Airdrop" : "Total Airdrops"}</span>
                            </div>
                            <div className="footer-stat-card">
                                <span className="footer-stat-value">{Number(footerStats.total_recipients || 0).toLocaleString()}</span>
                                <span className="footer-stat-label">{lang === "vi" ? "Lượt nhận" : "Transfers"}</span>
                            </div>
                            <div className="footer-stat-card">
                                <span className="footer-stat-value">{Number(footerStats.unique_senders || 0).toLocaleString()}</span>
                                <span className="footer-stat-label">{lang === "vi" ? "Người Gửi" : "Unique Senders"}</span>
                            </div>
                        </div>
                    )}

                    {/* Contract Info */}
                    <div className="airdrop-footer-section">
                        <h4 className="airdrop-footer-heading">{lang === "vi" ? "Hợp Đồng Thông Minh" : lang === "zh" ? "智能合约" : lang === "ko" ? "스마트 컨트랙트" : lang === "ru" ? "Смарт-контракты" : lang === "id" ? "Smart Contract" : "Smart Contracts"}</h4>
                        <div className="airdrop-footer-contract">
                            <div className="airdrop-footer-contract-item">
                                <span className="airdrop-footer-label">{lang === "vi" ? "Token Mặc Định" : lang === "zh" ? "默认代币" : lang === "ko" ? "기본 토큰" : lang === "ru" ? "Токен по умолчанию" : lang === "id" ? "Token Default" : "Default Token"} — $BANMAO (ERC-20)</span>
                                <div className="airdrop-footer-addr-row">
                                    <a href="https://web3.okx.com/explorer/x-layer/evm/token/0x16d91d1615fc55b76d5f92365bd60c069b46ef78" target="_blank" rel="noopener noreferrer" className="airdrop-footer-address">
                                        0x16d91d1615fc55b76d5f92365bd60c069b46ef78
                                        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                                    </a>
                                    <button className="footer-copy-btn" onClick={() => copyAddr("0x16d91d1615fc55b76d5f92365bd60c069b46ef78")}>{footerCopied === "0x16d91d1615fc55b76d5f92365bd60c069b46ef78" ? "✓" : "📋"}</button>
                                </div>
                            </div>
                            {configured && <div className="airdrop-footer-contract-item">
                                <span className="airdrop-footer-label">Banmao MultiSender</span>
                                <div className="airdrop-footer-addr-row">
                                    <a href={explorer + "/address/" + distributor} target="_blank" rel="noopener noreferrer" className="airdrop-footer-address">{distributor}</a>
                                    <button className="footer-copy-btn" aria-label="Copy MultiSender" onClick={() => copyAddr(distributor)}>{footerCopied === distributor ? "✓" : "📋"}</button>
                                </div>
                            </div>}
                        </div>
                    </div>

                    <TechnicalDetails lang={lang} />
                    {/* Links */}
                    <div className="airdrop-footer-bottom">
                        <span className="airdrop-footer-copy">© 2025-2026 Banmao.Fun — {lang === "vi" ? "Nền tảng Airdrop phi tập trung" : "Decentralized Airdrop Platform"}</span>
                        <div className="airdrop-footer-links">
                            <a href="https://web3.okx.com/explorer/x-layer" target="_blank" rel="noopener noreferrer">XLayer Explorer</a>
                            <span className="airdrop-footer-dot">·</span>
                            <Link href="/">Banmao.Fun</Link>
                        </div>
                    </div>
                </div>
            </footer>

            {/* Spotlight Tour Modal */}
            {showTour && (
                <AirdropTourModal
                    t={t}
                    theme={theme}
                    compact={compactTour}
                    onClose={() => {
                        localStorage.setItem(AIRDROP_TOUR_STORAGE_KEY, "1");
                        setShowTour(false);
                    }}
                    onDismissForever={() => {
                        localStorage.setItem(AIRDROP_TOUR_STORAGE_KEY, "1");
                    }}
                />
            )}
        </div>
    );
}
