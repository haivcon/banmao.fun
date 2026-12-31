"use client";
import { compact } from "../distributor/compact";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import "../airdrop.css";
import "../workspace.css";

interface AirdropRecord {
    sender: string;
    token_symbol: string;
    total_amount: number;
    recipient_count: number;
    created_at: string;
}

interface StatsData {
    total_airdrops: number;
    total_recipients: number;
    total_amount: number;
    unique_senders: number;
}

// Bar chart SVG
const BarChart = ({ data, height = 120 }: { data: [string, { count: number; recipients: number; amount: number }][]; height?: number }) => {
    if (data.length === 0) return <div style={{ padding: 20, textAlign: "center", color: "var(--drop-muted)" }}>No data</div>;
    const maxVal = Math.max(...data.map(([, d]) => d.recipients), 1);
    const barW = Math.max(8, Math.min(40, 600 / data.length - 4));
    const w = data.length * (barW + 4) + 20;

    return (
        <div style={{ overflowX: "auto", padding: "8px 0" }}>
            <svg width={w} height={height + 30} viewBox={`0 0 ${w} ${height + 30}`}>
                {data.map(([label, d], i) => {
                    const h = (d.recipients / maxVal) * height;
                    const x = i * (barW + 4) + 10;
                    return (
                        <g key={i}>
                            <rect x={x} y={height - h} width={barW} height={h} rx={3}
                                fill="url(#barGrad)" opacity={0.8} />
                            <text x={x + barW / 2} y={height - h - 4} textAnchor="middle"
                                fill="var(--drop-focus)" fontSize="9" fontWeight="600">{d.recipients}</text>
                            {data.length <= 14 && (
                                <text x={x + barW / 2} y={height + 14} textAnchor="middle"
                                    fill="var(--drop-muted)" fontSize="8" transform={`rotate(-45, ${x + barW / 2}, ${height + 14})`}>
                                    {label.split("/").slice(0, 2).join("/")}
                                </text>
                            )}
                        </g>
                    );
                })}
                <defs>
                    <linearGradient id="barGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--drop-focus)" />
                        <stop offset="100%" stopColor="var(--drop-focus)" />
                    </linearGradient>
                </defs>
            </svg>
        </div>
    );
};

