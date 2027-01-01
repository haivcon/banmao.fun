import { isAddress } from "viem";
import { okxFetch } from "@/lib/okx/okxClient";

export async function GET(request: Request) {
    const q = new URL(request.url).searchParams;
    const address = q.get("address") || "";
    const kind = q.get("kind");
    const page = q.get("page") || "1";
    const collection = q.get("collection");
    if (
        !isAddress(address) ||
        !["2", "3"].includes(kind) ||
        !/^[1-9]\d{0,3}$/.test(page) ||
        (collection && !isAddress(collection))
    )
        return Response.json({ error: "Invalid request" }, { status: 400 });
    const params = new URLSearchParams({
        chainShortName: "XLAYER",
        address,
        protocolType: kind === "2" ? "token_721" : "token_1155",
        isFromOrTo: "to",
        limit: "24",
        page,
    });
    if (collection) params.set("tokenContractAddress", collection);
    try {
        const response = await okxFetch(
            "GET",
            "/api/v5/xlayer/address/token-transaction-list?" + params,
            { signal: AbortSignal.timeout(8500) },
            0,
        );
        const raw = await response.json();
        const batch = raw.data?.[0];
        if (!response.ok || String(raw.code) !== "0" || !Array.isArray(batch?.transactionList)) throw Error();
        // The index provides candidates only. Ownership is checked independently on chain.
        const items = batch.transactionList
            .slice(0, 24)
            .flatMap((row: { tokenContractAddress: string; tokenId: string; to: string }) => {
                if (
                    !isAddress(row.tokenContractAddress) ||
                    row.to?.toLowerCase() !== address.toLowerCase() ||
                    !/^\d{1,78}$/.test(row.tokenId)
                )
                    return [];
                return [{ contract: row.tokenContractAddress, id: String(row.tokenId) }];
            });
        return Response.json(
            { items, more: Number(batch.totalPage) > Number(page) },
            { headers: { "Cache-Control": "private, max-age=20" } },
        );
    } catch {
        return Response.json({ error: "Index unavailable" }, { status: 503 });
    }
}
