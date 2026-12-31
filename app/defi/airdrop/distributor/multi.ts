import {
    type Address,
    type Hex,
    concatHex,
    encodeAbiParameters,
    hexToBytes,
    isAddress,
    keccak256,
    maxUint256,
    parseAbiParameters,
    parseUnits,
    toHex,
    zeroAddress,
} from "viem";

export const chainId = 196;
export const labels = ["ERC-20", "OKB", "ERC-721", "ERC-1155"] as const;
export type Kind = 0 | 1 | 2 | 3;
export type Entry = { address: string; amount: string; id?: string };
export type Batch = {
    kind: Kind;
    asset: Address;
    recipients: Address[];
    amounts: bigint[];
    ids: bigint[];
    gasPerRecipient: bigint;
};

function units(input: string, decimals: number, zero = false) {
    const v = input.trim();
    if (!/^\d+(\.\d+)?$/.test(v) || (v.split(".")[1]?.length ?? 0) > decimals)
        throw Error("Invalid amount / ID · " + v);
    const n = parseUnits(v, decimals);
    if ((!zero && !n) || n > maxUint256) throw Error("Out of range · " + v);
    return n;
}
export function parseRows(kind: Kind, text: string): Entry[] {
    const lines = text
        .trim()
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
    if (/^(address|wallet|recipient)[,;\s]/i.test(lines[0] ?? "")) lines.shift();
    return lines.map((l, i) => {
        const fields = l.split(/\s*[,;\t]\s*| +/);
        if (fields.length !== (kind === 3 ? 3 : 2)) throw Error("CSV · #" + (i + 1));
        const [address, v, q] = fields;
        return kind === 1 ? { address, amount: v } : { address, id: v, amount: kind === 2 ? "1" : q };
    });
}
function compress(values: bigint[]) {
    return values.every((v) => v === values[0]) ? values.slice(0, 1) : values;
}
export function prepare(
    kind: Kind,
    token: string,
    decimals: number,
    entries: Entry[],
    topUp: string,
    size: number,
    sender: Address,
    contract: Address,
): Batch[] {
    const asset = kind === 1 ? zeroAddress : token.trim();
    if (
        !isAddress(asset) ||
        (kind !== 1 && (asset === zeroAddress || asset.toLowerCase() === contract.toLowerCase()))
    )
        throw Error("Invalid asset address");
    if (!entries.length || !Number.isInteger(size) || size < 1 || size > 200) throw Error("Invalid batch size");
    const gasPerRecipient = kind === 1 ? 0n : units(topUp || "0", 18, true);
    const seen = new Set<string>();
    const batches: Batch[] = [];
    for (let start = 0; start < entries.length; start += size) {
        const recipients: Address[] = [],
            amounts: bigint[] = [],
            ids: bigint[] = [];
        for (const [i, e] of entries.slice(start, start + size).entries()) {
            const a = e.address.trim();
            if (!isAddress(a) || [zeroAddress, sender, contract].some((v) => v.toLowerCase() === a.toLowerCase()))
                throw Error("#" + (start + i + 1) + " · Invalid recipient " + a);
            const id = kind >= 2 ? units(e.id ?? "", 0, true) : undefined;
            const key = kind === 2 ? String(id) : a.toLowerCase() + "/" + id;
            if (seen.has(key)) throw Error("#" + (start + i + 1) + " · Duplicate " + key);
            seen.add(key);
            if (id !== undefined) ids.push(id);
            recipients.push(a);
            if (kind !== 2) amounts.push(units(e.amount, kind === 1 ? 18 : kind === 3 ? 0 : decimals));
        }
        batches.push({
            kind,
            asset,
            recipients,
            amounts: compress(amounts),
            ids: kind === 3 ? compress(ids) : ids,
            gasPerRecipient,
        });
    }
    return batches;
}
export function totalOf(b: Batch) {
    const n = BigInt(b.recipients.length);
    return b.kind === 2 ? n : b.amounts.length === 1 ? b.amounts[0] * n : b.amounts.reduce((s, a) => s + a, 0n);
}
export function nativeValue(b: Batch, fee: bigint) {
    return fee + (b.kind === 1 ? totalOf(b) : b.gasPerRecipient * BigInt(b.recipients.length));
}
export function batchHash(b: Batch) {
    return keccak256(
        encodeAbiParameters(
            parseAbiParameters(
                "(uint8 kind,address asset,address[] recipients,uint256[] amounts,uint256[] ids,uint256 gasPerRecipient)",
            ),
            [b],
        ),
    );
}
export async function signBatch(
    b: Batch,
    contract: Address,
    sender: Address,
    nonce: bigint,
    deadline: bigint,
    fee: bigint,
    seed?: Uint8Array,
) {
    const digest = keccak256(
        encodeAbiParameters(parseAbiParameters("bytes32,uint256,address,address,uint256,uint64,uint256,bytes32"), [
            keccak256(toHex("BanmaoMultiSender.batch")),
            BigInt(chainId),
            contract,
            sender,
            nonce,
            deadline,
            fee,
            batchHash(b),
        ]),
    );
    return signDigest(digest, seed);
}

export function keyDigest(
    contract: Address,
    sender: Address,
    nonce: bigint,
    deadline: bigint,
    previous: Hex,
    next: Hex,
) {
    return keccak256(
        encodeAbiParameters(parseAbiParameters("bytes32,uint256,address,address,uint256,uint64,bytes32,bytes32"), [
            keccak256(toHex("BanmaoMultiSender.key")),
            BigInt(chainId),
            contract,
            sender,
            nonce,
            deadline,
            previous,
            next,
        ]),
    );
}

export async function signDigest(digest: Hex, seed?: Uint8Array) {
    const sdk = await import("xlayer-pqc/ml-dsa");
    const { publicKey, secretKey } = seed ? sdk.keygenFromSeed(seed) : sdk.generate();
    try {
        const message = hexToBytes(digest);
        const sig = sdk.sign(secretKey, message);
        if (!sdk.verify(publicKey, message, sig)) throw Error("ML-DSA verification failed");
        const proof: Hex = concatHex([toHex(publicKey), toHex(sig)]);
        return { proof, digest };
    } finally {
        secretKey.fill(0);
    }
}
