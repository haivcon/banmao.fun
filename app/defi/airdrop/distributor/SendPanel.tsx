"use client";
import { verifyHoldings } from "./inventory";
import { translator } from "./locale";

import { useState, useRef, useEffect } from "react";
import { Checklist, Money, Receipt, Recipients, usd, type RecordLine } from "./Extras";
import { Steps, WalletAction, readableError } from "./TransferUI";
import { useAccount } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import {
    type Hex,
    type TransactionReceipt,
    parseAbi,
    encodeFunctionData,
    erc20Abi,
    erc721Abi,
    formatEther,
    formatUnits,
    zeroAddress,
    zeroHash,
    parseEventLogs,
    keccak256,
    concatHex,
} from "viem";
import type { SendResult } from "../components/airdropTypes";
import { abi } from "./multiAbi";
import {
    type Entry,
    type Kind,
    type Batch,
    prepare,
    parseRows,
    signBatch,
    totalOf,
    nativeValue,
    batchHash,
} from "./multi";
import { useDistributor, configured, distributor, explorer, message } from "./network";
import { diagnose, pickRows, rowRevert } from "./preflight";
import { QuantumControl, type LocalKey } from "./QuantumControl";
import { ExplorerLink } from "./ExplorerLink";
import {
    Coins,
    Wallet,
    Fuel,
    ReceiptText,
    Users,
    Layers,
    Plus,
    ArrowLeft,
    ShieldCheck,
    CircleCheck,
    CircleAlert,
    ScanLine,
    LoaderCircle,
} from "lucide-react";
import styles from "./distributor.module.css";

