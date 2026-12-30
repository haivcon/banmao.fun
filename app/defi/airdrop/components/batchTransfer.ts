import { parseEventLogs, parseUnits, type Address, type TransactionReceipt } from "viem";
import { AIRDROP_CONTRACT, BATCH_ABI, type RecipientEntry, type SendResult } from "./airdropTypes";

function batchRequest(account: Address, token: Address, entries: RecipientEntry[], decimals: number, equal: boolean) {
    const base = { address: AIRDROP_CONTRACT, abi: BATCH_ABI, account } as const;
    const recipients = entries.map(e => e.address as Address);
    const amounts = entries.map(e => parseUnits(e.amount || "0", decimals));
    return equal && amounts.every(amount => amount === amounts[0])
        ? { ...base, functionName: "batchTransferEqual", args: [token, recipients, amounts[0]] } as const
        : { ...base, functionName: "batchTransfer", args: [token, recipients, amounts] } as const;
}

// Split only before signing. A revert (e.g. insufficient allowance) must surface unchanged.
export async function prepareBatch(options: {
    account: Address;
    token: Address;
    entries: RecipientEntry[];
    decimals: number;
    equal: boolean;
    blockGasLimit: bigint;
    estimate: (request: ReturnType<typeof batchRequest>) => Promise<bigint>;
}) {
    const { account, token, decimals, equal, blockGasLimit, estimate } = options;
    let batch = options.entries;
    while (batch.length) {
        const request = batchRequest(account, token, batch, decimals, equal);
        try {
            const estimated = await estimate(request);
            const gas = (estimated * 125n + 99n) / 100n;
            if (gas <= blockGasLimit) return { batch, request: { ...request, gas } };
            if (batch.length === 1) throw new Error("Gas required exceeds block gas limit");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (batch.length === 1 || !/gas required exceeds|exceeds (?:the )?(?:block|transaction) gas limit|gas (?:limit )?exceeds.*cap|out of gas/i.test(message)) {
                throw error;
            }
        }
        batch = batch.slice(0, Math.ceil(batch.length / 2));
    }
    throw new Error("Empty batch");
}

export function batchResults(
    receipt: TransactionReceipt, batch: RecipientEntry[], account: Address, token: Address,
    decimals: number, t: (key: string) => string,
): SendResult[] {
    const txHash = receipt.transactionHash;
    if (receipt.status === "reverted") {
        return batch.map(e => ({ ...e, txHash, success: false, error: t("errReverted") }));
    }
    // A mined replacement can be a cancellation. Require the actual airdrop event.
    const logs = parseEventLogs({
        abi: BATCH_ABI,
        logs: receipt.logs.filter(log => log.address.toLowerCase() === AIRDROP_CONTRACT.toLowerCase()),
    });
    const skipped = new Set<string>();
    let confirmedCount: bigint | undefined;
    let confirmedAmount: bigint | undefined;
    for (const log of logs) {
        if (log.args.sender.toLowerCase() !== account.toLowerCase()) continue;
        if (log.eventName === "TransferSkipped") {
            skipped.add(log.args.recipient.toLowerCase());
        } else if (log.args.token.toLowerCase() === token.toLowerCase()) {
            confirmedCount = log.args.recipientCount;
            confirmedAmount = log.args.totalAmount;
        }
    }
    const sent = batch.filter(e => !skipped.has(e.address.toLowerCase()));
    const amount = sent.reduce((sum, e) => sum + parseUnits(e.amount || "0", decimals), 0n);
    if (confirmedCount !== BigInt(sent.length) || confirmedAmount !== amount) {
        return unconfirmedResults(batch, txHash, t);
    }
    return batch.map(e => skipped.has(e.address.toLowerCase())
        ? { ...e, txHash, success: false, error: t("transferSkipped") }
        : { ...e, txHash, success: true });
}

export function unconfirmedResults(entries: RecipientEntry[], txHash: string, t: (key: string) => string): SendResult[] {
    return entries.map(e => ({ ...e, txHash, success: false, unconfirmed: true, error: t("txUnconfirmed") }));
}
