"use client";
import { translator } from "./locale";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { ExplorerLink } from "./ExplorerLink";
import { ShieldCheck, Search, ScanSearch, X } from "lucide-react";
import { formatEther, formatUnits, erc20Abi, zeroAddress, parseEventLogs, zeroHash, type Hex } from "viem";
import { abi } from "./multiAbi";
import { chainId, labels } from "./multi";
import { configured, distributor, useDistributor } from "./network";
import styles from "./distributor.module.css";

const OwnerPanel = dynamic(() => import("./OwnerPanel"), { ssr: false });

export function useMultiSenderRole() {
    const { address, connected, client, ready } = useDistributor();
    const roles = useQuery({
        queryKey: ["multi-roles", chainId, distributor, address],
        enabled: ready && connected && !!client,
        refetchInterval: 15000,
        retry: 1,
        queryFn: async () => {
            const params = { address: distributor, abi, authorizationList: undefined } as const;
            const [owner, pending] = await Promise.all([
                client!.readContract({ ...params, functionName: "owner" }),
                client!.readContract({ ...params, functionName: "pendingOwner" }),
            ]);
            const wallet = address?.toLowerCase();
            if (owner.toLowerCase() === wallet) return "owner" as const;
            if (pending !== zeroAddress && pending.toLowerCase() === wallet) return "pending" as const;
            return null;
        },
    });
    return { role: connected && ready && !roles.error ? roles.data : null, roles };
}

