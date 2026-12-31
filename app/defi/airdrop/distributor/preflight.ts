import { BaseError, ContractFunctionRevertedError, toFunctionSelector } from "viem";
import type { Batch } from "./multi";

export function pickRows(b: Batch, rows: number[]): Batch {
    const select = (values: bigint[]) => (values.length <= 1 ? values : rows.map((i) => values[i]));
    return { ...b, recipients: rows.map((i) => b.recipients[i]), amounts: select(b.amounts), ids: select(b.ids) };
}

// Only explicit reverts are diagnostic. Network, simulation limits and transient errors must propagate.
export async function diagnose(b: Batch, simulate: (part: Batch) => Promise<boolean>, limit = 35) {
    let calls = 0;
    const failures: number[] = [];
    let incomplete = false;
    async function visit(start: number, end: number): Promise<boolean> {
        if (calls >= limit) {
            incomplete = true;
            return false;
        }
        calls++;
        const part = pickRows(
            b,
            Array.from({ length: end - start }, (_, i) => start + i),
        );
        if (await simulate(part)) return true;
        if (end - start === 1) {
            failures.push(start);
            return false;
        }
        const mid = Math.floor((start + end) / 2);
        const left = await visit(start, mid);
        const right = await visit(mid, end);
        // A combination can fail even if each half succeeds.
        if (left && right) incomplete = true;
        return false;
    }
    const ok = await visit(0, b.recipients.length);
    return { ok, failures, incomplete, calls };
}

const globalErrors = [
    "WrongFee",
    "InvalidProof",
    "InvalidParameters",
    "EnforcedPause",
    "ReentrancyGuardReentrantCall",
];
const selectors = globalErrors.map((name) => toFunctionSelector(name + "()"));
export function rowRevert(error: unknown) {
    if (!(error instanceof BaseError)) return false;
    const decoded = error.walk((e) => e instanceof ContractFunctionRevertedError);
    if (decoded instanceof ContractFunctionRevertedError && decoded.data)
        return !globalErrors.includes(decoded.data.errorName);
    const raw = error.walk(
        (e) =>
            typeof e === "object" &&
            e !== null &&
            "data" in e &&
            typeof e.data === "string" &&
            /^0x[0-9a-f]+$/i.test(e.data),
    );
    const data = raw && "data" in raw && typeof raw.data === "string" ? raw.data : "";
    if (selectors.some((v) => data.startsWith(v))) return false;
    return !!error.walk(
        (e) =>
            e instanceof Error &&
            /execution reverted|VM Exception while processing transaction: revert/i.test(e.message),
    );
}
