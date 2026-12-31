"use client";
import { translator } from "./locale";
import { Forecast, Audit } from "./Audit";
import { usd, useOKBPrice } from "./Extras";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatEther, zeroAddress, type Hex } from "viem";
import { RefreshCw, Settings2 } from "lucide-react";
import { abi } from "./multiAbi";
import { distributor, message, useDistributor } from "./network";
import { adminData, parseOKB, parseRaw, validTarget, type AdminAction } from "./admin";
import { ExplorerLink } from "./ExplorerLink";
import styles from "./distributor.module.css";

type Props = { lang: string; reloadRoles: () => Promise<void> };
const money = (v: bigint) => formatEther(v) + " OKB";
export default function OwnerPanel({ lang, reloadRoles }: Props) {
    const t = translator(lang);
    const price = useOKBPrice();
    const [section, setSection] = useState(0);
    const { address, client, connected, submit, run, busy, error } = useDistributor();
    const cache = useQueryClient();
    const height = useRef(0n);
    const [draft, setDraft] = useState<{
        standard: string;
        quantum: string;
        enabled: boolean;
        original: string;
    }>();
    const [amount, setAmount] = useState("");
    const [target, setTarget] = useState("");
    const [sender, setSender] = useState("");
    const [successor, setSuccessor] = useState("");
    const [asset, setAsset] = useState("");
    const [kind, setKind] = useState("ERC-20");
    const [units, setUnits] = useState("");
    const [id, setId] = useState("");
    const [operation, setOperation] = useState<AdminAction["method"]>();
    const [tx, setTx] = useState<Hex>();
    const [status, setStatus] = useState("");
    const [confirmed, setConfirmed] = useState(false);
    const exemptAddress = validTarget(sender, distributor);
    const read = { abi, address: distributor, authorizationList: undefined } as const;
    async function snapshot() {
        if (!client) throw Error("X Layer");
        const latest = await client.getBlockNumber({ cacheTime: 0 });
        const blockNumber = latest > height.current ? latest : height.current;
        const args = { ...read, blockNumber };
        const [owner, pending, treasury, enabled, standard, quantum, cap, collected, withdrawn, paused, excess] =
            await Promise.all([
                client.readContract({ ...args, functionName: "owner" }),
                client.readContract({ ...args, functionName: "pendingOwner" }),
                client.readContract({ ...args, functionName: "treasury" }),
                client.readContract({ ...args, functionName: "feesEnabled" }),
                client.readContract({ ...args, functionName: "standardFee" }),
                client.readContract({ ...args, functionName: "quantumFee" }),
                client.readContract({ ...args, functionName: "MAX_UNIT_FEE" }),
                client.readContract({ ...args, functionName: "collected" }),
                client.readContract({ ...args, functionName: "withdrawn" }),
                client.readContract({ ...args, functionName: "paused" }),
                client.readContract({ ...args, functionName: "excessOKB" }),
            ]);
        return {
            owner,
            pending,
            treasury,
            enabled,
            standard,
            quantum,
            cap,
            collected,
            withdrawn,
            paused,
            excess,
            blockNumber,
            available: collected - withdrawn,
            rates: [enabled, standard, quantum].join("/"),
        };
    }
    const stats = useQuery({
        queryKey: ["distributor-admin", distributor, address],
        queryFn: snapshot,
        enabled: connected,
        retry: 1,
        refetchInterval: 20000,
    });
    const s = stats.data;
    const owner = !!address && s?.owner.toLowerCase() === address.toLowerCase();
    const invited = !!address && s?.pending.toLowerCase() === address.toLowerCase() && s.pending !== zeroAddress;
    const exemption = useQuery({
        queryKey: ["multi-exemption", distributor, exemptAddress, s?.blockNumber.toString()],
        enabled: !!exemptAddress && connected && owner && !!s,
        retry: 1,
        queryFn: async () =>
            client!.readContract({
                ...read,
                blockNumber: s!.blockNumber,
                functionName: "feeExempt",
                args: [exemptAddress!],
            }),
    });
    if (!connected || !address || !client) return null;
    if (!s)
        return (
            <div className={styles.box}>
                <p role="status">
                    {stats.error
                        ? message(stats.error)
                        : t("Đang đọc cấu hình từ X Layer…", "Reading contract settings…")}
                </p>
                {stats.error && <button onClick={() => void stats.refetch()}>{t("Thử lại", "Retry")}</button>}
            </div>
        );
    if (!owner && !invited) return null;
    const current = {
        enabled: s.enabled,
        standard: formatEther(s.standard),
        quantum: formatEther(s.quantum),
        original: s.rates,
    };
    const form = draft ?? current;
    const rate = parseOKB(form.standard),
        pq = parseOKB(form.quantum);
    const stale = form.original !== s.rates;
    const invalid = rate === undefined || pq === undefined || rate > s.cap || pq > s.cap;
    const changed = form.enabled !== s.enabled || rate !== s.standard || pq !== s.quantum;
    const active = (v: boolean) => (v ? t("Bật", "On") : t("Tắt", "Off"));
    const withdraw = parseOKB(amount);
    const treasury = validTarget(target, distributor);
    const next = validTarget(successor, distributor);
    const token = validTarget(asset, distributor);
    const raw = parseRaw(units);
    const nftId = parseRaw(id);
    const locked = busy || !!stats.error;
    const write = (action: AdminAction, description: string) =>
        run(async () => {
            setOperation(action.method);
            setStatus(t("Đang kiểm tra trạng thái mới nhất…", "Checking the latest block…"));
            setConfirmed(false);
            setTx(undefined);
            const fresh = await stats.refetch({ throwOnError: true });
            const live = fresh.data;
            if (
                !live ||
                live.owner !== s.owner ||
                live.pending !== s.pending ||
                live.treasury !== s.treasury ||
                live.rates !== s.rates ||
                live.paused !== s.paused ||
                (action.method === "rescueExcessOKB" && live.excess !== s.excess) ||
                (action.method === "withdrawFees" && action.amount > live.available)
            )
                throw Error(
                    t(
                        "Cấu hình hoặc số dư đã đổi. Kiểm tra lại trước khi ký.",
                        "Settings or balance changed. Review again.",
                    ),
                );
            if (action.method === "setExempt") {
                const now = await client.readContract({
                    ...read,
                    functionName: "feeExempt",
                    args: [action.target],
                });
                if (now === action.exempt) {
                    await exemption.refetch();
                    throw Error(t("Ví đã ở trạng thái này.", "This wallet already has that status."));
                }
            }
            const data = adminData(abi, action);
            if (
                !window.confirm(
                    [
                        "Banmao MultiSender · X Layer (196)",
                        distributor,
                        action.method + "()",
                        description,
                        t(
                            "Ví sẽ yêu cầu ký giao dịch và trả gas mạng.",
                            "Wallet confirmation and network gas required.",
                        ),
                    ].join("\n\n"),
                )
            ) {
                setStatus("");
                return;
            }
            setStatus(t("Đang mô phỏng và chờ ví xác nhận…", "Simulating and waiting for your wallet…"));
            const receipt = await submit(data, 0n, distributor, undefined, (hash) => {
                setTx(hash);
                setStatus(t("Đã gửi. Đang chờ X Layer xác nhận…", "Submitted. Waiting for confirmation…"));
            });
            if (!receipt) throw Error("Missing receipt");
            height.current = receipt.blockNumber;
            setConfirmed(true);
            setStatus(
                t("Đã xác nhận", "Confirmed") +
                    " · " +
                    action.method +
                    "() · Block " +
                    String(receipt.blockNumber),
            );
            if (action.method === "setFees") setDraft(undefined);
            if (action.method === "setTreasury") setTarget("");
            if (action.method === "withdrawFees") setAmount("");
            if (action.method === "transferOwnership") setSuccessor("");
            if (action.method.startsWith("rescue")) {
                setId("");
                setUnits("");
                setAsset("");
            }
            await Promise.all([
                stats.refetch(),
                reloadRoles(),
                cache.invalidateQueries({ queryKey: ["multi-exemption", distributor] }),
                cache.invalidateQueries({ queryKey: ["multisender-status"] }),
                cache.invalidateQueries({ queryKey: ["multi-preflight"] }),
                cache.invalidateQueries({
                    predicate: (q) =>
                        q.queryKey[0] === "readContract" &&
                        (q.queryKey[1] as { address?: string })?.address?.toLowerCase() ===
                            distributor.toLowerCase(),
                }),
            ]);
        });
    const feedback = (
        <>
            {status && (!error || confirmed) && <p role="status">{status}</p>}
            {error && <p role="alert">{error}</p>}
            {tx && <ExplorerLink value={tx} label={t("Giao dịch quản trị", "Admin transaction")} lang={lang} tx />}
        </>
    );
    const notice = (...methods: AdminAction["method"][]) =>
        operation && methods.includes(operation) && (status || error || tx) ? (
            <div className={styles.adminFeedback}>{feedback}</div>
        ) : null;
    if (!owner)
        return (
            <section className={styles.box}>
                <strong>{t("Lời mời nhận quyền quản trị", "Ownership invitation")}</strong>
                <ExplorerLink value={s.owner} label={t("Chủ hiện tại", "Current owner")} lang={lang} />
                <p>
                    {t(
                        "acceptOwnership() chuyển toàn bộ quyền quản trị sang ví đang kết nối. Ví nhận phí giữ nguyên.",
                        "acceptOwnership() gives this wallet all admin rights. The treasury stays unchanged.",
                    )}
                </p>
                <button
                    disabled={locked}
                    onClick={() => write({ method: "acceptOwnership" }, s.owner + " → " + address)}
                >
                    {t("Nhận quyền quản trị", "Accept ownership")}
                </button>
                {feedback}
            </section>
        );
    const home = t("Chuyển về quỹ", "Send to treasury") + " · " + s.treasury;
    const canRecover = !!token && (kind === "ERC-20" || nftId !== undefined) && (kind === "ERC-721" || !!raw);
    const recover = () => {
        if (!token || !canRecover) return;
        const action: AdminAction =
            kind === "ERC-20"
                ? { method: "rescueERC20", token, amount: raw! }
                : kind === "ERC-721"
                  ? { method: "rescueERC721", token, id: nftId! }
                  : { method: "rescueERC1155", token, id: nftId!, amount: raw! };
        write(
            action,
            [kind, token, kind === "ERC-20" ? "" : "#" + id, kind === "ERC-721" ? "" : units, home].join("\n"),
        );
    };
    return (
        <section
            className={styles.box + " " + styles.admin}
            aria-label={t("Quản trị hợp đồng", "Contract administration")}
        >
            {operation === "acceptOwnership" && feedback}
            <div className={styles.row}>
                <strong>
                    <Settings2 size={18} /> {t("Quản trị Banmao MultiSender", "Banmao MultiSender administration")}
                </strong>
                <span className={styles.badge} data-ok={!s.paused}>
                    {s.paused ? t("Tạm dừng", "Paused") : t("Đang hoạt động", "Active")}
                </span>
            </div>
            <div className={styles.row}>
                <span>
                    X Layer · Block {String(s.blockNumber)} · {t("Phí", "Fees")} {active(s.enabled)}
                </span>
                <button
                    disabled={busy || stats.isFetching}
                    onClick={() => {
                        void stats.refetch();
                        void reloadRoles();
                    }}
                >
                    <RefreshCw size={14} /> {t("Làm mới", "Refresh")}
                </button>
            </div>

            <div className={styles.grid}>
                <div>
                    {t("Phí đã thu", "Collected")}
                    <b>{money(s.collected)}</b>
                </div>
                <div>
                    {t("Đã rút", "Withdrawn")}
                    <b>{money(s.withdrawn)}</b>
                </div>
                <div>
                    {t("Có thể rút", "Available")}
                    <b>{money(s.available)}</b>
                    <small>{usd(s.available, price)}</small>
                </div>
            </div>
            <details className={styles.methods}>
                <summary>{t("Địa chỉ hợp đồng và ví", "Contract and wallets")}</summary>
                <div className={styles.references}>
                    <ExplorerLink value={distributor} label="MultiSender" lang={lang} />
                    <ExplorerLink value={s.owner} label={t("Chủ hợp đồng", "Owner")} lang={lang} />
                    <ExplorerLink value={s.treasury} label={t("Ví nhận phí", "Treasury")} lang={lang} />
                </div>
            </details>
            <Audit lang={lang} client={client} head={s.blockNumber} />
            <nav className={styles.adminTabs} aria-label={t("Công cụ quản trị", "Admin tools")}>
                {[
                    t("Phí dịch vụ", "Fees"),
                    t("Miễn phí", "Exemptions"),
                    t("Tài chính", "Finance"),
                    t("Hợp đồng", "Contract"),
                ].map((label, i) => (
                    <button
                        key={i}
                        type="button"
                        aria-pressed={section === i}
                        disabled={busy}
                        onClick={() => setSection(i)}
                    >
                        {label}
                    </button>
                ))}
            </nav>
            {stats.error && <p role="alert">{message(stats.error)}</p>}
            <section className={styles.adminSection} hidden={section !== 0}>
                <h3>{t("Mức phí mỗi lượt chuyển", "Fees per transfer")}</h3>
                <fieldset disabled={locked}>
                    <p>
                        {t("Trên chuỗi", "On-chain")} · {active(s.enabled)} · Standard {money(s.standard)} ·
                        Quantum {money(s.quantum)}
                    </p>
                    <p>
                        {t(
                            "Mỗi dòng trong lô tính một lượt. Phí thu bằng OKB, tách riêng gas mạng và OKB gửi kèm. Tối đa",
                            "Each row counts once. Fees exclude network gas and OKB top-ups. Maximum",
                        )}{" "}
                        {money(s.cap)}.
                    </p>
                    <div className={styles.rateExample}>
                        <b>{t("Ví dụ thu 0,000001 OKB mỗi lượt", "Example at 0.000001 OKB per transfer")}</b>
                        <p>
                            {t(
                                "22 lượt = 0,000022 OKB. 100 lượt = 0,0001 OKB. Chọn ví dụ để điền cả hai mức và bật thu phí trong bản nháp.",
                                "22 transfers cost 0.000022 OKB. 100 cost 0.0001 OKB. The example fills both rates and enables fees in the draft.",
                            )}
                        </p>
                        <button
                            onClick={() =>
                                setDraft({ ...current, standard: "0.000001", quantum: "0.000001", enabled: true })
                            }
                        >
                            {t("Điền ví dụ", "Use example")}
                        </button>
                    </div>
                    <p>
                        {t(
                            "Muốn đổi ngay, nhập mức mới, chọn Bật thu phí rồi bấm Lưu và xác nhận trong ví. Chỉ điền ví dụ chưa thay đổi hợp đồng.",
                            "Enter rates, enable collection, save and confirm in your wallet. Filling the example alone does not change the contract.",
                        )}
                    </p>
                    <label className={styles.toggle}>
                        <input
                            type="checkbox"
                            checked={form.enabled}
                            onChange={(e) => setDraft({ ...form, enabled: e.target.checked })}
                        />
                        {t("Bật thu phí sau khi lưu", "Enable fees after saving")}
                    </label>
                    <div className={styles.grid}>
                        <label>
                            Standard · OKB
                            <input
                                inputMode="decimal"
                                value={form.standard}
                                onChange={(e) => setDraft({ ...form, standard: e.target.value })}
                            />
                        </label>
                        <label>
                            Quantum · OKB
                            <input
                                inputMode="decimal"
                                value={form.quantum}
                                onChange={(e) => setDraft({ ...form, quantum: e.target.value })}
                            />
                        </label>
                    </div>
                    <p>
                        {t(
                            "Nhập số OKB, có thể dùng dấu phẩy hoặc dấu chấm. Đặt 0 để miễn phí riêng một chế độ. Bỏ chọn để tắt thu phí nhưng giữ mức đã lưu.",
                            "Enter OKB using a decimal point or comma. Use 0 for a free mode. Uncheck to disable collection without clearing saved rates.",
                        )}
                    </p>
                    {invalid ? (
                        <p role="alert">
                            {t("Nhập từ 0 đến", "Enter 0 to")} {money(s.cap)} ·{" "}
                            {t("tối đa 18 chữ số thập phân.", "up to 18 decimal places.")}
                        </p>
                    ) : (
                        <>
                            <b>
                                {t("Khách sẽ trả sau khi lưu", "After saving")} · {active(form.enabled)}
                            </b>
                            <table className={styles.rateTable}>
                                <thead>
                                    <tr>
                                        <th>{t("Lượt", "Rows")}</th>
                                        <th>Standard</th>
                                        <th>Quantum</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[1, 10, 22, 100, 200].map((n) => (
                                        <tr key={n}>
                                            <td>{n}</td>
                                            <td>{money(form.enabled ? rate * BigInt(n) : 0n)}</td>
                                            <td>{money(form.enabled ? pq * BigInt(n) : 0n)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <Forecast
                                lang={lang}
                                price={price}
                                old={s.enabled ? [s.standard, s.quantum] : [0n, 0n]}
                                after={form.enabled ? [rate, pq] : [0n, 0n]}
                            />
                            <p>
                                {t(
                                    "Ví được miễn phí luôn trả 0 OKB phí dịch vụ. Thay đổi có thể khiến giao dịch đang chờ phải gửi lại.",
                                    "Exempt wallets pay no service fee. Pending transfers may need a new quote.",
                                )}
                            </p>
                        </>
                    )}
                    {stale && (
                        <p role="alert">
                            {t(
                                "Mức phí đã thay đổi trên chuỗi. Hãy tải lại mức hiện tại.",
                                "Rates changed on-chain. Reload current rates.",
                            )}
                        </p>
                    )}
                    <div className={styles.row}>
                        <button disabled={!draft} onClick={() => setDraft(undefined)}>
                            {t("Dùng lại mức hiện tại", "Reset draft")}
                        </button>
                        <button
                            className={styles.primary}
                            disabled={invalid || !changed || stale}
                            onClick={() => {
                                if (invalid || stale) return;
                                write(
                                    { method: "setFees", enabled: form.enabled, standard: rate, quantum: pq },
                                    [
                                        t("Thu phí", "Collect fees") +
                                            " · " +
                                            active(s.enabled) +
                                            " → " +
                                            active(form.enabled),
                                        "Standard · " + money(s.standard) + " → " + money(rate),
                                        "Quantum · " + money(s.quantum) + " → " + money(pq),
                                    ].join("\n"),
                                );
                            }}
                        >
                            {form.enabled
                                ? t("Lưu và bật thu phí", "Save and enable fees")
                                : s.enabled
                                  ? t("Lưu và tắt thu phí", "Save and disable fees")
                                  : t("Lưu mức phí, giữ tắt", "Save rates, keep disabled")}
                        </button>
                    </div>
                </fieldset>
                {notice("setFees")}
                <details className={styles.methods}>
                    <summary>{t("Hàm hợp đồng", "Contract methods")}</summary>
                    <code>setFees</code>
                </details>
            </section>
            <section className={styles.adminSection} hidden={section !== 1}>
                <h3>{t("Miễn phí theo ví gửi", "Sender exemptions")}</h3>
                <fieldset disabled={locked}>
                    <p>
                        {t(
                            "Nhập ví gửi để đọc feeExempt. Miễn phí áp dụng cho cả hai chế độ. Hủy miễn phí để dùng biểu phí chung.",
                            "Check feeExempt for a sender. Exemption covers both modes. Remove it to restore normal pricing.",
                        )}
                    </p>
                    <label>
                        {t("Địa chỉ ví gửi", "Sender address")}
                        <textarea
                            rows={2}
                            spellCheck={false}
                            placeholder="0x"
                            value={sender}
                            onChange={(e) => setSender(e.target.value.trim())}
                        />
                    </label>
                    <button onClick={() => setSender(address)}>
                        {t("Dùng ví đang kết nối", "Use connected wallet")}
                    </button>
                    {sender && !exemptAddress && (
                        <p role="alert">{t("Địa chỉ ví không hợp lệ.", "Invalid wallet address.")}</p>
                    )}
                    {exemptAddress && (
                        <p role="status">
                            {exemption.error
                                ? message(exemption.error)
                                : exemption.data === undefined
                                  ? t("Đang kiểm tra…", "Checking…")
                                  : exemption.data
                                    ? t("Ví này được miễn phí dịch vụ.", "Exempt from service fees.")
                                    : t("Ví này theo biểu phí chung.", "Uses the standard fee schedule.")}
                        </p>
                    )}
                    <button
                        disabled={
                            !exemptAddress ||
                            exemption.data === undefined ||
                            !!exemption.error ||
                            exemption.isFetching
                        }
                        onClick={() => {
                            if (exemptAddress && exemption.data !== undefined)
                                write(
                                    { method: "setExempt", target: exemptAddress, exempt: !exemption.data },
                                    (exemption.data
                                        ? t("Hủy miễn phí", "Remove exemption")
                                        : t("Miễn phí", "Exempt")) +
                                        " · " +
                                        exemptAddress,
                                );
                        }}
                    >
                        {exemption.data
                            ? t("Hủy miễn phí", "Remove exemption")
                            : t("Miễn phí cho ví", "Exempt wallet")}
                    </button>
                </fieldset>
                {notice("setExempt")}
                <details className={styles.methods}>
                    <summary>{t("Hàm hợp đồng", "Contract methods")}</summary>
                    <code>setExempt</code>
                </details>
            </section>
            <section className={styles.adminSection} hidden={section !== 2}>
                <h3>{t("Rút phí về quỹ", "Withdraw fees")}</h3>
                <fieldset disabled={locked}>
                    <p>
                        {t(
                            "Chỉ rút được phí đã thu. Không thể nhập ví nhận khác trong lệnh này.",
                            "Only collected fees can be withdrawn. This command always pays the treasury.",
                        )}
                    </p>
                    <p>{home}</p>
                    <label>
                        {t("Số OKB cần rút", "Withdrawal amount")} · {t("khả dụng", "available")}{" "}
                        {money(s.available)}
                        <input
                            placeholder="0.00"
                            inputMode="decimal"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                        />
                    </label>
                    {!s.available ? (
                        <p>{t("Chưa có phí để rút.", "No fees available.")}</p>
                    ) : amount && (!withdraw || withdraw > s.available) ? (
                        <p role="alert">
                            {t(
                                "Số tiền phải lớn hơn 0 và không vượt số dư khả dụng.",
                                "Enter a positive amount within the available balance.",
                            )}
                        </p>
                    ) : null}
                    <div className={styles.row}>
                        <button disabled={!s.available} onClick={() => setAmount(formatEther(s.available))}>
                            {t("Tối đa", "Max")}
                        </button>
                        <button
                            disabled={!withdraw || withdraw > s.available}
                            onClick={() =>
                                withdraw &&
                                write(
                                    { method: "withdrawFees", amount: withdraw },
                                    money(withdraw) + " → " + s.treasury,
                                )
                            }
                        >
                            {t("Rút về quỹ", "Withdraw to treasury")}
                        </button>
                    </div>
                </fieldset>
                {notice("withdrawFees")}

                <details>
                    <summary>{t("Đổi ví nhận phí", "Change treasury")}</summary>
                    <fieldset disabled={locked}>
                        <p>
                            {t(
                                "Ví mới sẽ nhận mọi lần rút phí và tài sản thu hồi sau này. Đổi quỹ không tự chuyển tiền hoặc đổi chủ hợp đồng. Kiểm tra ví có thể nhận OKB và NFT.",
                                "Future withdrawals and recoveries go to this wallet. This does not move funds or transfer ownership. Check that it can receive OKB and NFTs.",
                            )}
                        </p>
                        <label>
                            {t("Ví nhận phí mới", "New treasury")}
                            <textarea
                                rows={2}
                                spellCheck={false}
                                placeholder="0x"
                                value={target}
                                onChange={(e) => setTarget(e.target.value.trim())}
                            />
                        </label>
                        {target && !treasury && (
                            <p role="alert">{t("Địa chỉ quỹ không hợp lệ.", "Invalid treasury address.")}</p>
                        )}
                        <button
                            disabled={!treasury || treasury.toLowerCase() === s.treasury.toLowerCase()}
                            onClick={() =>
                                treasury &&
                                write({ method: "setTreasury", target: treasury }, s.treasury + " → " + treasury)
                            }
                        >
                            {t("Đổi ví nhận phí", "Change treasury")}
                        </button>
                    </fieldset>
                    {notice("setTreasury")}
                </details>
                <details className={styles.methods}>
                    <summary>{t("Hàm hợp đồng", "Contract methods")}</summary>
                    <code>withdrawFees · setTreasury</code>
                </details>
            </section>
            <section className={styles.adminSection} hidden={section !== 3}>
                <p>
                    {t(
                        "Kiểm tra kỹ địa chỉ và quyền trước khi xác nhận. Các lệnh này ảnh hưởng trực tiếp đến tài sản hoặc hoạt động của dịch vụ.",
                        "Check addresses and permissions carefully. These commands affect assets or service availability.",
                    )}
                </p>
                <details>
                    <summary>{t("Thu hồi tài sản gửi nhầm", "Recover misplaced assets")}</summary>
                    <fieldset disabled={locked}>
                        <p>{home}</p>
                        <p>
                            {t(
                                "rescueExcessOKB rút toàn bộ OKB dư ngoài khoản phí đã thu. Không dùng để rút phí dịch vụ.",
                                "rescueExcessOKB sends all surplus OKB to the treasury and leaves service fees intact.",
                            )}
                        </p>
                        <button
                            disabled={!s.excess}
                            onClick={() =>
                                write({ method: "rescueExcessOKB" }, money(s.excess) + " → " + s.treasury)
                            }
                        >
                            {t("Thu hồi OKB dư", "Recover surplus")} · {money(s.excess)}
                        </button>
                        <label>
                            {t("Loại tài sản trong hợp đồng", "Asset held by contract")}
                            <select
                                value={kind}
                                onChange={(e) => {
                                    setKind(e.target.value);
                                    setAsset("");
                                    setUnits("");
                                    setId("");
                                }}
                            >
                                {["ERC-20", "ERC-721", "ERC-1155"].map((k) => (
                                    <option key={k}>{k}</option>
                                ))}
                            </select>
                        </label>
                        <p>
                            {kind === "ERC-20"
                                ? t(
                                      "rescueERC20 dùng số nguyên theo đơn vị nhỏ nhất. Ví dụ 1 token có 6 chữ số thập phân thì nhập 1000000.",
                                      "rescueERC20 uses raw units. For 1 token with 6 decimals enter 1000000.",
                                  )
                                : kind === "ERC-721"
                                  ? t(
                                        "rescueERC721 chuyển một NFT theo ID, kể cả ID 0.",
                                        "rescueERC721 transfers one NFT by ID, including ID 0.",
                                    )
                                  : t(
                                        "rescueERC1155 chuyển số bản của một ID. Ví dụ ID 42, số lượng 3.",
                                        "rescueERC1155 transfers copies of one ID. Example ID 42, quantity 3.",
                                    )}
                        </p>
                        <label>
                            {t("Hợp đồng tài sản", "Asset contract")}
                            <textarea
                                rows={2}
                                spellCheck={false}
                                placeholder="0x"
                                value={asset}
                                onChange={(e) => setAsset(e.target.value.trim())}
                            />
                        </label>
                        {asset && !token && <p role="alert">{t("Địa chỉ không hợp lệ.", "Invalid address.")}</p>}
                        {kind !== "ERC-20" && (
                            <label>
                                NFT ID
                                <input
                                    inputMode="numeric"
                                    value={id}
                                    onChange={(e) => setId(e.target.value.trim())}
                                />
                            </label>
                        )}
                        {kind !== "ERC-721" && (
                            <label>
                                {kind === "ERC-20"
                                    ? t("Số lượng theo đơn vị nhỏ nhất", "Raw amount")
                                    : t("Số lượng", "Quantity")}
                                <input
                                    inputMode="numeric"
                                    value={units}
                                    onChange={(e) => setUnits(e.target.value.trim())}
                                />
                            </label>
                        )}
                        <button disabled={!canRecover} onClick={recover}>
                            {t("Thu hồi về quỹ", "Recover to treasury")} · {kind}
                        </button>
                    </fieldset>
                    {notice("rescueERC20", "rescueERC721", "rescueERC1155", "rescueExcessOKB")}
                </details>
                <details>
                    <summary>{t("Tạm dừng và mở lại", "Pause and resume")}</summary>
                    <fieldset disabled={locked}>
                        <p>
                            {t(
                                "Dừng gửi lô, đăng ký, đổi và gỡ khóa Quantum. Vẫn được rút phí và quản trị. Mở lại để tiếp tục dịch vụ.",
                                "Pauses sends and Quantum key changes. Withdrawals and administration remain available. Resume to restore service.",
                            )}
                        </p>
                        <button
                            onClick={() =>
                                write(
                                    { method: "setPaused", paused: !s.paused },
                                    s.paused
                                        ? t("Cho phép gửi lại", "Resume distribution")
                                        : t("Tạm dừng phân phối", "Pause distribution"),
                                )
                            }
                        >
                            {s.paused
                                ? t("Mở lại dịch vụ", "Resume service")
                                : t("Tạm dừng khẩn cấp", "Emergency pause")}
                        </button>
                    </fieldset>
                    {notice("setPaused")}
                </details>
                <details>
                    <summary>{t("Chuyển quyền quản trị", "Transfer ownership")}</summary>
                    <fieldset disabled={locked}>
                        <p>
                            {t(
                                "Bước 1. Chủ hiện tại đề cử ví mới. Bước 2. Ví đó kết nối và gọi acceptOwnership. Bạn giữ quyền cho đến khi họ chấp nhận. Hợp đồng không cho phép từ bỏ quyền bằng renounceOwnership.",
                                "Step 1. Nominate a new wallet. Step 2. That wallet connects and calls acceptOwnership. You keep control until acceptance. The contract disables renounceOwnership.",
                            )}
                        </p>
                        {s.pending !== zeroAddress && (
                            <>
                                <ExplorerLink
                                    label={t("Đang chờ nhận", "Pending owner")}
                                    value={s.pending}
                                    lang={lang}
                                />
                                <button
                                    onClick={() =>
                                        write(
                                            { method: "transferOwnership", target: zeroAddress },
                                            t("Hủy đề cử", "Cancel nomination") + " · " + s.pending,
                                        )
                                    }
                                >
                                    {t("Hủy đề cử đang chờ", "Cancel pending transfer")}
                                </button>
                            </>
                        )}
                        <label>
                            {t("Ví chủ mới", "New owner")}
                            <textarea
                                rows={2}
                                spellCheck={false}
                                placeholder="0x"
                                value={successor}
                                onChange={(e) => setSuccessor(e.target.value.trim())}
                            />
                        </label>
                        {successor && !next && (
                            <p role="alert">{t("Địa chỉ không hợp lệ.", "Invalid address.")}</p>
                        )}
                        <button
                            disabled={
                                !next || [s.owner, s.pending].some((a) => a.toLowerCase() === next?.toLowerCase())
                            }
                            onClick={() =>
                                next &&
                                write(
                                    { method: "transferOwnership", target: next },
                                    t("Đề cử chủ mới", "Nominate owner") + " · " + next,
                                )
                            }
                        >
                            {s.pending === zeroAddress
                                ? t("Đề cử chủ mới", "Nominate owner")
                                : t("Thay đề cử", "Replace nomination")}
                        </button>
                    </fieldset>
                    {notice("transferOwnership")}
                </details>
                <details className={styles.methods}>
                    <summary>{t("Hàm hợp đồng", "Contract methods")}</summary>
                    <code>
                        rescueERC20 · rescueERC721 · rescueERC1155 · rescueExcessOKB · setPaused ·
                        transferOwnership
                    </code>
                </details>
            </section>
        </section>
    );
}
