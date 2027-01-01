"use client";
import { ChoiceMenu } from "./ChoiceMenu";
import { CalendarDays, Users, MonitorSmartphone, ListFilter, CircleX } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatUnits, isAddress, zeroAddress } from "viem";
import {
    Award,
    ChartColumn,
    CheckCircle2,
    ChevronRight,
    Clock3,
    Copy,
    ExternalLink,
    FileDown,
    TriangleAlert,
    Trophy,
    Wallet,
    ShieldCheck,
    ChevronDown,
} from "lucide-react";
import { compact, displayBalance } from "../distributor/compact";
import { translator } from "../distributor/locale";
import { explorer } from "../distributor/network";
import { downloadFile, generateResultCSV, type SendResult } from "./airdropTypes";

export type Rank = {
    address: string;
    name?: string;
    position: number;
    total_recipients: number;
    total_airdrops: number;
    total_amount: string;
};
type Context = { lang: string; wallet?: string; token: string; symbol: string; decimals: number };
type Sorting = "amount" | "airdrops" | "recipients";
export async function panelData<T>(params: Record<string, string>): Promise<T> {
    const r = await fetch("/api/airdrop-records?" + new URLSearchParams(params));
    if (!r.ok) throw Error("Records unavailable");
    const data = await r.json();
    if (!data.success) throw Error("Records unavailable");
    return data.data;
}
const num = (x: number) => Number(x).toLocaleString("en-US");
const short = (n: number) =>
    new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
function Feedback({ error, retry, lang }: { error: boolean; retry: () => void; lang: string }) {
    const t = translator(lang);
    return error ? (
        <button className="act-more" onClick={retry}>
            {t("Không tải được · Thử lại", "Unable to load · Retry")}
        </button>
    ) : (
        <div className="act-loading" role="status" aria-label={t("Đang tải", "Loading")}>
            <i />
            <i />
            <i />
        </div>
    );
}
export function Ranking({
    lang,
    wallet,
    symbol,
    decimals,
    rows,
    sort,
    setSort,
    profile,
    open,
    stats,
    loading,
    error,
    retry,
    badges,
}: Context & {
    rows: Rank[];
    sort: Sorting;
    setSort: (v: Sorting) => void;
    profile: (addr: string) => string;
    open: (addr: string) => void;
    stats?: { unique_senders: number; total_airdrops: number };
    loading: boolean;
    error: boolean;
    retry: () => void;
    badges: React.ReactNode;
}) {
    const t = translator(lang);
    const me = rows.find((r) => r.address === wallet?.toLowerCase());
    const metric = (r: Rank) =>
        sort === "amount"
            ? Number(r.total_amount) / 10 ** decimals
            : Number(sort === "airdrops" ? r.total_airdrops : r.total_recipients);
    const unit =
        sort === "amount" ? symbol : sort === "airdrops" ? t("đợt gửi", "airdrops") : t("lượt nhận", "transfers");
    return (
        <aside className="airdrop-side-panel side-leaderboard act-panel">
            <div className="act-heading">
                <Trophy size={19} />
                <strong>{t("Bảng xếp hạng", "Leaderboard")}</strong>
                <span>{symbol}</span>
            </div>
            {stats && (
                <div className="act-kpis">
                    <div>
                        <small>{t("Ví gửi", "Senders")}</small>
                        <strong>{num(stats.unique_senders)}</strong>
                    </div>
                    <div>
                        <small>{t("Đợt airdrop", "Airdrops")}</small>
                        <strong>{num(stats.total_airdrops)}</strong>
                    </div>
                </div>
            )}
            <div className="act-tabs">
                {(["amount", "recipients", "airdrops"] as const).map((v, i) => (
                    <button key={v} aria-pressed={sort === v} onClick={() => setSort(v)}>
                        {[t("Số lượng", "Amount"), t("Lượt nhận", "Transfers"), t("Đợt gửi", "Drops")][i]}
                    </button>
                ))}
            </div>
            {loading || error ? (
                <Feedback {...{ lang, error, retry }} />
            ) : !rows.length ? (
                <p>{t("Chưa có dữ liệu xếp hạng.", "No rankings yet.")}</p>
            ) : (
                <>
                    {wallet &&
                        (me ? (
                            <button className="act-me" onClick={() => open(me.address)}>
                                <Award size={18} />
                                {t("Hạng của bạn", "Your rank")} <b>#{me.position}</b>
                                <ChevronRight size={15} />
                            </button>
                        ) : (
                            <small>{t("Ví của bạn chưa có thứ hạng.", "Your wallet is not ranked yet.")}</small>
                        ))}
                    <div className="act-scroll">
                        {rows
                            .filter((r) => r.position <= 20)
                            .map((r) => {
                                const amount = metric(r);
                                return (
                                    <button
                                        className="act-rank"
                                        key={r.address}
                                        data-me={r === me}
                                        onClick={() => open(r.address)}
                                        title={r.address}
                                    >
                                        <span className="act-position" data-rank={r.position}>
                                            {r.position}
                                        </span>
                                        <span className="act-identity">
                                            <b>{profile(r.address) || compact(r.address)}</b>
                                            <small>
                                                {sort === "airdrops"
                                                    ? num(r.total_recipients) + " " + t("lượt nhận", "transfers")
                                                    : num(r.total_airdrops) + " " + t("đợt gửi", "drops")}
                                            </small>
                                        </span>
                                        <span className="act-number" title={num(amount) + " " + unit}>
                                            <b>
                                                {amount > 0 && amount < 0.001
                                                    ? "<0.001"
                                                    : amount >= 100000
                                                      ? short(amount)
                                                      : num(amount)}
                                            </b>
                                            <small>{unit}</small>
                                        </span>
                                        <ChevronRight size={14} />
                                    </button>
                                );
                            })}
                    </div>
                    {me && (
                        <details className="act-badges">
                            <summary>{t("Thành tích của bạn", "Your achievements")}</summary>
                            {badges}
                        </details>
                    )}
                </>
            )}
        </aside>
    );
}

