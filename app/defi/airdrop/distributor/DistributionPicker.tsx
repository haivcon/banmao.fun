"use client";

import { translator } from "./locale";
import { formatEther, zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import { configured, distributor, explorer, useDistributor } from "./network";
import { chainId } from "./multi";
import { abi } from "./multiAbi";
import { Zap, ShieldCheck } from "lucide-react";
import styles from "./distributor.module.css";

const modes = ["standard", "quantum"] as const;
type Mode = (typeof modes)[number];

export function DistributionPicker({
    mode,
    lang,
    chosen,
    kind,
    locked,
    t,
    onSelect,
}: {
    mode: Mode;
    lang: string;
    chosen: boolean;
    kind: number;
    locked: boolean;
    t: (key: string) => string;
    onSelect: (mode: Mode) => void;
}) {
    const tr = translator(lang);
    const { ready, address, error } = useDistributor();
    const quote = useReadContract({
        chainId,
        address: distributor,
        abi,
        functionName: "quote",
        args: [address ?? zeroAddress, mode === "quantum", 1n],
        query: { enabled: chosen && ready && !!address, refetchInterval: 30_000 },
    });
    return (
        <section data-distributor-picker className={styles.picker} aria-label={t("protocolLabel")}>
            <div className={styles.row}>
                <strong>{t("protocolLabel")}</strong>
                {configured ? (
                    <a
                        href={explorer + "/address/" + distributor}
                        target="_blank"
                        rel="noreferrer"
                        title={distributor}
                    >
                        MultiSender <code>{distributor}</code>
                    </a>
                ) : (
                    t("distributorDemo")
                )}
            </div>
            <div className={styles.methodCards}>
                {modes.map((choice, i) => (
                    <button
                        type="button"
                        key={choice}
                        disabled={locked}
                        aria-pressed={chosen && choice === mode}
                        onClick={() => onSelect(choice)}
                    >
                        <strong>
                            {i === 0 ? <Zap size={18} /> : <ShieldCheck size={18} />}{" "}
                            {i === 0 ? "Standard" : "Quantum"} <span>{chosen && mode === choice ? "✓" : "○"}</span>
                        </strong>
                        <b>
                            {i === 0
                                ? tr("Gửi thông thường", "Regular transfers")
                                : tr("Thêm chữ ký cho danh sách", "Additional list signature")}
                        </b>
                        <span>
                            {i === 0
                                ? tr(
                                      "Ví xác nhận một giao dịch gửi cho mỗi lô. Phù hợp cho airdrop thông thường, không cần tạo hoặc mở khóa Quantum.",
                                      "Confirm one send transaction per batch in your wallet. Use this when a separate list signature is unnecessary.",
                                  )
                                : tr(
                                      "Thiết bị ký danh sách nhận và số lượng của từng lô bằng ML-DSA-65. Bạn vẫn xác nhận giao dịch trong ví. Hợp đồng kiểm tra chữ ký và thời hạn trước khi chuyển.",
                                      "Your device signs each batch using ML-DSA-65. You still confirm the transaction in your wallet. The contract validates the signature and expiry.",
                                  )}
                        </span>
                    </button>
                ))}
            </div>
            {chosen && (
                <div className={styles.methodNote}>
                    <p>
                        {kind === 1
                            ? tr(
                                  "OKB được gửi trực tiếp, không cần cấp quyền token.",
                                  "Native OKB needs no token approval.",
                              )
                            : kind === 0
                              ? tr(
                                    "Nếu hạn mức chưa đủ, ví sẽ yêu cầu duyệt token trước khi gửi. Có thể cần đặt hạn mức cũ về 0.",
                                    "If your allowance is too low, approve the token before sending. You may need to reset the existing allowance to zero first.",
                                )
                              : tr(
                                    "Cả hai cách đều có thể yêu cầu cấp quyền cho toàn bộ bộ sưu tập NFT. Bạn có thể thu hồi sau khi gửi.",
                                    "Both modes may require approval for the entire NFT collection. You can revoke it after sending.",
                                )}
                    </p>
                    {mode === "quantum" && (
                        <p>
                            {tr(
                                "Nếu ví đã đăng ký khóa Quantum, hãy mở khóa tương ứng ở bước xem trước. Nếu chưa đăng ký, bạn có thể dùng khóa tạm. Dữ liệu chữ ký có thể làm tăng gas.",
                                "If your wallet has a registered Quantum key, unlock it during review. Otherwise you can use a temporary key. The extra signature data may increase gas.",
                            )}
                        </p>
                    )}
                    <p>
                        {tr(
                            "Tối đa 200 lượt mỗi lô. Phí dịch vụ và gas được tính riêng bằng OKB.",
                            "Up to 200 transfers per batch. Service fees and gas are charged separately in OKB.",
                        )}
                    </p>
                </div>
            )}
            {chosen && configured && (
                <span role="status" className={styles.rates}>
                    {error || quote.isError ? (
                        t("networkCheckFailed")
                    ) : !ready ? (
                        t("checkingDistributor")
                    ) : quote.data !== undefined ? (
                        <>
                            {t("unitFeeDistributor")} <b>{formatEther(quote.data)} OKB</b>
                        </>
                    ) : (
                        t("walletFeeDistributor")
                    )}
                </span>
            )}
        </section>
    );
}
