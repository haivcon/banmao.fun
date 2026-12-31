import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, erc20Abi, formatUnits, http, isAddress, parseAbiItem, type Address } from "viem";

export const maxDuration = 25;
export const dynamic = "force-dynamic";

const BANMAO = "0x16d91d1615fc55b76d5f92365bd60c069b46ef78";
const USDT = "0x1e4a5963abfd975d8c9021ce480b42188849d41d";
const WOKB = "0xe538905cf8410324e03a5a23c1c177a474d59b2b";
const transfer = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");
const client = createPublicClient({
    transport: http(process.env.NEXT_PUBLIC_RPC_URL || "https://xlayerrpc.okx.com", {
        batch: { batchSize: 10, wait: 5 }, timeout: 4000, retryCount: 1,
    }),
});

function balance(token: Address, wallet: Address) {
    return client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [wallet], authorizationList: undefined });
}

async function scan(req: NextRequest, skip: string[]) {
    const params = req.nextUrl.searchParams;
    const cursor = params.get("cursor") || null;
    const token = (params.get("tokenAddress") || BANMAO).toLowerCase();
    const decimals = Number(params.get("tokenDecimals") ?? 18);
    if (!isAddress(token) || !Number.isInteger(decimals) || decimals < 0 || decimals > 255 ||
        (cursor !== null && !/^\d{1,12}$/.test(cursor))) {
        return NextResponse.json({ success: false, error: "Invalid scan parameters" }, { status: 400 });
    }

    try {
        const latestBlock = Number(await client.getBlockNumber({ cacheTime: 0 }));
        const to = Math.min(Number(cursor ?? latestBlock), latestBlock);
        const lower = Math.max(1, latestBlock - 49999, to - 1999);
        const excluded = new Set(skip.map(a => a.toLowerCase()));
        const candidates = new Set<Address>();
        const observed = new Map<Address,number>();
        let from = to + 1;
        // Query all activity sources together. Advance only over ranges actually read.
        while (from > lower && candidates.size < 120) {
            const end = from - 1;
            from = Math.max(lower, from - 100);
            const logs = await client.getLogs({
                address: [USDT, WOKB, BANMAO], event: transfer, strict: true,
                fromBlock: BigInt(from), toBlock: BigInt(end),
            });
            for (const log of logs) {
                for (const value of [log.args.from, log.args.to]) {
                    const addr = value.toLowerCase() as Address;
                    if (!/^0x0{40}$/.test(addr) && !excluded.has(addr)) { candidates.add(addr); observed.set(addr,Math.max(observed.get(addr)??0,Number(log.blockNumber))); }
                }
            }
        }
        const checked = await Promise.all([...candidates].slice(0, 150).map(async address => ({
            address, code: await client.getCode({ address }),
        })));
        const walletsToCheck = checked.filter(item => params.get("contracts")==="1" || !item.code || item.code === "0x").slice(0, 30);
        const rows = await Promise.all(walletsToCheck.map(async ({ address,code }) => {
            const [okb, usdt, held] = await Promise.all([
                client.getBalance({ address }), balance(USDT, address), balance(token, address),
            ]);
            return {
                address, isContract:!!code && code!=="0x", observedBlock:observed.get(address),checkedToken:token, shortAddress: address.slice(0, 6) + "..." + address.slice(-4),
                balances: { OKB: formatUnits(okb, 18), USDT: formatUnits(usdt, 6), TOKEN: formatUnits(held, decimals) },
                hasBalance: okb > 10n ** 15n || usdt > 10000n,
                hasToken: held > 0n,
            };
        }));
        const wallets = rows.filter(row => row.hasBalance && (params.get("holders")==="1" || !row.hasToken));
        return NextResponse.json({
            success: true, wallets, totalFound: wallets.length, totalScanned: candidates.size,
            checked: rows.length, holdersRemoved: params.get("holders")==="1"?0:rows.filter(row => row.hasToken).length,
            cursor: from > Math.max(1, latestBlock - 49999) && from <= to ? String(from - 1) : null,
            latestBlock, scannedRange: { from, to }, scanTimestamp: Date.now(),
        });
    } catch (error) {
        // Never interpret a failed balance or bytecode lookup as a zero balance or an EOA.
        console.error("Scan wallets RPC error", error instanceof Error ? error.name : "unknown");
        return NextResponse.json({ success: false, error: "X Layer RPC unavailable", code: "SCAN_RPC" }, { status: 503 });
    }
}

export function GET(req: NextRequest) {
    return scan(req, req.nextUrl.searchParams.get("skip")?.split(",") ?? []);
}

export async function POST(req: NextRequest) {
    const body = await req.json().catch(() => null);
    if (!Array.isArray(body?.skip) || body.skip.length > 50000 ||
        !body.skip.every((a: unknown) => typeof a === "string" && /^0x[0-9a-f]{40}$/i.test(a))) {
        return NextResponse.json({ success: false, error: "Invalid skip list" }, { status: 400 });
    }
    return scan(req, body.skip);
}
