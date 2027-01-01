import { type Address, type PublicClient, parseAbi, parseAbiItem, isAddress, zeroAddress } from "viem";
import type { Entry } from "./multi";

const nftAbi = parseAbi([
    "function ownerOf(uint256 id) view returns (address)",
    "function balanceOf(address owner,uint256 id) view returns (uint256)",
    "function balanceOf(address owner) view returns (uint256)",
    "function tokenOfOwnerByIndex(address owner,uint256 index) view returns (uint256)",
    "function name() view returns (string)",
    "function tokenURI(uint256 id) view returns (string)",
    "function uri(uint256 id) view returns (string)",
]);
export type Item = { contract: Address; id: string; balance: string; name?: string; image?: string };
export async function held(
    c: PublicClient,
    owner: Address,
    contract: Address,
    kind: number,
    id: bigint,
    blockNumber?: bigint,
) {
    const req = { address: contract, abi: nftAbi, blockNumber, authorizationList: undefined } as const;
    if (kind === 2)
        return (await c.readContract({ ...req, functionName: "ownerOf", args: [id] })).toLowerCase() ===
            owner.toLowerCase()
            ? 1n
            : 0n;
    return c.readContract({ ...req, functionName: "balanceOf", args: [owner, id] });
}
export async function verifyHoldings(
    c: PublicClient,
    owner: Address,
    contract: Address,
    kind: number,
    entries: Entry[],
    block: bigint,
) {
    const needed = new Map<bigint, bigint>();
    for (const row of entries) {
        const id = BigInt(row.id!);
        needed.set(id, (needed.get(id) ?? 0n) + BigInt(row.amount));
    }
    const ids = Array.from(needed.keys());
    for (let i = 0; i < ids.length; i += 8)
        await Promise.all(
            ids.slice(i, i + 8).map(async (id) => {
                if ((await held(c, owner, contract, kind, id, block)) < needed.get(id)!)
                    throw Error("Insufficient NFT balance · #" + id);
            }),
        );
}
export async function incoming(c: PublicClient, owner: Address, kind: number, end: bigint, contract?: Address) {
    const base = {
        fromBlock: end > 99n ? end - 99n : 0n,
        toBlock: end,
        address: contract,
        args: { to: owner },
        strict: true,
    } as const;
    const found: { contract: Address; id: bigint }[] = [];
    if (kind === 2) {
        const logs = await c.getLogs({
            ...base,
            event: parseAbiItem("event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)"),
        });
        for (const l of logs) if (l.args.tokenId != null) found.push({ contract: l.address, id: l.args.tokenId });
    } else {
        const [single, batch] = await Promise.all([
            c.getLogs({
                ...base,
                event: parseAbiItem(
                    "event TransferSingle(address indexed operator,address indexed from,address indexed to,uint256 id,uint256 value)",
                ),
            }),
            c.getLogs({
                ...base,
                event: parseAbiItem(
                    "event TransferBatch(address indexed operator,address indexed from,address indexed to,uint256[] ids,uint256[] values)",
                ),
            }),
        ]);
        for (const l of single) found.push({ contract: l.address, id: l.args.id });
        for (const l of batch) for (const id of l.args.ids) found.push({ contract: l.address, id });
    }
    return found;
}
export async function enumerate(c: PublicClient, owner: Address, contract: Address, start: bigint) {
    const base = { address: contract, abi: nftAbi, authorizationList: undefined } as const;
    const count = await c.readContract({ ...base, functionName: "balanceOf", args: [owner] });
    const ids = await Promise.all(
        Array.from({ length: Number(count - start > 16n ? 16n : count > start ? count - start : 0n) }, (_, i) =>
            c.readContract({ ...base, functionName: "tokenOfOwnerByIndex", args: [owner, start + BigInt(i)] }),
        ),
    );
    return { ids, count };
}
function media(raw: unknown) {
    if (typeof raw !== "string") return "";
    const url = raw.replace(/^ipfs:\/\/(ipfs\/)?/, "https://ipfs.io/ipfs/");
    if (/^data:image\/(png|webp|jpeg|gif|svg\+xml);base64,/i.test(url)) return url;
    if (!url.startsWith("https://")) return "";
    const host = new URL(url).hostname;
    return /^(localhost|.*\.local|.*\.localhost|\[.*\]|[0-9.]+)$/.test(host) ? "" : url;
}
export async function metadata(c: PublicClient, item: Item, kind: number, signal: AbortSignal) {
    const base = { address: item.contract, abi: nftAbi, authorizationList: undefined } as const;
    const id = BigInt(item.id);
    const raw = await c.readContract({ ...base, functionName: kind === 2 ? "tokenURI" : "uri", args: [id] });
    const uri = raw.replaceAll("{id}", id.toString(16).padStart(64, "0"));
    const url = uri.startsWith("data:application/json") ? uri : media(uri);
    if (!url) return {};
    const res = await fetch(url, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(6000)]),
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
    });
    if (!res.ok || Number(res.headers.get("content-length")) > 1500000) return {};
    const data = await res.json();
    return { name: typeof data.name === "string" ? data.name.slice(0, 80) : undefined, image: media(data.image) };
}
export function collectionAddress(text: string): Address | undefined {
    return isAddress(text) && text !== zeroAddress ? text : undefined;
}
