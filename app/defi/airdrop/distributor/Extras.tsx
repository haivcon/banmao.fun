"use client";
import { useState, useEffect } from "react";
import { Check, Copy, Download, Search, CircleAlert, CircleDashed } from "lucide-react";
import { formatEther, parseEther, type Hex } from "viem";
import { explorer } from "./network";
import { translator } from "./locale";
import type { Entry } from "./multi";
import styles from "./distributor.module.css";

export function useOKBPrice() {
    const [price, set] = useState(0);
    useEffect(() => {
        const abort = new AbortController();
        const read = () =>
            fetch("/api/okx/price?chainIndex=196&tokenAddress=0xe538905cf8410324e03a5a23c1c177a474d59b2b", {
                signal: abort.signal,
            })
                .then((r) => r.json())
                .then((d) => {
                    if (!abort.signal.aborted)
                        set(d.success && !d.stale && Number.isFinite(+d.price) && +d.price > 0 ? +d.price : 0);
                })
                .catch(() => {
                    if (!abort.signal.aborted) set(0);
                });
        void read();
        const id = setInterval(read, 60000);
        return () => {
            clearInterval(id);
            abort.abort();
        };
    }, []);
    return price;
}
export function usd(okb: bigint, price: number) {
    const value = Number(formatEther(okb)) * price;
    return price && value > 0 && Number.isFinite(value)
        ? "≈ $" + value.toLocaleString("en-US", { maximumSignificantDigits: 4 }) + " USD · WOKB"
        : "";
}
export function Money({ value }: { value: bigint }) {
    const raw = formatEther(value);
    if ((raw.split(".")[1]?.length ?? 0) <= 8) return <>{raw} OKB</>;
    const rounded = (value + 5000000000n) / 10000000000n;
    return (
        <span title={raw + " OKB"}>
            {rounded === 0n ? "< 0.00000001" : "≈ " + formatEther(rounded * 10000000000n)} OKB
        </span>
    );
}
export function TopUp({
    value,
    change,
    count,
    lang,
    balance,
    price,
}: {
    value: string;
    change: (s: string) => void;
    count: number;
    lang: string;
    balance?: bigint;
    price: number;
}) {
    const t = translator(lang);
    let total: bigint | undefined;
    if (/^\d*\.?\d{0,18}$/.test(value) && /\d/.test(value)) total = parseEther(value) * BigInt(count);
    return (
        <div className={styles.topUps}>
            {[["", t("Tắt", "Off")], ...["0.00001", "0.00005", "0.0001", "0.001"].map((v) => [v, v])].map(
                ([v, label]) => (
                    <button type="button" key={label} aria-pressed={value === v} onClick={() => change(v)}>
                        {label}
                    </button>
                ),
            )}
            {value && (
                <p role={total === undefined || (balance !== undefined && total > balance) ? "alert" : "status"}>
                    {total === undefined ? (
                        t("Nhập số OKB hợp lệ, tối đa 18 chữ số thập phân.", "Enter OKB with up to 18 decimals.")
                    ) : count > 0 ? (
                        <>
                            {count} × {value} = <b>{formatEther(total)} OKB</b> {usd(total, price)}{" "}
                            {balance !== undefined && total > balance && t("Không đủ OKB", "Insufficient OKB")}
                        </>
                    ) : (
                        t("Mỗi lượt chuyển", "Per transfer")
                    )}
                </p>
            )}
        </div>
    );
}
function save(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function Recipients({
    rows,
    lang,
    symbol,
    failed,
}: {
    rows: Entry[];
    lang: string;
    symbol: string;
    failed: number[];
}) {
    const t = translator(lang);
    const [query, setQuery] = useState("");
    const [page, setPage] = useState(0);
    const [copied, setCopied] = useState("");
    const matches = rows
        .map((r, i) => ({ ...r, i }))
        .filter((r) => r.address.toLowerCase().includes(query.trim().toLowerCase()));
    const pages = Math.max(1, Math.ceil(matches.length / 20));
    const n = Math.min(page, pages - 1);
    async function copy(value: string) {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(value);
            setTimeout(() => setCopied(""), 1500);
        } catch {
            setCopied("error");
        }
    }
    const all = rows.map((r) => r.address).join("\n");
    return (
        <div className={styles.directory}>
            <div className={styles.row}>
                <label>
                    <Search size={15} />
                    <input
                        type="search"
                        placeholder={t("Tìm địa chỉ", "Find address")}
                        aria-label={t("Tìm địa chỉ", "Find address")}
                        value={query}
                        onChange={(e) => {
                            setPage(0);
                            setQuery(e.target.value);
                        }}
                    />
                </label>
                <button type="button" onClick={() => copy(all)}>
                    {copied === all ? "✓ " : null}
                    {t("Sao chép cả lô", "Copy batch")}
                </button>
                <button
                    type="button"
                    onClick={() =>
                        save(
                            new Blob(
                                [
                                    [
                                        "address,tokenId,amount",
                                        ...rows.map((r) => [r.address, r.id ?? "", r.amount].join(",")),
                                    ].join("\r\n"),
                                ],
                                { type: "text/csv" },
                            ),
                            "banmao-recipients.csv",
                        )
                    }
                >
                    CSV
                </button>
            </div>
            {copied === "error" && (
                <p role="alert">
                    {t("Hãy chọn địa chỉ để sao chép thủ công.", "Select the address to copy manually.")}
                </p>
            )}
            <ol className={styles.recipients}>
                {matches.slice(n * 20, n * 20 + 20).map(({ address, id, amount, i }) => (
                    <li key={i} data-failed={failed.includes(i)}>
                        <span className={styles.ordinal}>{i + 1}</span>
                        <a
                            className={styles.recipientLink}
                            href={explorer + "/address/" + address}
                            target="_blank"
                            rel="noreferrer"
                        >
                            <code>{address}</code>
                        </a>
                        <b>{id === undefined ? amount + " " + symbol : "#" + id + " × " + amount}</b>
                        <button
                            type="button"
                            aria-label={t("Sao chép", "Copy") + " " + address}
                            onClick={() => copy(address)}
                        >
                            {copied === address ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                        {failed.includes(i) && (
                            <small role="alert">{t("Lỗi mô phỏng", "Simulation failed")}</small>
                        )}
                    </li>
                ))}
            </ol>
            {!matches.length && <p>{t("Không có ví phù hợp", "No matching wallets")}</p>}
            {pages > 1 && (
                <nav className={styles.pagination}>
                    <button disabled={!n} onClick={() => setPage(n - 1)}>
                        {t("Trước", "Previous")}
                    </button>
                    {n + 1} / {pages}
                    <button disabled={n + 1 >= pages} onClick={() => setPage(n + 1)}>
                        {t("Sau", "Next")}
                    </button>
                </nav>
            )}
        </div>
    );
}
export function Checklist({ checks }: { checks: [string, boolean | undefined][] }) {
    return (
        <ul className={styles.checks}>
            {checks.map(([text, ok]) => {
                const Icon = ok === undefined ? CircleDashed : ok ? Check : CircleAlert;
                return (
                    <li key={text} data-result={String(ok)}>
                        <Icon size={16} />
                        {text}
                    </li>
                );
            })}
        </ul>
    );
}
export type RecordLine = {
    hash: Hex;
    fee: string;
    gas: string;
    verified: boolean;
    time?: number;
    elapsed?: number;
};
export function Receipt({
    approvals,
    owner,
    asset,
    batches,
    excluded,
    topUp,
    csv,
    records,
    total,
    symbol,
    count,
    lang,
}: {
    approvals: { hash: Hex; gas: string }[];
    owner?: string;
    asset: string;
    batches: Entry[][];
    excluded: number;
    topUp: bigint;
    csv: () => void;
    records: RecordLine[];
    total: string;
    symbol: string;
    count: number;
    lang: string;
}) {
    const t = translator(lang);
    const [error, setError] = useState(false);
    const [copied, setCopied] = useState("");
    const wallets = new Set(batches.flat().map((r) => r.address.toLowerCase())).size;
    const approvalGas = approvals.reduce((v, r) => v + BigInt(r.gas), 0n);
    const fee = records.reduce((sum, r) => sum + BigInt(r.fee), 0n),
        gas = records.reduce((sum, r) => sum + BigInt(r.gas), 0n);
    const last = records[records.length - 1];
    const verified = records.every((r) => r.verified);
    const url = explorer + "/tx/" + last.hash;
    const label =
        total +
        " " +
        symbol +
        " · " +
        count +
        " " +
        t("lượt chuyển", count === 1 ? "transfer" : "transfers") +
        " · Banmao MultiSender · X Layer" +
        (verified ? " · Quantum Verified" : "");
    const share = encodeURIComponent(label),
        link = encodeURIComponent(url);
    const elapsed = records.every((r) => r.elapsed !== undefined)
        ? records.reduce((v, r) => v + (r.elapsed ?? 0), 0)
        : 0;
    function png() {
        try {
            const c = document.createElement("canvas");
            c.width = 1240;
            c.height = 1020;
            const ctx = c.getContext("2d");
            if (!ctx) throw Error();
            const grad = ctx.createLinearGradient(0, 0, 1240, 830);
            grad.addColorStop(0, "#261947");
            grad.addColorStop(1, "#0d1328");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, c.width, c.height);
            const line = (text: string, y: number, size = 30, color = "#f9f8ff", weight = 500) => {
                ctx.fillStyle = color;
                ctx.font = weight + " " + size + "px sans-serif";
                ctx.fillText(text, 68, y, 1104);
            };
            line("BANMAO   /   MULTISENDER                                    X LAYER", 86, 30, "#ffb678", 700);
            line(total + " " + symbol, 208, 66, "#fff", 700);
            line(
                count +
                    " " +
                    t("lượt chuyển", "transfers") +
                    "   ·   " +
                    records.length +
                    " TX" +
                    (verified ? "   ·   Quantum Verified  /  ML-DSA-65" : ""),
                274,
                30,
                "#80ebc6",
            );
            line(t("Phí dịch vụ", "Service fee") + "    " + formatEther(fee) + " OKB", 380);
            line(t("Gas thực thi", "Execution gas") + "    " + formatEther(gas) + " OKB", 440);
            if (last.time) line(new Date(last.time).toISOString(), 508, 25, "#c3b6e5");
            line(t("Giao dịch cuối", "Last transaction"), 622, 24, "#ffb678");
            line(last.hash, 676, 26);
            line(
                t("Tạm tính phí", "Fee subtotal") + "   " + formatEther(fee + gas + approvalGas) + " OKB",
                562,
                26,
            );
            line("Contract   " + (asset || "Native OKB"), 750, 26);
            line(t("Ví gửi", "Sender") + "   " + (owner || "—"), 808, 26);
            line(
                t("Ví nhận", "Wallets") +
                    "   " +
                    wallets +
                    "     ·     " +
                    t("OKB gửi kèm", "Extra OKB") +
                    "   " +
                    formatEther(topUp),
                868,
                26,
            );
            line(
                t("Gas duyệt đã ghi nhận", "Recorded approval gas") + "   " + formatEther(approvalGas) + " OKB",
                918,
                24,
            );
            line(
                "banmao.fun/defi/airdrop   ·   " + t("Chưa gồm phí dữ liệu riêng", "Excludes separate data fees"),
                978,
                24,
                "#c3b6e5",
            );
            c.toBlob((blob) => (blob ? save(blob, "banmao-" + last.hash + ".png") : setError(true)), "image/png");
        } catch {
            setError(true);
        }
    }
    return (
        <div className={styles.receiptTools} data-receipt="">
            <div className={styles.assetHead}>
                <strong>{t("Biên nhận airdrop", "Airdrop receipt")}</strong>
                <b>✓ {t("Đã xác nhận", "Confirmed")}</b>
            </div>
            <div className={styles.receiptHero} role="status">
                <small>
                    X LAYER ·{" "}
                    {verified
                        ? "QUANTUM · ML-DSA-65"
                        : records.some((r) => r.verified)
                          ? "STANDARD + QUANTUM"
                          : "STANDARD"}
                </small>
                <strong>
                    {total} {symbol}
                </strong>
                <span>
                    {count} {t("lượt thành công", count === 1 ? "successful transfer" : "successful transfers")} ·{" "}
                    {wallets} {t("ví nhận", wallets === 1 ? "wallet" : "wallets")}
                </span>
                {excluded > 0 && (
                    <small>
                        {excluded} {t("lượt bị loại trước khi gửi", "excluded before sending")}
                    </small>
                )}
            </div>
            <div className={styles.receiptData}>
                <span>{t("Mã biên nhận", "Receipt ID")}</span>
                <code>BM-{last.hash.slice(2, 14).toUpperCase()}</code>
                {last.time && (
                    <>
                        <span>{t("Ghi nhận lúc", "Recorded")}</span>
                        <time>
                            {new Date(last.time).toLocaleString(undefined, {
                                dateStyle: "medium",
                                timeStyle: "long",
                            })}
                        </time>
                    </>
                )}
                {elapsed > 0 && (
                    <>
                        <span>{t("Chờ xác nhận", "Confirmation time")}</span>
                        <b>{(elapsed / 1000).toFixed(1)} s</b>
                    </>
                )}
                {owner && (
                    <>
                        <span>{t("Ví gửi", "Sender")}</span>
                        <a href={explorer + "/address/" + owner} target="_blank" rel="noreferrer">
                            {owner} ↗
                        </a>
                    </>
                )}
                {asset && (
                    <>
                        <span>{t("Hợp đồng", "Contract")}</span>
                        <a href={explorer + "/token/" + asset} target="_blank" rel="noreferrer">
                            {asset} ↗
                        </a>
                    </>
                )}
                {topUp > 0n && (
                    <>
                        <span>{t("Gửi kèm", "Extra OKB")}</span>
                        <b>{formatEther(topUp)} OKB</b>
                    </>
                )}
            </div>
            <details open>
                <summary>{t("Chi tiết chi phí", "Cost breakdown")}</summary>
                <div className={styles.receiptData}>
                    <span>{t("Phí dịch vụ", "Service fee")}</span>
                    <b>{formatEther(fee)} OKB</b>
                    <span>{t("Gas gửi", "Send gas")}</span>
                    <b>{formatEther(gas)} OKB</b>
                    {approvals.map((r, i) => (
                        <div key={r.hash} style={{ display: "contents" }}>
                            <span>
                                <a href={explorer + "/tx/" + r.hash} target="_blank" rel="noreferrer">
                                    {t("Gas duyệt", "Approval gas")} #{i + 1} ↗
                                </a>
                            </span>
                            <b>{formatEther(BigInt(r.gas))} OKB</b>
                        </div>
                    ))}
                    <span>{t("Tạm tính phí", "Fee subtotal")}</span>
                    <b>{formatEther(fee + gas + approvalGas)} OKB</b>
                </div>
                <small>
                    {t(
                        "Chỉ gồm phí đã ghi nhận. Chưa gồm phí dữ liệu riêng.",
                        "Recorded charges only. Separate data fees excluded.",
                    )}
                </small>
            </details>
            <details>
                <summary>
                    {t("Giao dịch và người nhận", "Transactions and recipients")} · {records.length}
                </summary>
                {records.map((r, i) => (
                    <div key={r.hash}>
                        <a href={explorer + "/tx/" + r.hash} target="_blank" rel="noreferrer">
                            #{i + 1} · {r.hash} ↗
                        </a>
                        <small>
                            {r.verified ? "✓ Quantum · ML-DSA-65" : "Standard"} · {t("Phí", "Fee")}{" "}
                            {formatEther(BigInt(r.fee))} · Gas {formatEther(BigInt(r.gas))} OKB
                        </small>
                        {batches[i].map((row, j) => (
                            <p key={j}>
                                <code>{row.address}</code> · {row.amount} {symbol}{" "}
                                {row.id != null ? "#" + row.id : ""}
                            </p>
                        ))}
                    </div>
                ))}
            </details>
            <a className={styles.printOnly} href={url}>
                {url}
            </a>
            <div className={styles.receiptButtons}>
                <a href={url} target="_blank" rel="noreferrer">
                    Explorer ↗
                </a>
                <details>
                    <summary>
                        <Download size={15} /> {t("Tải xuống", "Download")}
                    </summary>
                    <button onClick={png}>PNG</button>
                    <button onClick={() => window.print()}>PDF / {t("In", "Print")}</button>
                    <button onClick={csv}>CSV</button>
                </details>
                <details>
                    <summary>{t("Chia sẻ", "Share")}</summary>
                    <a
                        href={"https://twitter.com/intent/tweet?text=" + share + "&url=" + link}
                        target="_blank"
                        rel="noreferrer"
                    >
                        X
                    </a>
                    <a
                        href={"https://t.me/share/url?url=" + link + "&text=" + share}
                        target="_blank"
                        rel="noreferrer"
                    >
                        Telegram
                    </a>
                    <button
                        onClick={async () => {
                            try {
                                await navigator.clipboard.writeText(url);
                                setCopied("✓");
                            } catch {
                                setCopied(url);
                            }
                        }}
                    >
                        {copied || t("Sao chép link", "Copy link")}
                    </button>
                    <small>
                        {t("Chia sẻ tổng gửi và link lô cuối.", "Shares the total and last transaction.")}
                    </small>
                </details>
            </div>
            {error && <p role="alert">{t("Không tạo được ảnh", "Image unavailable")}</p>}
        </div>
    );
}