export default function AirdropAnalyticsPage() {
    const [theme,setTheme]=useState("dark");
    const [records, setRecords] = useState<AirdropRecord[]>([]);
    const [stats, setStats] = useState<StatsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [timeRange, setTimeRange] = useState<"7d" | "30d" | "all">("30d");

    useEffect(() => {
        if(localStorage.getItem("banmao_theme")==="light")setTheme("light");
        Promise.all([
            fetch("/api/airdrop-records?type=stats").then(r => r.json()),
            fetch("/api/airdrop-records?type=recent&limit=100").then(r => r.json()),
        ]).then(([statsRes, recordsRes]) => {
            if (statsRes.success) setStats(statsRes.data);
            if (recordsRes.success) setRecords(recordsRes.data || []);
            setLoading(false);
        }).catch(() => setLoading(false));
    }, []);

    // Group records by date for timeline chart
    const dailyData = useCallback(() => {
        const days: Record<string, { count: number; recipients: number; amount: number }> = {};
        const cutoff = timeRange === "7d" ? Date.now() - 7 * 86400000 :
                       timeRange === "30d" ? Date.now() - 30 * 86400000 : 0;

        records.filter(r => new Date(r.created_at).getTime() > cutoff).forEach(r => {
            const day = new Date(r.created_at).toLocaleDateString();
            if (!days[day]) days[day] = { count: 0, recipients: 0, amount: 0 };
            days[day].count++;
            days[day].recipients += r.recipient_count || 0;
            days[day].amount += r.total_amount || 0;
        });

        return Object.entries(days).sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime());
    }, [records, timeRange]);

    // Top senders
    const topSenders = useCallback(() => {
        const senders: Record<string, { count: number; recipients: number; amount: number }> = {};
        records.forEach(r => {
            const key = r.sender;
            if (!senders[key]) senders[key] = { count: 0, recipients: 0, amount: 0 };
            senders[key].count++;
            senders[key].recipients += r.recipient_count || 0;
            senders[key].amount += r.total_amount || 0;
        });
        return Object.entries(senders)
            .sort(([, a], [, b]) => b.amount - a.amount)
            .slice(0, 10);
    }, [records]);

    return (
        <div className={`defi-airdrop-page drop-report ${theme}`} style={{ minHeight: "100vh" }}>
            <header className="defi-airdrop-header">
                <div className="defi-airdrop-nav">
                    <Link href="/defi/airdrop" className="defi-airdrop-back">Back to Airdrop</Link>
                    <div className="defi-airdrop-brand">
                        <span>📊 Airdrop Analytics</span>
                    </div>
                </div>
            </header>

            <main style={{ maxWidth: 900, margin: "0 auto", padding: "24px 16px" }}>
                {loading ? (
                    <div style={{ textAlign: "center", padding: 60, color: "var(--drop-muted)" }}>
                        <div style={{ fontSize: 32, marginBottom: 12 }}>📊</div>
                        Loading analytics...
                    </div>
                ) : (
                    <>
                        {/* Summary Cards */}
                        <div style={{
                            display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                            gap: 12, marginBottom: 24,
                        }}>
                            {[
                                { label: "Total Airdrops", value: stats?.total_airdrops || 0, icon: "🪂", color: "var(--drop-focus)" },
                                { label: "Wallets Reached", value: stats?.total_recipients || 0, icon: "👥", color: "var(--drop-success)" },
                                { label: "Unique Senders", value: stats?.unique_senders || 0, icon: "💎", color: "var(--drop-focus)" },
                                { label: "Total Distributed", value: `${((stats?.total_amount || 0) / 1e6).toFixed(1)}M`, icon: "💰", color: "var(--drop-warning)" },
                            ].map((card, i) => (
                                <div key={i} style={{
                                    padding: "16px 20px", borderRadius: 14,
                                    background: "linear-gradient(135deg, rgba(15,15,35,0.9), rgba(25,15,50,0.8))",
                                    border: `1px solid ${card.color}22`,
                                }}>
                                    <div style={{ fontSize: 24, marginBottom: 4 }}>{card.icon}</div>
                                    <div style={{ fontSize: 24, fontWeight: 800, color: card.color, fontFamily: "monospace" }}>
                                        {typeof card.value === "number" ? card.value.toLocaleString() : card.value}
                                    </div>
                                    <div style={{ fontSize: 12, color: "var(--drop-muted)", marginTop: 2 }}>{card.label}</div>
                                </div>
                            ))}
                        </div>

                        {/* Time Range Filter + Recipients Chart */}
                        <div style={{
                            padding: 20, borderRadius: 14,
                            background: "var(--drop-surface)", border: "1px solid var(--drop-outline)",
                            marginBottom: 20,
                        }}>
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
                                <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: "var(--drop-ink)" }}>
                                    📈 Recipients Over Time
                                </h3>
                                <div style={{ display: "flex", gap: 6 }}>
                                    {(["7d", "30d", "all"] as const).map(r => (
                                        <button key={r} onClick={() => setTimeRange(r)} style={{
                                            padding: "4px 12px", borderRadius: 8, fontSize: 12, cursor: "pointer",
                                            background: timeRange === r ? "rgba(96,165,250,0.2)" : "transparent",
                                            border: timeRange === r ? "1px solid rgba(96,165,250,0.4)" : "1px solid rgba(255,255,255,0.08)",
                                            color: timeRange === r ? "var(--drop-focus)" : "var(--drop-muted)", fontWeight: 600,
                                        }}>
                                            {r === "7d" ? "7 Days" : r === "30d" ? "30 Days" : "All Time"}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <BarChart data={dailyData()} />
                        </div>

                        {/* Top Senders Table */}
                        <div style={{
                            padding: 20, borderRadius: 14,
                            background: "var(--drop-surface)", border: "1px solid var(--drop-outline)",
                            marginBottom: 20,
                        }}>
                            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "var(--drop-ink)" }}>
                                🏆 Top Senders
                            </h3>
                            <div style={{ overflowX: "auto" }}>
                                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                                    <thead>
                                        <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                                            <th style={{ textAlign: "left", padding: "8px 12px", color: "var(--drop-muted)", fontWeight: 600 }}>#</th>
                                            <th style={{ textAlign: "left", padding: "8px 12px", color: "var(--drop-muted)", fontWeight: 600 }}>Wallet</th>
                                            <th style={{ textAlign: "right", padding: "8px 12px", color: "var(--drop-muted)", fontWeight: 600 }}>Airdrops</th>
                                            <th style={{ textAlign: "right", padding: "8px 12px", color: "var(--drop-muted)", fontWeight: 600 }}>Recipients</th>
                                            <th style={{ textAlign: "right", padding: "8px 12px", color: "var(--drop-muted)", fontWeight: 600 }}>Total Amount</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {topSenders().map(([addr, data], i) => (
                                            <tr key={addr} style={{ borderBottom: "1px solid var(--drop-outline)" }}>
                                                <td style={{ padding: "10px 12px", color: i < 3 ? "var(--drop-warning)" : "var(--drop-muted)" }}>
                                                    {i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `#${i + 1}`}
                                                </td>
                                                <td style={{ padding: "10px 12px", fontFamily: "monospace", color: "var(--drop-ink)" }}>
                                                    <code title={addr}>{compact(addr)}</code>
                                                </td>
                                                <td style={{ padding: "10px 12px", textAlign: "right", color: "var(--drop-focus)" }}>{data.count}</td>
                                                <td style={{ padding: "10px 12px", textAlign: "right", color: "var(--drop-success)" }}>{data.recipients.toLocaleString()}</td>
                                                <td style={{ padding: "10px 12px", textAlign: "right", color: "var(--drop-warning)", fontWeight: 600 }}>
                                                    {data.amount >= 1e6 ? `${(data.amount / 1e6).toFixed(1)}M` : data.amount.toLocaleString()}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Recent Activity */}
                        <div style={{
                            padding: 20, borderRadius: 14,
                            background: "var(--drop-surface)", border: "1px solid var(--drop-outline)",
                        }}>
                            <h3 style={{ margin: "0 0 12px", fontSize: 16, fontWeight: 700, color: "var(--drop-ink)" }}>
                                ⏰ Recent Activity
                            </h3>
                            <div style={{ maxHeight: 300, overflowY: "auto" }}>
                                {records.slice(0, 20).map((r, i) => (
                                    <div key={i} style={{
                                        display: "flex", justifyContent: "space-between", alignItems: "center",
                                        padding: "8px 0", borderBottom: "1px solid var(--drop-outline)",
                                    }}>
                                        <div>
                                            <span style={{ fontFamily: "monospace", color: "var(--drop-ink)", fontSize: 12 }}>
                                                <code title={r.sender}>{compact(r.sender)}</code>
                                            </span>
                                            <span style={{ color: "var(--drop-muted)", fontSize: 11, marginLeft: 8 }}>
                                                · {r.recipient_count} wallets
                                            </span>
                                        </div>
                                        <div style={{ textAlign: "right" }}>
                                            <span style={{ color: "var(--drop-warning)", fontSize: 12, fontWeight: 600 }}>
                                                {r.total_amount >= 1e6 ? `${(r.total_amount / 1e6).toFixed(1)}M` : r.total_amount?.toLocaleString()} ${r.token_symbol}
                                            </span>
                                            <div style={{ fontSize: 10, color: "var(--drop-muted)" }}>
                                                {new Date(r.created_at).toLocaleDateString()}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                )}
            </main>

            <footer style={{ textAlign: "center", padding: "24px 16px", color: "var(--drop-muted)", fontSize: 12 }}>
                🐱 Powered by Banmao.Fun — <Link href="/defi/airdrop" style={{ color: "var(--drop-focus)" }}>Back to Airdrop Tool</Link>
            </footer>
        </div>
    );
}