export default function DistributorHub({
    lang,
    access,
    lookupRequest,
}: {
    lookupRequest?: { hash: string };
    lang: string;
    access: ReturnType<typeof useMultiSenderRole>;
}) {
    const { address, connected, client, ready, run, busy, error } = useDistributor();
    const { roles, role } = access;
    const [tx, setTx] = useState("");
    const [result, setResult] = useState<React.ReactNode>(null);

    const t = translator(lang);
    const [submitted, setSubmitted] = useState(false);
    const valid = /^0x[\da-f]{64}$/i.test(tx);
    function update(value: string) {
        const raw = value.trim();
        const link = raw.match(
            /^https:\/\/web3\.okx\.com\/(?:[a-z-]+\/)?explorer\/x-layer\/evm\/tx\/(0x[\da-f]{64})\/?(?:[?#].*)?$/i,
        );
        setTx((link?.[1] ?? raw).replace(/^0X/, "0x"));
        setResult(null);
        setSubmitted(false);
    }
    const field = useRef<HTMLInputElement>(null);
    const lastLookup = useRef<typeof lookupRequest>(undefined);
    useEffect(() => {
        if (!lookupRequest || lastLookup.current === lookupRequest || busy) return;
        lastLookup.current = lookupRequest;
        update(lookupRequest.hash);
        field.current?.focus({ preventScroll: true });
        field.current?.scrollIntoView({ block: "center" });
    }, [lookupRequest, busy]);
    if (!configured) return null;
    return (
        <>
            {connected && roles.isError && (
                <p role="alert">
                    {translator(lang)(
                        "Không đọc được quyền ví trên X Layer.",
                        "Could not verify wallet role on X Layer.",
                    )}{" "}
                    <button onClick={() => void roles.refetch()}>{translator(lang)("Thử lại", "Retry")}</button>
                </p>
            )}
            {(role === "pending" || role === "owner") && (
                <div>
                    <OwnerPanel
                        key={address}
                        lang={lang}
                        reloadRoles={async () => {
                            await roles.refetch();
                        }}
                    />
                </div>
            )}
            <section className={styles.box + " " + styles.lookup} aria-labelledby="lookup-title">
                <div className={styles.assetIntro}>
                    <ScanSearch aria-hidden />
                    <div>
                        <h3 id="lookup-title">
                            {t("Kiểm tra giao dịch MultiSender", "Check a MultiSender transaction")}
                        </h3>
                        <small>
                            X Layer ·{" "}
                            {t(
                                "Tra cứu lượt chuyển, phí và chữ ký mà không cần kết nối ví.",
                                "Look up transfers, fees and signatures without connecting a wallet.",
                            )}
                        </small>
                    </div>
                </div>
                <form
                    className={styles.lookupForm}
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (!valid || busy || !ready) return;
                        setSubmitted(true);
                        setResult(null);
                        void run(async () => {
                            const receipt = await client!.getTransactionReceipt({ hash: tx as Hex });
                            const events = parseEventLogs({
                                abi,
                                eventName: "Sent",
                                logs: receipt.logs.filter(
                                    (l) => l.address.toLowerCase() === distributor.toLowerCase(),
                                ),
                            });
                            if (!events.length || receipt.status !== "success")
                                throw Error(
                                    translator(lang)(
                                        "Không tìm thấy lượt gửi thành công",
                                        "No successful send found",
                                    ),
                                );
                            const proofs = parseEventLogs({
                                abi,
                                eventName: "QuantumVerified",
                                logs: receipt.logs.filter(
                                    (l) => l.address.toLowerCase() === distributor.toLowerCase(),
                                ),
                            });
                            const cards = await Promise.all(
                                events.map(async ({ args }, i) => {
                                    const proof = proofs.find(
                                        (p) => p.args.digest === args.proofDigest && p.args.sender === args.sender,
                                    );
                                    const token = {
                                        address: args.asset,
                                        abi: erc20Abi,
                                        blockNumber: receipt.blockNumber,
                                        authorizationList: undefined,
                                    } as const;
                                    let units = labels[args.kind] as string;
                                    let total = String(args.total);
                                    if (args.kind === 1) total = formatEther(args.total);
                                    if (args.kind === 0) {
                                        const [name, decimals] = await Promise.all([
                                            client!
                                                .readContract({ ...token, functionName: "symbol" })
                                                .catch(() => null),
                                            client!
                                                .readContract({ ...token, functionName: "decimals" })
                                                .catch(() => null),
                                        ]);
                                        units = name?.trim().slice(0, 24) || "ERC-20";
                                        if (decimals !== null) total = formatUnits(args.total, decimals);
                                        else units += " · " + t("đơn vị nhỏ nhất", "base units");
                                    }
                                    return (
                                        <article className={styles.receipt} key={i}>
                                            <div className={styles.row}>
                                                <strong>
                                                    {total} {units}
                                                </strong>
                                                <span className={styles.badge} data-ok={!!proof}>
                                                    {proof ? (
                                                        <>
                                                            <ShieldCheck size={16} />{" "}
                                                            {t("Đã xác minh Quantum", "Quantum verified")}
                                                        </>
                                                    ) : args.proofDigest === zeroHash ? (
                                                        "Standard"
                                                    ) : (
                                                        t("Thiếu sự kiện xác minh", "Verification event missing")
                                                    )}
                                                </span>
                                            </div>
                                            <dl className={styles.facts}>
                                                <div>
                                                    <dt>{t("Lượt chuyển", "Transfers")}</dt>
                                                    <dd>{String(args.count)}</dd>
                                                </div>
                                                <div>
                                                    <dt>{t("OKB gửi kèm", "OKB top-up")}</dt>
                                                    <dd>{formatEther(args.count * args.gasPerRecipient)} OKB</dd>
                                                </div>
                                                <div>
                                                    <dt>{t("Phí dịch vụ", "Service fee")}</dt>
                                                    <dd>{formatEther(args.fee)} OKB</dd>
                                                </div>
                                            </dl>
                                            {args.kind === 0 && (
                                                <p>
                                                    {t(
                                                        "Số lượng trước thuế chuyển token.",
                                                        "Amount before token transfer taxes.",
                                                    )}
                                                </p>
                                            )}
                                            <ExplorerLink
                                                value={args.sender}
                                                label={t("Ví gửi", "Sender")}
                                                lang={lang}
                                            />
                                            {args.kind !== 1 && (
                                                <ExplorerLink
                                                    value={args.asset}
                                                    token
                                                    label={labels[args.kind]}
                                                    lang={lang}
                                                />
                                            )}
                                            {proof && (
                                                <details>
                                                    <summary>
                                                        ML-DSA-65 · {t("Chi tiết chữ ký", "Signature details")}
                                                    </summary>
                                                    <p>
                                                        {t(
                                                            "Sự kiện QuantumVerified do MultiSender phát ra.",
                                                            "QuantumVerified event emitted by MultiSender.",
                                                        )}
                                                    </p>
                                                    <p>Nonce · {String(proof.args.nonce)}</p>
                                                    <p>{t("Mã băm khóa công khai", "Public key hash")}</p>
                                                    <code>{proof.args.publicKeyHash}</code>
                                                    <p>Digest</p>
                                                    <code>{args.proofDigest}</code>
                                                </details>
                                            )}
                                        </article>
                                    );
                                }),
                            );
                            setResult(
                                <>
                                    <div className={styles.checkedBlock}>
                                        <ShieldCheck size={18} />
                                        {t("Đã xác nhận", "Confirmed")} · Block #{String(receipt.blockNumber)}
                                    </div>
                                    {cards}
                                    <ExplorerLink
                                        value={tx}
                                        label={t("Giao dịch", "Transaction")}
                                        lang={lang}
                                        tx
                                    />
                                </>,
                            );
                        });
                    }}
                >
                    <div className={styles.hashEntry}>
                        <input
                            ref={field}
                            aria-label={t("Mã giao dịch", "Transaction hash")}
                            placeholder={t("Mã giao dịch 0x hoặc liên kết OKX", "0x transaction hash or OKX link")}
                            spellCheck={false}
                            autoComplete="off"
                            value={tx}
                            disabled={busy}
                            aria-invalid={!!tx && !valid}
                            onChange={(e) => update(e.target.value)}
                        />
                        {tx && (
                            <button
                                type="button"
                                disabled={busy}
                                aria-label={t("Xóa", "Clear")}
                                onClick={() => update("")}
                            >
                                <X size={16} />
                            </button>
                        )}
                    </div>
                    <button type="submit" disabled={busy || !valid || !ready}>
                        <Search size={17} />
                        {busy ? t("Đang kiểm tra…", "Checking…") : t("Kiểm tra", "Check")}
                    </button>
                </form>
                {tx && !valid && (
                    <small role="alert">
                        {t(
                            "Mã giao dịch gồm 0x và 64 ký tự hệ thập lục phân.",
                            "Expected 0x followed by 64 hexadecimal characters.",
                        )}
                    </small>
                )}
                {!ready && !error && (
                    <small role="status">{t("Đang xác minh hợp đồng…", "Verifying contract…")}</small>
                )}
                {error && (!ready || submitted) && (
                    <p role="alert">
                        {!ready
                            ? t(
                                  "Chưa xác minh được hợp đồng trên X Layer.",
                                  "Could not verify the contract on X Layer.",
                              )
                            : error}
                    </p>
                )}
                <div aria-live="polite">{ready && result}</div>
            </section>
        </>
    );
}
