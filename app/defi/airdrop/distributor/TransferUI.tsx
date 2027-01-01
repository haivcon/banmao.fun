"use client";
import {translator} from "./locale";
import { useAccount, useReadContract, useSwitchChain } from "wagmi";
import { useWalletModal } from "../../../components/wallet/WalletConnection";
import { formatEther, formatUnits, zeroAddress } from "viem";
import { Check, ListChecks, Send, Users, BadgeCheck } from "lucide-react";
import { chainId, parseRows, prepare, totalOf, nativeValue, type Entry, type Kind } from "./multi";
import { abi } from "./multiAbi";
import { configured, distributor, useDistributor } from "./network";
import styles from "./distributor.module.css";

export function Steps({ step, labels }: { step: number; labels: string[] }) {
    return (
        <ol className={styles.steps}>
            {labels.map((title, i) => {
                const Icon = i < step ? Check : [Users, ListChecks, Send, BadgeCheck][i];
                return (
                    <li key={i} aria-current={step === i ? "step" : undefined} data-complete={i < step}>
                        <span>
                            <Icon size={16} aria-hidden />
                        </span>
                        {title}
                    </li>
                );
            })}
        </ol>
    );
}

export function WalletAction({ lang }: { lang: string }) {
    const { isConnected, chainId: active } = useAccount();
    const { openConnectModal } = useWalletModal();
    const { switchChain, isPending, error } = useSwitchChain();

    if (!configured || (isConnected && active === chainId)) return null;
    return (
        <div className={styles.wallet}>
            <button
                className={styles.primary}
                type="button"
                disabled={isPending}
                onClick={() => {
                    if (!isConnected) openConnectModal(chainId);
                    else switchChain({ chainId });
                }}
            >
                {!isConnected
                    ? translator(lang)("Kết nối ví","Connect wallet")
                    : isPending
                      ? translator(lang)("Đang chuyển mạng…","Switching…")
                      : translator(lang)("Chuyển sang X Layer","Switch to X Layer")}
            </button>
            {error && (
                <p role="alert">
                    {translator(lang)("Chưa chuyển mạng. Chọn X Layer trong ví rồi thử lại.","Select X Layer in your wallet and retry.")}
                </p>
            )}
        </div>
    );
}

type Draft = {
    kind: Kind;
    token: string;
    decimals: number;
    symbol: string;
    quantum: boolean;
    entries: Entry[];
    raw: string;
    topUp: string;
    lang: string;
};
export function Estimate({ kind, token, decimals, symbol, quantum, entries, raw, topUp, lang }: Draft) {
    const { address, ready } = useDistributor();
    const t=translator(lang);
    const quote = useReadContract({
        address: distributor,
        abi,
        chainId,
        functionName: "quote",
        args: [address ?? zeroAddress, quantum, 1n],
        query: { enabled: ready && !!address, refetchInterval: 30000 },
    });
    if ((kind === 0 && !entries.length) || (kind !== 0 && !raw.trim())) return null;
    try {
        const rows = kind === 0 ? entries : parseRows(kind, raw);
        const batches = prepare(kind, token, decimals, rows, topUp, 200, address ?? zeroAddress, distributor);
        const total = batches.reduce((a, b) => a + totalOf(b), 0n);
        const native = batches.reduce((a, b) => a + nativeValue(b, 0n), 0n);
        const unit = ready && address && !quote.error ? quote.data : undefined;
        const fee = unit === undefined ? undefined : unit * BigInt(rows.length);
        const feeText = fee === undefined ? "—" : formatEther(fee) + " OKB";
        return (
            <div className={styles.estimate}>
                <div className={styles.row}>
                    <strong>{t("Tạm tính", "Estimate")}</strong>
                    <span>{quantum ? "Quantum" : "Standard"} · X Layer</span>
                </div>
                <dl>
                    <div>
                        <dt>{t("Số ví nhận","Recipient wallets")}</dt>
                        <dd>{new Set(rows.map(row=>row.address.toLowerCase())).size}</dd>
                    </div>
                    <div>
                        <dt>{t("Số lượt chuyển", "Transfers")}</dt>
                        <dd>
                            {rows.length} · {batches.length} {t("lô", batches.length === 1 ? "batch" : "batches")}
                        </dd>
                    </div>
                    {batches.length === 1 && batches[0].amounts.length === 1 && rows.length > 1 && (
                        <div>
                            <dt>{t("Mỗi lượt", "Per transfer")}</dt>
                            <dd>
                                {formatUnits(batches[0].amounts[0], decimals)} {symbol}
                            </dd>
                        </div>
                    )}
                    <div>
                        <dt>{t("Tổng gửi", "Amount")}</dt>
                        <dd>
                            {formatUnits(total, decimals)} {symbol}
                        </dd>
                    </div>
                    {kind !== 1 && (
                        <div>
                            <dt>{t("OKB gửi kèm", "OKB top-up")}</dt>
                            <dd>{formatEther(native)} OKB</dd>
                        </div>
                    )}
                    <div>
                        <dt>{t("Phí dịch vụ", "Service fee")}</dt>
                        <dd>{feeText}</dd>
                    </div>
                    <div>
                        <dt>{t("Gas dự kiến","Estimated gas")}</dt>
                        <dd>{t("Sau khi mô phỏng","After simulation")}</dd>
                    </div>
                    <div>
                        <dt>{t("Tổng OKB chưa gồm gas", "Total OKB excluding gas")}</dt>
                        <dd>{fee === undefined ? "—" : formatEther(native + fee) + " OKB"}</dd>
                    </div>
                </dl>
                <small>
                    {!address
                        ? t("Kết nối ví để xem phí áp dụng.", "Connect your wallet to see fees.")
                        : fee === undefined
                          ? t("Chưa có báo giá phí.", "Fee quote unavailable.")
                          : t(
                                "Ước tính gas sau khi đủ quyền chuyển. Tối đa 200 lượt mỗi lô.",
                                "Gas estimate follows approval. Up to 200 transfers per batch.",
                            )}
                </small>
            </div>
        );
    } catch {
        return (
            <p className={styles.hint}>
                {t(
                    "Kiểm tra địa chỉ, số lượng và định dạng để xem tổng. Xem trước để tìm dòng lỗi.",
                    "Check addresses, amounts and format for totals. Preview to find invalid rows.",
                )}
            </p>
        );
    }
}

export function readableError(text: string, lang: string) {

    if (/rejected|denied|4001/i.test(text))
        return translator(lang)("Bạn đã hủy yêu cầu trong ví.","Wallet request cancelled.");
    if (/insufficient funds/i.test(text))
        return translator(lang)("Ví không đủ OKB cho số tiền gửi và gas.","Insufficient OKB for this payment and gas.");
    if (/wrongfee/i.test(text))
        return translator(lang)("Mức phí đã thay đổi. Hãy kiểm tra lại.","The fee changed. Check again.");
    if (/InvalidProof/i.test(text))
        return translator(lang)("Chữ ký không còn hợp lệ. Kiểm tra khóa và thử lại.","Check your Quantum key and sign again.");
    if (/request failed|rpc|timeout|network|fetch failed|timed out/i.test(text))
        return translator(lang)("Không đọc được phản hồi từ X Layer. Nếu đã ký, kiểm tra giao dịch trước khi thử lại.","No response from X Layer. If you already signed, check the transaction before retrying.");
    return text;
}
