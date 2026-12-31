"use client";
import { useState } from "react";
import { formatEther, type PublicClient, parseAbi } from "viem";
import { distributor, explorer } from "./network";
import { translator } from "./locale";
import { usd } from "./Extras";
import styles from "./distributor.module.css";
const events = parseAbi([
    "event FeesSet(bool enabled, uint128 standard, uint128 quantum)",
    "event ExemptionSet(address indexed sender, bool exempt)",
    "event TreasurySet(address indexed treasury)",
    "event FeesWithdrawn(address indexed treasury, uint256 amount)",
]);
type Row = { block: bigint; hash: string; index: number; wallet?: string; exempt?: boolean; description: string };
export function Audit({
    lang,
    client,
    head,
}: {
    lang: string;
    client?: Pick<PublicClient, "getLogs">;
    head: bigint;
}) {
    const t = translator(lang);
    const [rows, set] = useState<Row[]>([]);
    const [range, setRange] = useState<{ from: bigint; to: bigint }>();
    const [busy, wait] = useState(false);
    const [error, fail] = useState(false);
    const read = async (older: boolean) => {
        if (!client || busy) return;
        wait(true);
        fail(false);
        const to = older && range ? range.from - 1n : head;
        try {
            let from = to > 1999n ? to - 1999n : 0n;
            const fetchLogs = () =>
                client.getLogs({ address: distributor, events, strict: true, fromBlock: from, toBlock: to });
            const logs = await fetchLogs().catch(() => {
                from = to > 99n ? to - 99n : 0n;
                return fetchLogs();
            });
            const result: Row[] = logs
                .map((log) => {
                    const base = { block: log.blockNumber, hash: log.transactionHash, index: log.logIndex };
                    switch (log.eventName) {
                        case "FeesSet":
                            return {
                                ...base,
                                description:
                                    (log.args.enabled ? t("Bật phí", "Fees on") : t("Tắt phí", "Fees off")) +
                                    " · Standard " +
                                    formatEther(log.args.standard) +
                                    " OKB · Quantum " +
                                    formatEther(log.args.quantum) +
                                    " OKB",
                            };
                        case "TreasurySet":
                            return {
                                ...base,
                                wallet: log.args.treasury,
                                description: t("Đổi ví quỹ", "Treasury changed"),
                            };
                        case "FeesWithdrawn":
                            return {
                                ...base,
                                wallet: log.args.treasury,
                                description:
                                    t("Rút phí", "Withdrawal") + " · " + formatEther(log.args.amount) + " OKB",
                            };
                        case "ExemptionSet":
                            return {
                                ...base,
                                wallet: log.args.sender,
                                exempt: log.args.exempt,
                                description: log.args.exempt
                                    ? t("Miễn phí", "Exempt")
                                    : t("Hủy miễn phí", "Exemption removed"),
                            };
                    }
                })
                .sort((a, b) => Number(b.block - a.block) || b.index - a.index);
            set((prev) => (older ? [...prev, ...result] : result));
            setRange({ from, to: older && range ? range.to : to });
        } catch {
            fail(true);
        } finally {
            wait(false);
        }
    };
    const latest = new Map<string, boolean>();
    for (const r of rows)
        if (r.wallet && r.exempt !== undefined && !latest.has(r.wallet)) latest.set(r.wallet, r.exempt);
    return (
        <details className={styles.audit}>
            <summary>{t("Nhật ký quản trị", "Admin history")}</summary>
            <div className={styles.row}>
                <button disabled={busy || !client} onClick={() => read(false)}>
                    {busy ? "…" : t("Đọc sự kiện mới nhất", "Load latest events")}
                </button>
                {range && range.from > 0n && (
                    <button disabled={busy} onClick={() => read(true)}>
                        {t("Đọc block cũ hơn", "Load older blocks")}
                    </button>
                )}
            </div>
            {error && <p role="alert">{t("Không đọc được sự kiện. Thử lại.", "Could not read events. Retry.")}</p>}
            {range && (
                <>
                    <p>
                        #{String(range.from)} – #{String(range.to)} · {rows.length} {t("sự kiện", "events")}
                    </p>
                    <details>
                        <summary>
                            {t("Ví miễn phí ghi nhận trong khoảng này", "Exempt wallets observed in this range")}
                        </summary>
                        {Array.from(latest)
                            .filter(([, v]) => v)
                            .map(([addr]) => (
                                <p key={addr}>
                                    <a href={explorer + "/address/" + addr} target="_blank" rel="noreferrer">
                                        {addr}
                                    </a>
                                </p>
                            ))}
                        <p>
                            {t(
                                "Dựa trên sự kiện cuối của từng ví trong khoảng đã tải. Tra cứu trực tiếp để kiểm tra hiện tại.",
                                "Based on each wallet’s last loaded event. Check the wallet directly for current status.",
                            )}
                        </p>
                    </details>
                    <ol>
                        {rows.map((row) => (
                            <li key={row.hash + row.index}>
                                <a href={explorer + "/tx/" + row.hash} target="_blank" rel="noreferrer">
                                    #{String(row.block)}
                                </a>{" "}
                                · {row.description} {row.wallet && <code>{row.wallet}</code>}
                            </li>
                        ))}
                    </ol>
                </>
            )}
        </details>
    );
}
export function Forecast({
    lang,
    price,
    old,
    after,
}: {
    lang: string;
    price: number;
    old: [bigint, bigint];
    after: [bigint, bigint];
}) {
    const [count, set] = useState("1000");
    const t = translator(lang);
    return (
        <div className={styles.forecast}>
            <label>
                {t("Số lượt tính phí dự kiến", "Projected paid transfers")}
                <input
                    type="text"
                    inputMode="numeric"
                    value={count}
                    onChange={(e) => {
                        if (/^\d{0,10}$/.test(e.target.value)) set(e.target.value);
                    }}
                />
            </label>
            <small>
                {t("Doanh thu nếu tất cả lượt gửi dùng cùng một chế độ", "Revenue if all transfers use one mode")}
            </small>
            <table className={styles.rateTable}>
                <thead>
                    <tr>
                        <th></th>
                        <th>{t("Hiện tại", "Current")}</th>
                        <th>{t("Sau khi lưu", "After saving")}</th>
                    </tr>
                </thead>
                <tbody>
                    {["Standard", "Quantum"].map((mode, i) => (
                        <tr key={mode}>
                            <td>{mode}</td>
                            {[old, after].map((rates, j) => {
                                const v = rates[i] * BigInt(count || 0);
                                return (
                                    <td key={j}>
                                        {formatEther(v)} OKB<small>{usd(v, price)}</small>
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