type Day = {
    day: string;
    count: number;
    recipients: number;
    successes: number;
    quantum: number;
    standard: number;
};
function Trends({ daily, today, days, lang }: { daily: Day[]; today: number; days: number; lang: string }) {
    const t = translator(lang);
    const [focus, setFocus] = useState("");
    const data = Array.from({ length: days }, (_, i) => {
        const day = new Date((today - (days - 1 - i) * 86400) * 1000).toISOString().slice(0, 10);
        return (
            daily.find((d) => d.day === day) || {
                day,
                count: 0,
                recipients: 0,
                successes: 0,
                standard: 0,
                quantum: 0,
            }
        );
    });
    const sum = (key: Exclude<keyof Day, "day">) => data.reduce((v, d) => v + Number(d[key]), 0);
    const max = Math.max(1, ...data.map((d) => d.count)),
        count = sum("count"),
        recipients = sum("recipients"),
        rate = recipients ? (sum("successes") / recipients) * 100 : 0;
    const date = (d: Day) => d.day.slice(5).split("-").reverse().join("/");
    const active = data.find((d) => d.day === focus) || data[days - 1];
    return (
        <div className="act-trends">
            <div className="act-kpis">
                <div>
                    <small>{t("Đợt airdrop", "Airdrops")}</small>
                    <strong>{num(count)}</strong>
                </div>
                <div>
                    <small>{t("Lượt chuyển", "Transfers")}</small>
                    <strong>{num(recipients)}</strong>
                </div>
            </div>
            {!count ? (
                <p>{t("Chưa có dữ liệu trong kỳ này.", "No records for this period.")}</p>
            ) : (
                <>
                    <div className="act-split">
                        <b>{t("Đợt theo ngày", "Daily drops")}</b>
                        <small>UTC</small>
                    </div>
                    <div className="act-chart">
                        {data.map((d) => (
                            <button
                                key={d.day}
                                onMouseEnter={() => setFocus(d.day)}
                                onFocus={() => setFocus(d.day)}
                                onClick={() => setFocus(d.day)}
                                aria-pressed={active === d}
                                aria-label={d.day + " · " + d.count}
                            >
                                <i
                                    style={{
                                        height: d.count ? Math.max(4, (100 * d.count) / max) + "%" : "2px",
                                        opacity: d.count ? 1 : 0.18,
                                    }}
                                />
                            </button>
                        ))}
                    </div>
                    <div className="act-split">
                        <small>{date(data[0])}</small>
                        <small>{date(data[Math.floor(days / 2)])}</small>
                        <small>{date(data[days - 1])}</small>
                    </div>
                    <p aria-live="polite">
                        {date(active)} · {active.count} {t("đợt", "drops")} · {num(active.recipients)}{" "}
                        {t("lượt", "transfers")}
                    </p>
                    <div className="act-split">
                        <b>{t("Lượt thành công", "Successful transfers")}</b>
                        <b>{recipients ? rate.toFixed(1) + "%" : "—"}</b>
                    </div>
                    <div className="act-meter">
                        <i style={{ width: Math.min(rate, 100) + "%" }} />
                    </div>
                    <div className="act-split">
                        <span>Standard</span>
                        <b>{num(sum("standard"))}</b>
                    </div>
                    <div className="act-split">
                        <span>
                            <ShieldCheck size={15} /> Quantum
                        </span>
                        <b>{num(sum("quantum"))}</b>
                    </div>
                    {count > sum("standard") + sum("quantum") && (
                        <div className="act-split">
                            <span>{t("Khác", "Other")}</span>
                            <b>{count - sum("standard") - sum("quantum")}</b>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

type Local = {
    id: string;
    timestamp: number;
    verified?: boolean;
    symbol?: string;
    token?: string;
    totalRecipients: number;
    successCount: number;
    failCount: number;
    totalSent: string;
    results: SendResult[];
};
type Row = {
    tx_hash: string;
    timestamp: number;
    sender_address?: string;
    mode: string;
    success_count: number;
    failed_count: number;
    recipient_count: number;
    token_address: string;
    token_symbol: string;
    total_amount: string;
    local?: Local;
};
type Data = { daily: Day[]; today: number; rows: Row[]; more: boolean };
function RecordDetails({
    row,
    lang,
    decimals,
    copy,
    inspect,
}: {
    row: Row;
    lang: string;
    decimals: number;
    copy: (addr: string) => void;
    inspect: (hash: string) => void;
}) {
    const t = translator(lang),
        date = new Date(row.timestamp * 1000);
    const { tx_hash: tx, token_address: contract, token_symbol: symbol, sender_address: sender } = row;
    const valid = /^0x[\da-f]{64}$/i.test(tx);
    const status = row.success_count > 0 ? (row.failed_count > 0 ? "partial" : "ok") : "failed";
    const amount =
        row.local?.totalSent ??
        (/^\d+$/.test(row.total_amount) ? formatUnits(BigInt(row.total_amount), decimals) : "—");
    return (
        <details className="act-record">
            <summary>
                <span data-state={status}>
                    {status === "ok" ? <CheckCircle2 size={18} /> : <TriangleAlert size={17} />}
                </span>
                <span className="act-identity">
                    <b>
                        {displayBalance(amount)} {symbol}
                    </b>
                    <small>
                        {row.success_count}/{row.recipient_count} · {row.mode}
                    </small>
                </span>
                <span className="act-number">
                    <b data-state={status}>
                        {status === "ok"
                            ? t("Đã gửi", "Sent")
                            : status === "partial"
                              ? t("Một phần", "Partial")
                              : t("Thất bại", "Failed")}
                    </b>
                    <small>
                        {date.toLocaleDateString(lang, { day: "2-digit", month: "2-digit" })} ·{" "}
                        {date.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit", hour12: false })}
                    </small>
                </span>
                <ChevronDown size={14} />
            </summary>
            <div className="act-details">
                <small>{date.toLocaleString(lang)}</small>
                <b>
                    {amount} {symbol}
                </b>
                <span>
                    {row.success_count} {t("thành công", "sent")} · {row.failed_count} {t("lỗi", "failed")}
                </span>
                {sender && isAddress(sender) && (
                    <div className="act-split">
                        <a target="_blank" rel="noreferrer" href={explorer + "/address/" + sender} title={sender}>
                            {t("Ví gửi", "Sender")} · {compact(sender)} ↗
                        </a>
                        <button aria-label={t("Sao chép ví", "Copy sender")} onClick={() => copy(sender)}>
                            <Copy size={15} />
                        </button>
                    </div>
                )}
                {contract && contract !== zeroAddress && isAddress(contract) && (
                    <a target="_blank" rel="noreferrer" href={explorer + "/token/" + contract}>
                        {contract} ↗
                    </a>
                )}
                {valid && (
                    <>
                        <a href={explorer + "/tx/" + tx} target="_blank" rel="noreferrer" title={tx}>
                            TX {compact(tx)} <ExternalLink size={13} />
                        </a>
                        <button className="act-more" onClick={() => inspect(tx)}>
                            {t("Kiểm tra MultiSender", "Check MultiSender")} <ChevronRight size={14} />
                        </button>
                    </>
                )}
                {!!row.local?.results?.length && (
                    <>
                        <button
                            className="act-more"
                            onClick={() =>
                                downloadFile(generateResultCSV(row.local!.results), "banmao-" + tx + ".csv")
                            }
                        >
                            <FileDown size={16} />
                            CSV
                        </button>
                        <details>
                            <summary>{t("Danh sách ví nhận", "Recipients")}</summary>
                            {row.local.results.map((r, i) => (
                                <p key={i}>
                                    {r.address} · {r.amount}
                                </p>
                            ))}
                        </details>
                    </>
                )}
            </div>
        </details>
    );
}

export function Activity({
    stats,setStats,
    lang,
    token,
    symbol,
    wallet,
    decimals,
    history,
    kind,
    copy,
    inspect,
}: Context & { stats:boolean;setStats:(v:boolean)=>void;history: Local[]; kind: number; copy: (addr: string) => void; inspect: (hash: string) => void }) {
    const t = translator(lang);
    const [scope, setScope] = useState("all"),
        [days, setDays] = useState(14),
        [limit, setLimit] = useState(10),
        [status, setStatus] = useState("all");
    const source = scope === "mine" && !wallet ? "all" : scope;
    const local = source === "device";
    const params = {
        type: "activity",
        token,
        wallet: source === "mine" ? wallet || "" : "",
        days: String(stats ? days : 0),
        limit: String(limit),
        status: stats ? "all" : status,
    };
    const q = useQuery({
        queryKey: ["drop-activity", params],
        queryFn: () => panelData<Data>(params),
        enabled: !local,
        refetchInterval: 30000,
        retry: 1,
    });
    const saved = history
        .map((h) => ({
            tx_hash: h.id,
            token_address: h.token || "",
            token_symbol: h.symbol || "",
            timestamp: h.timestamp / 1000,
            success_count: h.successCount,
            failed_count: h.failCount,
            recipient_count: h.totalRecipients,
            total_amount: h.totalSent,
            mode: h.verified ? "Quantum" : h.verified === false ? "Standard" : "—",
            local: h,
        }))
        .filter(
            (h) =>
                stats ||
                status === "all" ||
                (h.success_count ? (h.failed_count ? "partial" : "success") : "failed") === status,
        );
    const today = Math.floor(Date.now() / 86400000) * 86400;
    const localDays = new Map<string, Day>();
    const assets = new Map<string, { symbol: string; count: number }>();
    if (local && stats)
        for (const h of saved) {
            if (
                h.timestamp < today - (days - 1) * 86400 ||
                h.timestamp >= today + 86400 ||
                !Number.isFinite(h.timestamp)
            )
                continue;
            const day = new Date(h.timestamp * 1000).toISOString().slice(0, 10);
            const d = localDays.get(day) ?? {
                day,
                count: 0,
                successes: 0,
                recipients: 0,
                quantum: 0,
                standard: 0,
            };
            d.count++;
            d.successes += Number(h.success_count);
            d.recipients += Number(h.recipient_count);
            if (h.mode === "Quantum") d.quantum++;
            if (h.mode === "Standard") d.standard++;
            localDays.set(day, d);
            const id = h.token_address.toLowerCase() || h.token_symbol;
            assets.set(id, { symbol: h.token_symbol || "—", count: (assets.get(id)?.count || 0) + 1 });
        }
    const rows = local ? saved.slice(0, limit) : q.data?.rows || [];
    const more = local ? limit < saved.length : q.data?.more;
    return (
        <aside className="airdrop-right-panel act-panel">
            <div className="act-tabs">
                <button aria-pressed={!stats} onClick={() => setStats(false)}>
                    <Clock3 size={16} />
                    {t("Lịch sử", "History")}
                </button>
                <button
                    aria-pressed={stats}
                    onClick={() => {
                        setStats(true);
                    }}
                >
                    <ChartColumn size={16} />
                    {t("Thống kê", "Analytics")}
                </button>
            </div>
            <div className="act-controls">
                <ChoiceMenu
                    label={t("Phạm vi", "Scope")}
                    value={source}
                    onChange={(v) => {
                        setScope(v);
                        setLimit(10);
                    }}
                    options={[
                        { value: "all", label: t("Tất cả ví", "All wallets"), icon: Users },
                        { value: "mine", label: t("Ví của tôi", "My wallet"), disabled: !wallet, icon: Wallet },
                        { value: "device", label: t("Thiết bị này", "This device"), icon: MonitorSmartphone },
                    ]}
                />
                {stats ? (
                    <ChoiceMenu
                        label={t("Thời gian", "Period")}
                        value={days}
                        onChange={(n) => setDays(n)}
                        options={[7, 14, 30].map((n) => ({
                            value: n,
                            label: n + " " + t("ngày", "days"),
                            icon: CalendarDays,
                        }))}
                    />
                ) : (
                    <ChoiceMenu
                        label={t("Trạng thái", "Status")}
                        value={status}
                        onChange={(v) => {
                            setStatus(v);
                            setLimit(10);
                        }}
                        options={[
                            {
                                value: "all",
                                label: t("Mọi trạng thái", "All statuses"),
                                shortLabel: t("Trạng thái", "Status"),
                                icon: ListFilter,
                            },
                            {
                                value: "success",
                                label: t("Thành công", "Success"),
                                icon: CheckCircle2,
                                tone: "green",
                            },
                            {
                                value: "partial",
                                label: t("Một phần", "Partial"),
                                icon: TriangleAlert,
                                tone: "amber",
                            },
                            { value: "failed", label: t("Thất bại", "Failed"), icon: CircleX, tone: "red" },
                        ]}
                    />
                )}
            </div>
            <div className="act-context">
                <Wallet size={14} />
                {local ? t("Mọi tài sản trên thiết bị", "All assets on this device") : symbol + " · X Layer"}
            </div>
            {kind !== 0 && !stats && !local && (
                <button className="act-more" onClick={() => setScope("device")}>
                    {t("Xem OKB và NFT trên thiết bị", "View local OKB & NFTs")} →
                </button>
            )}
            {!local && (q.isPending || q.isError) ? (
                <Feedback lang={lang} error={q.isError} retry={() => q.refetch()} />
            ) : stats && local ? (
                <>
                    <small>
                        {t(
                            "Tối đa 50 giao dịch đã lưu, gồm mọi ví trên thiết bị.",
                            "Up to 50 saved transactions across wallets on this device.",
                        )}
                    </small>
                    <Trends lang={lang} daily={Array.from(localDays.values())} days={days} today={today} />
                    {!!assets.size && (
                        <details className="act-badges">
                            <summary>{t("Số đợt theo tài sản", "Drops by asset")}</summary>
                            {Array.from(assets)
                                .sort((a, b) => b[1].count - a[1].count)
                                .map(([id, x]) => (
                                    <div key={id} className="act-split">
                                        <span>
                                            {x.symbol}{" "}
                                            {isAddress(id) && id !== zeroAddress && <small>{compact(id)}</small>}
                                        </span>
                                        <b>{x.count}</b>
                                    </div>
                                ))}
                        </details>
                    )}
                </>
            ) : stats && q.data ? (
                <Trends lang={lang} daily={q.data.daily} days={days} today={q.data.today} />
            ) : (
                <div className="act-scroll" key={[source, status, token, wallet].join("-")}>
                    {!rows.length && <p>{t("Chưa có giao dịch phù hợp.", "No matching transactions.")}</p>}
                    {rows.map((r) => (
                        <RecordDetails
                            key={r.tx_hash}
                            row={r}
                            lang={lang}
                            decimals={decimals}
                            copy={copy}
                            inspect={inspect}
                        />
                    ))}
                    {more && limit < 100 && (
                        <button className="act-more" onClick={() => setLimit((n) => n + 10)}>
                            {t("Xem thêm lịch sử", "Load more history")} <ChevronDown size={15} />
                        </button>
                    )}
                    {more && limit === 100 && (
                        <small>
                            {t("Đang hiển thị 100 giao dịch mới nhất.", "Showing the latest 100 transactions.")}
                        </small>
                    )}
                </div>
            )}
        </aside>
    );
}