type Props = {
    price?: number;
    lang: string;
    kind: Kind;
    token: string;
    symbol: string;
    decimals: number;
    entries: Entry[];
    raw: string;
    topUp: string;
    quantum: boolean;
    baseUnitsOnly: boolean;
    blacklist: Set<string>;
    back: () => void;
    stepLabels: string[];
    newAirdrop: () => void;
    onBatch: (results: SendResult[], total: bigint, hash: Hex, verified: boolean) => void;
};
function rowMessage(error: unknown, vi: boolean) {
    const text = message(error);
    const line = text.match(/#(\d+)/)?.[1];
    const prefix = line ? (vi ? "Dòng " : "Row ") + line + " · " : "";
    const label = (vn: string, en: string) => prefix + (vi ? vn : en);
    if (text.includes("Duplicate "))
        return label(
            "Trùng địa chỉ hoặc mã NFT. Kiểm tra lại danh sách.",
            "Duplicate recipient or NFT ID. Review the list.",
        );
    if (text.includes("Invalid recipient"))
        return label(
            "Kiểm tra địa chỉ nhận. Không gửi về ví gửi, địa chỉ rỗng hoặc MultiSender.",
            "Check the recipient. Exclude your own wallet, the zero address and MultiSender.",
        );
    if (text.startsWith("CSV ·"))
        return label(
            "Số cột chưa đúng. Hãy xem định dạng mẫu bên trên ô nhập.",
            "Check the column count against the example above the input.",
        );
    if (text.startsWith("Invalid amount") || text.startsWith("Out of range"))
        return (
            label(
                "Kiểm tra số lượng và số chữ số thập phân. Mã NFT phải là số nguyên không âm.",
                "Check amounts and decimal places. NFT IDs must be whole numbers starting at zero.",
            ) +
            " · " +
            text.split(" · ").at(-1)
        );
    if (text === "Invalid asset address")
        return label("Kiểm tra lại địa chỉ hợp đồng tài sản.", "Check the asset contract address.");
    if (text === "Invalid batch size")
        return label("Thêm ít nhất một dòng người nhận hợp lệ.", "Enter at least one valid row.");
    return text;
}

function RecipientAddress({ address }: { address: string }) {
    return (
        <a
            className={styles.recipientLink}
            href={explorer + "/address/" + address}
            target="_blank"
            rel="noopener noreferrer"
        >
            <code>{address}</code>
        </a>
    );
}

export function SendPanel(props: Props) {
    const [size, setSize] = useState(200);
    const { address } = useAccount();
    const { kind, token, decimals, entries, raw, topUp, blacklist, lang } = props;
    let plan: Batch[];
    let rows: Entry[];
    let id: string;
    try {
        rows = kind === 0 ? entries : parseRows(kind, raw);
        const blocked = rows.find((r) => blacklist.has(r.address.toLowerCase()));
        if (blocked) throw Error(translator(lang)("Ví bị chặn", "Blocked address") + " · " + blocked.address);
        plan = prepare(kind, token, decimals, rows, topUp, size, address ?? zeroAddress, distributor);
        id = ["multi", distributor, address, keccak256(concatHex(plan.map(batchHash)))].join("-");
    } catch (e) {
        return (
            <section className={styles.box}>
                <Steps labels={props.stepLabels} step={1} />
                <strong>Smart Preflight</strong>
                <p role="alert">{rowMessage(e, lang === "vi")}</p>
                <button onClick={props.back}>{translator(lang)("Sửa danh sách", "Edit list")}</button>
            </section>
        );
    }
    return (
        <ReviewSession
            key={address ?? "offline"}
            {...props}
            entries={rows}
            plan={plan}
            storageKey={id}
            size={size}
            setSize={setSize}
        />
    );
}

type BatchRecord = RecordLine;
type Progress = {
    receipts?: BatchRecord[];
    approvals?: { hash: Hex; gas: string }[];
    reverted?: Hex;
    verified?: boolean;
    removed?: number[];
    index: number;
    pending?: Hex;
    last?: Hex;
};
function restore(key: string, length: number): Progress {
    try {
        const v = JSON.parse(sessionStorage.getItem(key) ?? "null");
        if (
            Number.isInteger(v?.index) &&
            v.index >= 0 &&
            v.index <= length &&
            (!v.removed || (Array.isArray(v.removed) && v.removed.every(Number.isSafeInteger)))
        )
            return v;
    } catch {}
    return { index: 0 };
}
type SessionProps = Props & { plan: Batch[]; storageKey: string; size: number; setSize: (n: number) => void };
function ReviewSession(props: SessionProps) {
    const [validity, setValidity] = useState(600);
    const [localKey, setLocalKey] = useState<LocalKey>();
    useEffect(
        () => () => {
            localKey?.seed.fill(0);
        },
        [localKey],
    );
    return (
        <Review
            key={props.storageKey}
            {...props}
            validity={validity}
            setValidity={setValidity}
            localKey={localKey}
            setLocalKey={setLocalKey}
        />
    );
}

function Review({
    price = 0,
    validity,
    setValidity,
    localKey,
    setLocalKey,
    kind,
    lang,
    plan,
    storageKey,
    entries,
    size,
    setSize,
    symbol,
    decimals,
    baseUnitsOnly,
    quantum,
    onBatch,
    back,
    stepLabels,
    newAirdrop,
}: SessionProps & {
    validity: number;
    setValidity: (n: number) => void;
    localKey?: LocalKey;
    setLocalKey: (key?: LocalKey) => void;
}) {
    const t = translator(lang);
    const network = useDistributor();
    const { client, address, connected, busy, error, run, submit, hash } = network;
    const [operation, setOperation] = useState<"approve" | "send" | "revoke">();
    const [choosingSize, setChoosingSize] = useState(false);
    const sizeTrigger = useRef<HTMLButtonElement>(null);
    const [progress, setProgress] = useState(() => restore(storageKey, plan.length));
    const [demo, setDemo] = useState("");
    const submittedAt = useRef<number>(0);
    const confirmed = useRef<bigint | undefined>(undefined);
    const save = (next: Progress) => {
        next = { removed: progress.removed, receipts: progress.receipts, approvals: progress.approvals, ...next };
        setProgress(next);
        try {
            sessionStorage.setItem(storageKey, JSON.stringify(next));
        } catch {}
    };
    const { index, pending, last } = progress;
    const done = index === plan.length;
    const removed = progress.removed ?? [];
    const sourceIndex = Math.min(index, plan.length - 1);
    const source = plan[sourceIndex];
    const keep = source.recipients.map((_, i) => i).filter((i) => !removed.includes(sourceIndex * size + i));
    const b = pickRows(source, keep.length ? keep : source.recipients.map((_, i) => i));
    const currentEntries = keep.map((i) => entries[sourceIndex * size + i]);
    const excludedHere = removed.filter((i) => i >= index * size && i < (index + 1) * size);
    const asset = b.asset;
    const nft = kind >= 2;
    const remaining = done ? 0n : plan.slice(index + 1).reduce((sum, x) => sum + totalOf(x), totalOf(b));
    const count = BigInt(b.recipients.length);
    const state = useQuery({
        queryKey: ["multisender-status", storageKey, index, quantum, removed, done],
        enabled: connected,
        retry: false,
        refetchInterval: nft && !done ? false : 15000,
        staleTime: 0,
        queryFn: async () => {
            const c = client!,
                account = address!;
            const height = await c.getBlockNumber({ cacheTime: 0 });
            const blockNumber = confirmed.current && confirmed.current > height ? confirmed.current : height;
            const read = { blockNumber, authorizationList: undefined };
            const token = { ...read, address: asset, abi: erc20Abi };
            const contract = { ...read, address: distributor, abi };
            const [fee, paused, balance, allowance, operator, valid, okb, pinned] = await Promise.all([
                c.readContract({ ...contract, functionName: "quote", args: [account, quantum, count] }),
                c.readContract({ ...contract, functionName: "paused" }),
                kind === 0 ? c.readContract({ ...token, functionName: "balanceOf", args: [account] }) : 0n,
                kind === 0
                    ? c.readContract({ ...token, functionName: "allowance", args: [account, distributor] })
                    : 0n,
                nft
                    ? c.readContract({
                          ...read,
                          address: asset,
                          abi: erc721Abi,
                          functionName: "isApprovedForAll",
                          args: [account, distributor],
                      })
                    : false,
                nft
                    ? c.readContract({
                          ...read,
                          address: asset,
                          abi: parseAbi(["function supportsInterface(bytes4) view returns (bool)"]),
                          functionName: "supportsInterface",
                          args: [kind === 2 ? "0x80ac58cd" : "0xd9b67a26"],
                      })
                    : true,
                c.getBalance({ address: account, blockNumber }),
                quantum
                    ? c.readContract({ ...contract, functionName: "quantumKeyHash", args: [account] })
                    : zeroHash,
            ]);
            if (!valid) throw Error(t("Sai chuẩn NFT", "NFT interface mismatch"));
            if (nft && !done && !pending)
                await verifyHoldings(
                    c,
                    account,
                    asset,
                    kind,
                    entries.slice(index * size).filter((_, i) => !removed.includes(index * size + i)),
                    blockNumber,
                );
            return { fee, paused, balance, allowance, operator, okb, pinned };
        },
    });
    const s = state.data;
    const approved = kind === 1 || (!!s && (nft ? s.operator : s.allowance >= remaining));
    const reset = kind === 0 && !!s?.allowance && !approved;
    const value = nativeValue(b, s?.fee ?? 0n);
    const warning = !configured
        ? t(
              "Chưa cấu hình MultiSender. Chỉ xem trước, không chuyển tài sản.",
              "Preview only. MultiSender is not configured.",
          )
        : !connected
          ? t("Kết nối ví trên X Layer (196).", "Connect on X Layer (196).")
          : state.error
            ? message(state.error)
            : !s
              ? t("Đang đọc phí và quyền…", "Checking fees and approvals…")
              : s.paused
                ? t("Đã tạm dừng", "Paused")
                : kind === 0 && s.balance < remaining
                  ? t("Không đủ token", "Insufficient tokens")
                  : s.okb <= value
                    ? t("Không đủ OKB cho giao dịch và gas", "Insufficient OKB for transfer and gas")
                    : "";
    const disabled = !keep.length || busy || !!pending || !!warning || done;
    const [personal, setPersonal] = useState(false);
    const waitingForFile = personal && !localKey && s?.pinned === zeroHash;
    const needsKey = !!s && quantum && (waitingForFile || (s.pinned !== zeroHash && s.pinned !== localKey?.hash));
    const preflight = useQuery({
        queryKey: [
            "multi-preflight",
            storageKey,
            index,
            removed,
            quantum,
            s?.fee.toString(),
            s?.pinned,
            localKey?.hash,
            approved,
            validity,
            done,
            connected,
        ],
        enabled:
            !!keep.length &&
            !!client &&
            !!address &&
            !!s &&
            !warning &&
            approved &&
            !done &&
            !pending &&
            !needsKey,
        retry: false,
        staleTime: 0,
        gcTime: 0,
        refetchOnWindowFocus: false,
        queryFn: async ({ signal }) => {
            if (!s || !client || !address) throw Error("Wallet");
            const block = await client.getBlock({ blockTag: "latest" });
            if (confirmed.current && block.number < confirmed.current)
                throw Error(t("RPC chưa cập nhật. Kiểm tra lại.", "RPC is behind. Retry."));
            const nonce = quantum
                ? await client.readContract({
                      address: distributor,
                      abi,
                      functionName: "nonces",
                      args: [address],
                      blockNumber: block.number,
                      authorizationList: undefined,
                  })
                : 0n;
            const deadline = quantum ? block.timestamp + BigInt(validity) : 0n;
            let gas: bigint | undefined;
            const diagnosis = await diagnose(b, async (part) => {
                signal.throwIfAborted();
                const fee = (s.fee / count) * BigInt(part.recipients.length);
                const proof = quantum
                    ? (await signBatch(part, distributor, address, nonce, deadline, fee, localKey?.seed)).proof
                    : "0x";
                try {
                    await client.simulateContract({
                        address: distributor,
                        account: address,
                        abi,
                        functionName: "sendBatch",
                        args: [part, fee, deadline, proof],
                        value: nativeValue(part, fee),
                        blockNumber: block.number,
                        authorizationList: undefined,
                    });
                    if (part.recipients.length === b.recipients.length) {
                        const data = encodeFunctionData({
                            abi,
                            functionName: "sendBatch",
                            args: [part, fee, deadline, proof],
                        });
                        gas = await Promise.all([
                            client.estimateGas({
                                account: address,
                                to: distributor,
                                data,
                                value: nativeValue(part, fee),
                            }),
                            client.getGasPrice(),
                        ])
                            .then(([units, price]) => units * price)
                            .catch(() => undefined);
                    }
                    return true;
                } catch (e) {
                    if (!rowRevert(e)) throw e;
                    return false;
                }
            });
            return { ...diagnosis, gas };
        },
    });
    const report = preflight.data;
    const estimate =
        report?.ok && !preflight.isFetching && !preflight.error && !warning && approved ? report.gas : undefined;
    const lowGas = !!s && estimate !== undefined && s.okb < value + estimate;
    const canSend =
        !lowGas && approved && !disabled && !needsKey && !preflight.isFetching && !preflight.error && report?.ok;
    const approve = (revoke = false) =>
        run(async () => {
            setOperation(revoke ? "revoke" : "approve");
            if (nft && !revoke) {
                const fresh = await state.refetch();
                if (fresh.error) throw fresh.error;
            }
            const data = nft
                ? encodeFunctionData({
                      abi: erc721Abi,
                      functionName: "setApprovalForAll",
                      args: [distributor, !revoke],
                  })
                : encodeFunctionData({
                      abi: erc20Abi,
                      functionName: "approve",
                      args: [distributor, reset || revoke ? 0n : remaining],
                  });
            const receipt = await submit(data, 0n, asset, (result) => {
                if (result !== "0x" && BigInt(result) !== 1n) throw Error("Approval rejected");
                return true;
            });
            if (receipt) {
                confirmed.current = receipt.blockNumber;
                if (!revoke && receipt.status === "success" && receipt.effectiveGasPrice != null) {
                    save({
                        ...progress,
                        approvals: [
                            ...(progress.approvals ?? []),
                            {
                                hash: receipt.transactionHash,
                                gas: String(receipt.gasUsed * receipt.effectiveGasPrice),
                            },
                        ],
                    });
                }
                const result = await state.refetch();
                if (result.error) throw result.error;
                if (
                    !revoke &&
                    !reset &&
                    !(nft ? result.data?.operator : (result.data?.allowance ?? 0n) >= remaining)
                )
                    throw Error(
                        t(
                            "Chưa đủ quyền. Kiểm tra số lượng đã duyệt trong ví.",
                            "Insufficient allowance. Check the approved amount in your wallet.",
                        ),
                    );
            }
        });
    const finish = (receipt: TransactionReceipt) => {
        if (receipt.status !== "success") {
            save({ index, last: receipt.transactionHash, reverted: receipt.transactionHash });
            throw Error(t("Giao dịch đã hoàn tác", "Transaction reverted"));
        }
        const sent = parseEventLogs({
            abi,
            eventName: "Sent",
            logs: receipt.logs.filter((l) => l.address.toLowerCase() === distributor.toLowerCase()),
        });
        const matched = sent.find(
            ({ args }) =>
                args.sender.toLowerCase() === address?.toLowerCase() &&
                args.asset.toLowerCase() === asset.toLowerCase() &&
                args.kind === kind &&
                args.count === count &&
                args.total === totalOf(b),
        );
        if (!matched) throw Error("Unexpected receipt");
        confirmed.current = receipt.blockNumber;
        const verified = parseEventLogs({
            abi,
            eventName: "QuantumVerified",
            logs: receipt.logs.filter((l) => l.address.toLowerCase() === distributor.toLowerCase()),
        }).some(
            ({ args }) =>
                matched.args.sender === args.sender &&
                args.digest === matched.args.proofDigest &&
                args.digest !== zeroHash,
        );
        const event = matched;
        const receipts = [...(progress.receipts ?? [])];
        receipts[index] = {
            hash: receipt.transactionHash,
            fee: String(event.args.fee),
            time: Date.now(),
            elapsed: submittedAt.current ? Date.now() - submittedAt.current : undefined,
            gas: receipt.effectiveGasPrice == null ? "" : String(receipt.gasUsed * receipt.effectiveGasPrice),
            verified,
        };
        save({ index: index + 1, last: receipt.transactionHash, verified, receipts });
        onBatch(
            currentEntries.map((e) => ({
                address: e.address,
                amount: e.id === undefined ? e.amount : e.amount + " #" + e.id,
                success: true,
                txHash: receipt.transactionHash,
            })),
            totalOf(b),
            receipt.transactionHash,
            verified,
        );
    };
    const send = () =>
        run(async () => {
            if (!client || !address || !s || !canSend) return;
            setOperation("send");
            const latest = await state.refetch();
            if (latest.error) throw latest.error;
            if (latest.data?.fee !== s.fee || latest.data?.pinned !== s.pinned)
                throw Error(t("Phí hoặc khóa đã đổi. Kiểm tra lại.", "Fee or key changed. Review again."));
            let proof: Hex = "0x",
                deadline = 0n;
            if (quantum) {
                const nonce = await client.readContract({
                    address: distributor,
                    abi,
                    functionName: "nonces",
                    args: [address],
                    authorizationList: undefined,
                });
                deadline = (await client.getBlock()).timestamp + BigInt(validity);
                proof = (await signBatch(b, distributor, address, nonce, deadline, s.fee, localKey?.seed)).proof;
            }
            const data = encodeFunctionData({ abi, functionName: "sendBatch", args: [b, s.fee, deadline, proof] });
            const receipt = await submit(data, value, distributor, undefined, (tx) => {
                submittedAt.current = Date.now();
                save({ index, pending: tx, last });
            });
            if (receipt) finish(receipt);
        });
    const tx = pending ?? hash ?? last;
    const records = progress.receipts ?? [];
    const complete =
        done &&
        records.length === plan.length &&
        plan.every((_, i) => {
            const r = records[i];
            return r && /^\d+$/.test(r.gas) && /^\d+$/.test(r.fee);
        });
    const distinct = new Set(b.recipients.map((a) => a.toLowerCase())).size;
    const simReady = !pending && !warning && !preflight.isFetching && !preflight.error && approved && !needsKey;
    const checks: [string, boolean | undefined][] = [
        ["X Layer · 196", connected],
        [t("Địa chỉ hợp lệ", "Valid addresses"), true],
        [t("Không trùng lượt chuyển", "No duplicate transfers"), true],
        [
            t("Số dư OKB gồm gas", "OKB including gas"),
            !s ? undefined : s.okb <= value || lowGas ? false : estimate === undefined ? undefined : true,
        ],
        [t("Mô phỏng cả lô", "Batch simulation"), simReady ? report?.ok : undefined],
    ];
    if (kind === 0)
        checks.splice(3, 0, [t("Số dư token", "Token balance"), s ? s.balance >= remaining : undefined]);
    if (kind !== 1) checks.splice(-1, 0, [t("Quyền chuyển", "Transfer approval"), s ? approved : undefined]);
    if (quantum) checks.splice(-1, 0, [t("Khóa ký Quantum", "Quantum signing key"), s ? !needsKey : undefined]);
    const actionText = pending
        ? t("Đang chờ xác nhận", "Pending confirmation")
        : busy && operation === "send"
          ? t("Đang gửi…", "Sending…")
          : s && kind === 0 && s.balance < remaining
            ? t("Không đủ", "Insufficient") + " " + symbol
            : (s && s.okb <= value) || lowGas
              ? t("Không đủ OKB", "Insufficient OKB")
              : needsKey
                ? t("Cần mở khóa Quantum", "Unlock Quantum first")
                : preflight.isFetching
                  ? t("Đang kiểm tra…", "Checking…")
                  : report?.ok === false
                    ? t("Kiểm tra lại lô", "Review batch")
                    : t("Gửi đến ", "Send to ") + distinct + t(" ví", distinct === 1 ? " wallet" : " wallets");
    function exportResults() {
        const lines = entries.map((e, i) => {
            const r = records[Math.floor(i / size)];
            return [
                e.address,
                e.id ?? "",
                e.amount,
                removed.includes(i)
                    ? "Excluded"
                    : Math.floor(i / size) < index
                      ? "Sent"
                      : Math.floor(i / size) === index && progress.reverted
                        ? "Reverted"
                        : "Unconfirmed",
                removed.includes(i)
                    ? ""
                    : (r?.hash ?? (Math.floor(i / size) === index ? (progress.reverted ?? pending ?? "") : "")),
                kind === 1 ? "OKB" : asset,
                address ?? "",
                Math.floor(i / size) + 1,
            ].join(",");
        });
        const url = URL.createObjectURL(
            new Blob([["Address,TokenID,Amount,Status,TxHash,Asset,Sender,Batch", ...lines].join("\r\n")], {
                type: "text/csv;charset=utf-8",
            }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = "banmao-" + last + ".csv";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    const status = pending
        ? "waiting"
        : warning || needsKey || !approved
          ? "waiting"
          : preflight.isFetching
            ? "checking"
            : preflight.error || report?.ok === false
              ? "failed"
              : report?.ok
                ? "passed"
                : "waiting";
    const StatusIcon =
        status === "passed"
            ? CircleCheck
            : status === "failed"
              ? CircleAlert
              : status === "checking"
                ? LoaderCircle
                : ScanLine;
    return (
        <section className={styles.box + " " + styles.review}>
            <Steps labels={stepLabels} step={done ? 3 : pending || (busy && operation === "send") ? 2 : 1} />
            <div className={styles.row}>
                <button className={styles.returnButton} disabled={busy||!!pending} onClick={back}>
                    <ArrowLeft size={19} aria-hidden/>{t("Quay lại", "Back")}
                </button>
                <strong>
                    {done ? t("Đã gửi xong", "Sent") : t("Xác nhận gửi", "Review transfer")} · {symbol}
                </strong>
                {!index && !pending && !removed.length && (
                    <button
                        type="button"
                        className={styles.sizeTrigger}
                        ref={sizeTrigger}
                        disabled={busy}
                        aria-expanded={choosingSize}
                        aria-controls="airdrop-batch-options"
                        aria-label={t("Kích thước lô", "Batch size") + " · " + size}
                        onClick={() => setChoosingSize(!choosingSize)}
                    >
                        <Layers size={16} aria-hidden /> {size} / {t("lô", "batch")}
                    </button>
                )}
            </div>
            {!index && !pending && !removed.length && (
                <div
                    id="airdrop-batch-options"
                    hidden={!choosingSize}
                    className={styles.batchChoices}
                    onKeyDown={(e) => {
                        if (e.key === "Escape") {
                            setChoosingSize(false);
                            sizeTrigger.current?.focus();
                        }
                    }}
                >
                    <div className={styles.row}>
                        <b>{t("Lượt chuyển mỗi lô", "Transfers per batch")}</b>
                        <span>
                            {entries.length} {t("lượt chuyển", "transfers")} · {plan.length} {t("lô", "batches")}
                        </span>
                    </div>
                    <div className={styles.options} role="group" aria-label={t("Kích thước lô", "Batch size")}>
                        {[200, 150, 100, 50, 25, 10, 5, 1].map((n) => (
                            <button
                                type="button"
                                key={n}
                                disabled={busy}
                                aria-pressed={size === n}
                                onClick={() => {
                                    setChoosingSize(false);
                                    sizeTrigger.current?.focus();
                                    setSize(n);
                                }}
                            >
                                {n}
                            </button>
                        ))}
                    </div>
                    <p>
                        {t(
                            "Mỗi lô cần một giao dịch gửi. Chọn lô nhỏ hơn nếu ví báo vượt giới hạn gas.",
                            "Each batch requires a send transaction. Reduce the size if your wallet reports a gas limit.",
                        )}
                    </p>
                </div>
            )}
            <div className={styles.references}>
                {kind !== 1 && (
                    <ExplorerLink
                        lang={lang}
                        value={asset}
                        token
                        label={kind === 0 ? t("Token gửi", "Token") : t("Bộ sưu tập", "Collection")}
                    />
                )}
                {configured && <ExplorerLink lang={lang} value={distributor} label="MultiSender" />}
            </div>
            {done && !complete && (
                <div className={styles.success} role="status">
                    <CircleCheck size={28} />
                    <strong>
                        {entries.length - removed.length} {t("lượt đã gửi", "sent")}
                    </strong>
                    <small>
                        {t(
                            "Thiếu dữ liệu phí. Xem giao dịch để đối chiếu.",
                            "Incomplete fee data. Check the transaction.",
                        )}
                    </small>
                </div>
            )}
            {complete && (
                <Receipt
                    records={records}
                    count={entries.length - removed.length}
                    lang={lang}
                    symbol={symbol}
                    approvals={progress.approvals ?? []}
                    owner={address}
                    asset={kind === 1 ? "" : asset}
                    excluded={removed.length}
                    batches={plan.map((x, j) =>
                        x.recipients.flatMap((a, i) =>
                            removed.includes(j * size + i) ? [] : [{ ...entries[j * size + i], address: a }],
                        ),
                    )}
                    topUp={plan.reduce(
                        (sum, x, j) =>
                            sum +
                            x.gasPerRecipient *
                                BigInt(x.recipients.filter((_, i) => !removed.includes(j * size + i)).length),
                        0n,
                    )}
                    csv={exportResults}
                    total={formatUnits(
                        plan.reduce(
                            (sum, x, j) =>
                                sum +
                                totalOf(
                                    pickRows(
                                        x,
                                        x.recipients
                                            .map((_, i) => i)
                                            .filter((i) => !removed.includes(j * size + i)),
                                    ),
                                ),
                            0n,
                        ),
                        decimals,
                    )}
                />
            )}
            {!complete && last && progress.verified && (
                <div className={styles.badge} data-ok="true">
                    <ShieldCheck size={17} />
                    Quantum · ML-DSA-65 · {t("Lô cuối", "Last batch")}
                </div>
            )}
            {!done && (index > 0 || progress.reverted) && (
                <div className={styles.receiptTools} role="status">
                    <strong>
                        {progress.reverted
                            ? t("Lô vừa gửi đã hoàn tác", "Batch reverted")
                            : t("Đã gửi một phần", "Partially sent")}
                    </strong>
                    <span>
                        {t("Đã xác nhận", "Confirmed")} ·{" "}
                        {entries.slice(0, index * size).filter((_, i) => !removed.includes(i)).length}/
                        {entries.length} {t("lượt", "transfers")}
                    </span>
                    {progress.reverted && (
                        <a target="_blank" rel="noreferrer" href={explorer + "/tx/" + progress.reverted}>
                            {t("Xem lô thất bại", "View failed batch")} ↗
                        </a>
                    )}
                    {records.map((r, j) => (
                        <a key={r.hash} href={explorer + "/tx/" + r.hash} target="_blank" rel="noreferrer">
                            ✓ {t("Lô", "Batch")} {j + 1} ↗
                        </a>
                    ))}
                    <button onClick={exportResults}>CSV</button>
                </div>
            )}
            {!done && plan.length > 1 && (
                <progress
                    className={styles.track}
                    max={plan.length}
                    value={index}
                    aria-label={t("Tiến độ gửi", "Send progress")}
                />
            )}
            {!done && plan.length > 1 && (
                <div>
                    {t("Đã gửi", "Sent")} {index}/{plan.length} ·{" "}
                    {formatUnits(
                        plan.reduce(
                            (v, x, j) =>
                                v +
                                totalOf(
                                    pickRows(
                                        x,
                                        x.recipients
                                            .map((_, i) => i)
                                            .filter((i) => !removed.includes(j * size + i)),
                                    ),
                                ),
                            0n,
                        ),
                        decimals,
                    )}{" "}
                    {symbol} · {entries.length - removed.length} {t("lượt chuyển", "transfers")}
                    {s && !done && (
                        <p>
                            {t("Phí còn lại theo báo giá hiện tại", "Remaining fees at current rate")} ·{" "}
                            {formatEther(
                                (s.fee / count) *
                                    BigInt(
                                        entries.length -
                                            index * size -
                                            removed.filter((i) => i >= index * size).length,
                                    ),
                            )}{" "}
                            OKB
                        </p>
                    )}
                    {index > 0 && !done && (
                        <p>
                            {t(
                                "Khi sửa danh sách, hãy loại các ví đã nhận để tránh gửi lại.",
                                "Remove completed rows before editing to avoid paying twice.",
                            )}
                        </p>
                    )}
                </div>
            )}
            {!done && (
                <>
                    <div className={styles.row}>
                        <strong>
                            {String(count)} {t("lượt chuyển", count === 1n ? "transfer" : "transfers")}
                            {plan.length > 1 && " · " + t("Lô", "Batch") + " " + (index + 1) + "/" + plan.length}
                        </strong>
                        <span className={styles.badge}>{quantum ? "Quantum · ML-DSA-65" : "Standard"}</span>
                    </div>
                    <div className={styles.grid + " " + styles.totals} data-native={kind === 1}>
                        <div>
                            <Coins size={15} aria-hidden /> {t("Gửi", "Send")}
                            <b>
                                {formatUnits(totalOf(b), decimals)} {symbol}
                            </b>
                        </div>
                        {kind !== 1 && (
                            <div>
                                <Fuel size={15} aria-hidden /> {t("OKB gửi kèm", "OKB top-up")}
                                <b>
                                    <Money value={count * b.gasPerRecipient} />
                                </b>
                                {b.gasPerRecipient > 0n && (
                                    <small>
                                        {formatEther(b.gasPerRecipient)} OKB × {String(count)}
                                    </small>
                                )}
                            </div>
                        )}
                        <div>
                            <ReceiptText size={15} aria-hidden /> {t("Phí dịch vụ", "Service fee")}
                            <b>{s ? <Money value={s.fee} /> : "—"}</b>
                        </div>
                        <div>
                            <Wallet size={15} aria-hidden />{" "}
                            {t("Tổng OKB chưa gồm gas", "Total OKB excluding gas")}
                            <b>{s ? <Money value={value} /> : "—"}</b>
                            <small>
                                {t("Ví sẽ báo phí mạng khi xác nhận.", "Your wallet will show network gas.")}
                            </small>
                        </div>
                    </div>
                    <div className={styles.estimate}>
                        <dl>
                            {b.amounts.length === 1 && count > 1n && (
                                <div>
                                    <dt>{t("Mỗi lượt", "Per transfer")}</dt>
                                    <dd>
                                        {formatUnits(b.amounts[0], decimals)} {symbol}
                                    </dd>
                                </div>
                            )}
                            <div>
                                <dt>{t("Gas thực thi ước tính", "Estimated execution gas")}</dt>
                                <dd>
                                    {estimate !== undefined ? (
                                        <Money value={estimate} />
                                    ) : !approved ? (
                                        t("Sau khi duyệt", "After approval")
                                    ) : (
                                        t("Xem trong ví", "See wallet")
                                    )}
                                </dd>
                            </div>
                            {estimate !== undefined && (
                                <div>
                                    <dt>{t("Tổng OKB ước tính cho lô", "Estimated batch cost")}</dt>
                                    <dd>
                                        <Money value={value + estimate} />
                                        {kind === 1 && s && (
                                            <small>
                                                {t("Dư dự kiến sau lô", "Estimated balance after batch")} ·{" "}
                                                {formatEther(s.okb - value - estimate)} OKB
                                            </small>
                                        )}
                                    </dd>
                                </div>
                            )}
                        </dl>
                        {estimate !== undefined && (
                            <small>
                                {t(
                                    "Chưa gồm phí dữ liệu riêng. Kiểm tra tổng cuối cùng trong ví.",
                                    "Excludes separate data charges. Check the final wallet quote.",
                                )}
                            </small>
                        )}
                    </div>
                    {s && (
                        <details className={styles.exact}>
                            <summary>{t("Số liệu chính xác", "Exact amounts")}</summary>
                            <p>
                                {t("OKB gửi kèm", "OKB top-up")} · {formatEther(count * b.gasPerRecipient)} OKB
                            </p>
                            <p>
                                {t("Phí dịch vụ", "Service fee")} · {formatEther(s.fee)} OKB
                            </p>
                            <p>
                                {t("Tổng chưa gồm gas", "Total before gas")} · {formatEther(value)} OKB{" "}
                                {usd(value, price)}
                            </p>
                            {estimate !== undefined && (
                                <>
                                    <p>Gas · {formatEther(estimate)} OKB</p>
                                    <p>
                                        {t("Tổng dự kiến", "Estimated total")} · {formatEther(value + estimate)}{" "}
                                        OKB {usd(value + estimate, price)}
                                    </p>
                                </>
                            )}
                        </details>
                    )}
                    <details className={styles.disclosure}>
                        <summary>
                            <Users size={17} aria-hidden />
                            <span>{t("Người nhận trong lô", "Batch recipients")}</span>
                            <small>{currentEntries.length}</small>
                            <Plus size={17} aria-hidden />
                        </summary>
                        <Recipients
                            rows={currentEntries}
                            lang={lang}
                            symbol={symbol}
                            failed={simReady ? (report?.failures ?? []) : []}
                        />
                    </details>
                    {kind === 0 && (
                        <p>
                            {baseUnitsOnly ? t("Số nguyên theo đơn vị nhỏ nhất.", "Raw units only.") : ""}{" "}
                            {t(
                                "Token có thuế có thể làm số nhận thực tế thấp hơn.",
                                "Transfer taxes can reduce the amount received.",
                            )}
                        </p>
                    )}
                    {nft && (
                        <p>
                            {t(
                                "Duyệt cho phép MultiSender chuyển toàn bộ bộ sưu tập. Có thể thu hồi sau khi gửi.",
                                "Approval covers the entire collection. You can revoke it after sending.",
                            )}
                        </p>
                    )}
                    {quantum && (
                        <>
                            <p>
                                {!s && configured
                                    ? t(
                                          "Kết nối ví trên X Layer để kiểm tra khóa Quantum.",
                                          "Connect on X Layer to check your Quantum key.",
                                      )
                                    : waitingForFile
                                      ? t(
                                            "Tạo hoặc mở khóa cá nhân trước khi gửi.",
                                            "Create or open your personal key to send.",
                                        )
                                      : needsKey
                                        ? t(
                                              "Mở tệp khóa đã liên kết để ký lô này.",
                                              "Unlock the pinned key to sign this batch.",
                                          )
                                        : s?.pinned && s.pinned !== zeroHash
                                          ? t(
                                                "Khóa đã liên kết đang mở và sẵn sàng ký.",
                                                "Pinned key unlocked and ready to sign.",
                                            )
                                          : localKey
                                            ? t("Sẽ ký bằng khóa cá nhân đang mở.", "Using key file.")
                                            : t(
                                                  "Ký từng lô bằng khóa tạm trên thiết bị.",
                                                  "Each batch is signed locally with a temporary key.",
                                              )}
                            </p>
                            <QuantumControl
                                personal={personal}
                                setPersonal={setPersonal}
                                network={{
                                    ...network,
                                    run: async (fn) => {
                                        setOperation(undefined);
                                        await run(fn);
                                    },
                                }}
                                pinned={s?.pinned ?? zeroHash}
                                current={localKey}
                                onKey={(key) => {
                                    setDemo("");
                                    setLocalKey(key);
                                }}
                                refresh={async (height) => {
                                    confirmed.current = height;
                                    await state.refetch();
                                }}
                                disabled={!!pending || !!state.error || !!(configured && (!s || !connected))}
                                validity={validity}
                                setValidity={setValidity}
                                lang={lang}
                            />
                        </>
                    )}
                    {!done && s && kind === 0 && (
                        <p>
                            {t("Số dư", "Balance")} · {formatUnits(s.balance, decimals)} {symbol} ·{" "}
                            {formatEther(s.okb)} OKB
                        </p>
                    )}
                    {warning && <p role="status">{readableError(warning, lang)}</p>}
                    {lowGas && (
                        <p role="alert">
                            {t(
                                "Số dư OKB thấp hơn tổng dự kiến của lô.",
                                "OKB balance is below the estimated batch cost.",
                            )}
                        </p>
                    )}
                    {reset && (
                        <p>
                            {t(
                                "Hạn mức cũ chưa đủ. Đặt về 0 trước khi duyệt hạn mức mới.",
                                "Reset the existing allowance to zero before approving a larger amount.",
                            )}
                        </p>
                    )}
                    {kind === 0 && !approved && (
                        <p>
                            {t("Hạn mức cần duyệt", "Required allowance")} · {formatUnits(remaining, decimals)}{" "}
                            {symbol}
                        </p>
                    )}
                    <div className={styles.preflight} data-state={status} aria-live="polite">
                        <div className={styles.row}>
                            <b>
                                <StatusIcon size={17} aria-hidden /> Smart Preflight ·{" "}
                                {checks.filter(([, ok]) => ok).length}/{checks.length}
                            </b>
                            <span>
                                {currentEntries.length}{" "}
                                {status === "passed"
                                    ? t(
                                          "dòng đã mô phỏng thành công",
                                          currentEntries.length === 1
                                              ? "row simulated successfully"
                                              : "rows simulated successfully",
                                      )
                                    : t(
                                          "dòng đã kiểm tra định dạng",
                                          currentEntries.length === 1
                                              ? "row checked for format"
                                              : "rows checked for format",
                                      )}
                            </span>
                        </div>
                        <Checklist checks={checks} />
                        {pending && (
                            <p>{t("Đang chờ xác nhận trên X Layer…", "Waiting for confirmation on X Layer…")}</p>
                        )}
                        {removed.length > 0 && (
                            <details>
                                <summary>
                                    {t("Đã loại", "Excluded")} · {removed.length}
                                </summary>
                                {removed.map((i) => (
                                    <p key={i}>
                                        #{i + 1} ·{" "}
                                        {entries[i] && <RecipientAddress address={entries[i].address} />} ·{" "}
                                        {entries[i]?.amount}{" "}
                                        {entries[i]?.id !== undefined ? "#" + entries[i].id : ""}
                                    </p>
                                ))}
                                {!!excludedHere.length && (
                                    <button
                                        disabled={busy || !!pending}
                                        onClick={() =>
                                            save({
                                                ...progress,
                                                removed: removed.filter((i) => !excludedHere.includes(i)),
                                            })
                                        }
                                    >
                                        {t(
                                            "Khôi phục dòng đã loại trong lô này",
                                            "Restore excluded rows in this batch",
                                        )}
                                    </button>
                                )}
                            </details>
                        )}
                        {!configured && (
                            <p>
                                {t(
                                    "Đã kiểm tra dữ liệu nhập. Mô phỏng cần hợp đồng trên X Layer.",
                                    "Input checked. On-chain simulation requires a configured contract.",
                                )}
                            </p>
                        )}
                        {!warning && !pending && (
                            <>
                                {!approved ? (
                                    <p>
                                        {t(
                                            "Tự mô phỏng sau khi duyệt.",
                                            "Simulation runs automatically after approval.",
                                        )}
                                    </p>
                                ) : waitingForFile ? (
                                    <p>
                                        {t(
                                            "Tạo hoặc mở khóa cá nhân trước khi gửi.",
                                            "Create or open your personal key to send.",
                                        )}
                                    </p>
                                ) : needsKey ? (
                                    <p>
                                        {t(
                                            "Mở tệp khóa đã liên kết để kiểm tra.",
                                            "Unlock the pinned key to check.",
                                        )}
                                    </p>
                                ) : preflight.isFetching ? (
                                    <p>{t("Đang mô phỏng trên X Layer…", "Simulating on X Layer…")}</p>
                                ) : preflight.error ? (
                                    <p role="alert">{readableError(message(preflight.error), lang)}</p>
                                ) : report?.ok ? null : (
                                    report && (
                                        <>
                                            <p role="alert">
                                                {t(
                                                    "Lô không qua mô phỏng. Kiểm tra quyền, số dư và quy định của token.",
                                                    "Batch simulation failed. Check permissions, balances and token rules.",
                                                )}
                                            </p>
                                            {report.incomplete && (
                                                <p>
                                                    {t(
                                                        "Chưa xác định hết nguyên nhân. Hãy thử lô nhỏ hơn.",
                                                        "Diagnosis incomplete. Try a smaller batch.",
                                                    )}
                                                </p>
                                            )}
                                            {report.failures.map((i) => (
                                                <p key={i}>
                                                    #{index * size + keep[i] + 1} ·{" "}
                                                    <RecipientAddress address={currentEntries[i].address} /> ·{" "}
                                                    {currentEntries[i].amount}{" "}
                                                    {currentEntries[i].id !== undefined
                                                        ? "#" + currentEntries[i].id
                                                        : ""}
                                                </p>
                                            ))}
                                            {!!report.failures.length && report.failures.length < keep.length && (
                                                <button
                                                    disabled={busy}
                                                    onClick={() => {
                                                        if (
                                                            window.confirm(
                                                                t(
                                                                    "Loại các dòng không qua mô phỏng khỏi lần gửi này và tính lại phí?",
                                                                    "Exclude these failed rows and recalculate fees?",
                                                                ),
                                                            )
                                                        )
                                                            save({
                                                                ...progress,
                                                                removed: [
                                                                    ...removed,
                                                                    ...report.failures.map(
                                                                        (i) => index * size + keep[i],
                                                                    ),
                                                                ],
                                                            });
                                                    }}
                                                >
                                                    {t(
                                                        "Loại dòng lỗi và kiểm tra lại",
                                                        "Exclude failed rows and recheck",
                                                    )}{" "}
                                                    ({report.failures.length})
                                                </button>
                                            )}
                                        </>
                                    )
                                )}
                                {approved && !needsKey && !preflight.isFetching && (
                                    <button disabled={busy} onClick={() => void preflight.refetch()}>
                                        {t("Kiểm tra lại", "Recheck")}
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                    <WalletAction lang={lang} />
                    {(!configured || connected) && (
                        <div className={styles.actions}>
                            {kind !== 1 && approved && (
                                <span className={styles.approved} role="status">
                                    {t("✓ Đã duyệt", "✓ Approved")}
                                </span>
                            )}
                            {kind !== 1 && !approved && (
                                <button className={styles.primary} disabled={disabled} onClick={() => approve()}>
                                    {busy && operation === "approve"
                                        ? t("Đang chờ duyệt…", "Awaiting approval…")
                                        : reset
                                          ? t("Đặt hạn mức về 0", "Reset allowance")
                                          : t("Phê duyệt", "Approve") +
                                            (kind === 0 && s
                                                ? " " + formatUnits(remaining, decimals) + " " + symbol
                                                : "")}
                                </button>
                            )}
                            <button
                                data-action="send"
                                className={approved ? styles.primary : ""}
                                disabled={!canSend}
                                onClick={send}
                            >
                                {actionText}
                            </button>
                        </div>
                    )}
                    {pending && (
                        <button
                            disabled={busy || !connected}
                            onClick={() =>
                                run(async () => finish(await client!.getTransactionReceipt({ hash: pending })))
                            }
                        >
                            {t("Kiểm tra giao dịch đang chờ", "Check pending transaction")}
                        </button>
                    )}
                    {!configured && quantum && (
                        <button
                            disabled={busy}
                            onClick={() =>
                                run(async () =>
                                    setDemo(
                                        (
                                            await signBatch(
                                                b,
                                                zeroAddress,
                                                address ?? zeroAddress,
                                                0n,
                                                0n,
                                                0n,
                                                localKey?.seed,
                                            )
                                        ).digest,
                                    ),
                                )
                            }
                        >
                            {demo ? "✓ ML-DSA-65 · " + demo : t("Thử ký cục bộ", "Test local signature")}
                        </button>
                    )}
                </>
            )}
            {s && (nft ? s.operator : kind === 0 && s.allowance > 0n) && (
                <details className={styles.quickStats}>
                    <summary>{t("Quản lý quyền", "Manage approval")}</summary>
                    <button disabled={busy || !!pending || !connected} onClick={() => approve(true)}>
                        {t("Thu hồi quyền", "Revoke approval")}{" "}
                        {kind === 0 && s && " · " + formatUnits(s.allowance, decimals) + " " + symbol}
                    </button>
                </details>
            )}
            {tx && (!done || tx !== last) && (
                <ExplorerLink value={tx} label={t("Giao dịch", "Transaction")} lang={lang} tx />
            )}
            {!done && last && last !== tx && (
                <ExplorerLink value={last} label={t("Lô đã gửi", "Sent batch")} lang={lang} tx />
            )}
            {error && <p role="alert">{readableError(error, lang)}</p>}
            {done && (
                <>
                    {!complete && (
                        <div className={styles.actions}>
                            {last && (
                                <a target="_blank" rel="noreferrer" href={explorer + "/tx/" + last}>
                                    {t("Xem giao dịch", "View transaction")}
                                </a>
                            )}
                            <button disabled={busy} onClick={exportResults}>
                                {t("Tải kết quả CSV", "Download CSV")}
                            </button>
                        </div>
                    )}
                    <button className={styles.primary} disabled={busy} onClick={newAirdrop}>
                        {t("Tạo airdrop mới", "New airdrop")}
                    </button>
                </>
            )}
            {done && (
                <button
                    disabled={busy}
                    onClick={() => {
                        if (window.confirm(t("Gửi lại danh sách đã hoàn tất?", "Prepare the same list again?")))
                            save({ index: 0, removed: [], receipts: [], approvals: [] });
                    }}
                >
                    {t("Chuẩn bị gửi lại", "Prepare again")}
                </button>
            )}
        </section>
    );
}
