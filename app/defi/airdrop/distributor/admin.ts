import { isAddress, zeroAddress, parseEther, maxUint256, encodeFunctionData, type Address, type Hex } from "viem";
import type { abi as multiAbi } from "./multiAbi";

export function validTarget(text: string, contract: Address): Address | undefined {
    const a = text.trim();
    return isAddress(a) && a !== zeroAddress && a.toLowerCase() !== contract.toLowerCase() ? a : undefined;
}
export function parseOKB(input: string) {
    const text = input.trim().replace(",", ".");
    if (!/^\d{1,60}(?:\.\d{1,18})?$/.test(text)) return undefined;
    const value = parseEther(text);
    return value <= maxUint256 ? value : undefined;
}
export function parseRaw(input: string) {
    if (!/^\d{1,78}$/.test(input)) return undefined;
    const value = BigInt(input);
    return value <= maxUint256 ? value : undefined;
}
export type AdminAction =
    | { method: "setFees"; enabled: boolean; standard: bigint; quantum: bigint }
    | { method: "withdrawFees"; amount: bigint }
    | { method: "setTreasury" | "transferOwnership"; target: Address }
    | { method: "acceptOwnership" | "rescueExcessOKB" }
    | { method: "setPaused"; paused: boolean }
    | { method: "setExempt"; target: Address; exempt: boolean }
    | { method: "rescueERC20"; token: Address; amount: bigint }
    | { method: "rescueERC721"; token: Address; id: bigint }
    | { method: "rescueERC1155"; token: Address; id: bigint; amount: bigint };

export function adminData(abi: typeof multiAbi, action: AdminAction): Hex {
    const functionName = action.method;
    switch (action.method) {
        case "setFees":
            return encodeFunctionData({
                abi,
                functionName: action.method,
                args: [action.enabled, action.standard, action.quantum],
            });
        case "withdrawFees":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.amount] });
        case "setTreasury":
        case "transferOwnership":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.target] });
        case "acceptOwnership":
        case "rescueExcessOKB":
            return encodeFunctionData({ abi, functionName: action.method });
        case "setPaused":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.paused] });
        case "setExempt":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.target, action.exempt] });
        case "rescueERC20":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.token, action.amount] });
        case "rescueERC721":
            return encodeFunctionData({ abi, functionName: action.method, args: [action.token, action.id] });
        case "rescueERC1155":
            return encodeFunctionData({
                abi,
                functionName: action.method,
                args: [action.token, action.id, action.amount],
            });
        default:
            throw Error("Unsupported operation " + functionName);
    }
}
