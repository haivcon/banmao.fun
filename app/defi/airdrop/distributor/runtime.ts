import { keccak256, type Hex } from "viem";

// Solidity 0.8.30: IPFS sha2-256 multihash, solc version, 51-byte CBOR length.
// Never trust a length supplied by the RPC to decide how much code to ignore.
const metadata = /^a2646970667358221220[0-9a-f]{64}64736f6c634300081e0033$/i;
const trailerChars = (51 + 2) * 2;

export function executableBytecode(code: Hex): Hex | undefined {
    if (code.length <= 2 + trailerChars || code.length % 2 !== 0 || !/^0x[0-9a-fA-F]+$/.test(code))
        return undefined;
    if (!metadata.test(code.slice(-trailerChars))) return undefined;
    return code.slice(0, -trailerChars) as Hex;
}

export function matchesRuntime(code: Hex | undefined, runtimeHash: Hex, executableHash: Hex): boolean {
    if (!code) return false;
    if (keccak256(code) === runtimeHash) return true;
    const body = executableBytecode(code);
    return !!body && keccak256(body) === executableHash;
}
