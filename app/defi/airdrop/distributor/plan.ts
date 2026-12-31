import {
    type Address,
    type Hex,
    encodeAbiParameters,
    getAddress,
    isAddress,
    keccak256,
    maxUint256,
    parseAbiParameters,
    parseUnits,
    stringToHex,
    zeroAddress,
    zeroHash,
    toHex,
    hexToBytes,
} from "viem";

export const chainId = 196;
export const domain = keccak256(stringToHex("BanmaoDistributor.v2"));
export type Chunk = { recipients: Address[]; amounts: bigint[]; next: Hex; root: Hex };
export type Manifest = {
    sender: Address;
    token: Address;
    contract: Address;
    id: Hex;
    deadline: bigint;
    count: number;
    budget: bigint;
    unitFee: bigint;
    quantum: boolean;
    flexible: boolean;
    root: Hex;
};
export type Campaign = Manifest & { pk: Hex; signature: Hex; chunks: Chunk[] };

export function makeChunks(
    sender: Address,
    token: Address,
    contract: Address,
    decimals: number,
    entries: readonly { address: string; amount: string }[],
    size: number,
) {
    if (
        !Number.isInteger(size) ||
        size < 1 ||
        size > 200 ||
        !entries.length ||
        !Number.isInteger(decimals) ||
        decimals < 0 ||
        decimals > 255 ||
        !isAddress(token) ||
        token === zeroAddress
    )
        throw Error("Invalid token or batch size");
    const seen = new Set([sender.toLowerCase(), contract.toLowerCase(), zeroAddress]);
    let budget = 0n;
    const chunks: Chunk[] = [];
    for (let i = 0; i < entries.length; i++) {
        const { address, amount } = entries[i];
        if (!isAddress(address) || seen.has(address.toLowerCase()))
            throw Error("Invalid or repeated recipient #" + (i + 1));
        seen.add(address.toLowerCase());
        if (!/^\d+(\.\d+)?$/.test(amount) || (amount.split(".")[1]?.length ?? 0) > decimals)
            throw Error("Invalid precision #" + (i + 1));
        const value = parseUnits(amount, decimals);
        budget += value;
        if (!value || budget > maxUint256) throw Error("Invalid total or zero transfer");
        if (i % size === 0) chunks.push({ recipients: [], amounts: [], next: zeroHash, root: zeroHash });
        const part = chunks[chunks.length - 1];
        part.recipients.push(getAddress(address));
        part.amounts.push(value);
    }
    let root: Hex = zeroHash;
    for (let i = chunks.length - 1; i >= 0; i--) {
        const part = chunks[i];
        part.next = root;
        root = keccak256(
            encodeAbiParameters(parseAbiParameters("address[], uint256[], bytes32"), [
                part.recipients,
                part.amounts,
                part.next,
            ]),
        );
        part.root = root;
    }
    return { chunks, root, budget, count: entries.length };
}

export function digest(m: Manifest) {
    return keccak256(
        encodeAbiParameters(
            parseAbiParameters(
                "bytes32, uint256, address, address, bytes32, address, uint64, uint32, uint256, uint128, bool, bytes32",
            ),
            [
                domain,
                BigInt(chainId),
                m.contract,
                m.sender,
                m.id,
                m.token,
                m.deadline,
                m.count,
                m.budget,
                m.unitFee,
                m.flexible,
                m.root,
            ],
        ),
    );
}

export async function authorize(m: Manifest) {
    if (!m.quantum) return { pk: "0x" as Hex, signature: "0x" as Hex };
    const sdk = await import("xlayer-pqc/ml-dsa");
    const message = hexToBytes(digest(m));
    const { publicKey, secretKey } = sdk.generate();
    try {
        const signature = sdk.sign(secretKey, message);
        if (!sdk.verify(publicKey, message, signature)) throw Error("ML-DSA verification failed");
        return { pk: toHex(publicKey), signature: toHex(signature) };
    } finally {
        secretKey.fill(0);
    }
}

export function openArgs(m: Campaign) {
    return [
        m.id,
        m.token,
        m.deadline,
        m.count,
        m.budget,
        m.unitFee,
        m.quantum,
        m.flexible,
        m.quantum ? keccak256(m.pk) : m.root,
    ] as const;
}

export function batchArgs(m: Campaign, index: number) {
    const b = m.chunks[index];
    return [
        m.id,
        index,
        b.recipients,
        b.amounts,
        b.next,
        index === 0 ? m.pk : "0x",
        index === 0 ? m.signature : "0x",
    ] as const;
}
