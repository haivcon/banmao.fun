"use client";
import { useEffect, useState, useRef } from "react";
import { useAccount, usePublicClient } from "wagmi";
import { isAddress, formatEther, parseEther, type Address, erc20Abi } from "viem";
import { BANMAO_TOKEN } from "../components/airdropTypes";
import { translator } from "./locale";
import { explorer } from "./network";
import { collectionAddress, enumerate, held, incoming, metadata, type Item } from "./inventory";
import styles from "./distributor.module.css";

type Token = { tokenAddress: string; symbol: string; balance?: string; name?: string };
export function TokenChoices({
    lang,
    select,
    disabled,
    recent,
}: {
    lang: string;
    select: (a: string) => void;
    disabled: boolean;
    recent: Token[];
}) {
    const t = translator(lang),
        { address } = useAccount(),
        client = usePublicClient({ chainId: 196 });
    const [wallet, setWallet] = useState<Token[]>([]),
        [query, search] = useState(""),
        [loading, setLoading] = useState(false);
    useEffect(() => {
        setWallet([]);
        if (!address) return;
        const ac = new AbortController();
        setLoading(true);
        fetch("/api/okx/wallet-balances?chains=196&address=" + address, { signal: ac.signal })
            .then((r) => r.json())
            .then(async (d) => {
                const tokens: Token[] = (d.tokens || []).filter((x: Token) => isAddress(x.tokenAddress));
                if (!ac.signal.aborted) setWallet(tokens);
                if (client)
                    for (let i = 0; i < Math.min(tokens.length, 40) && !ac.signal.aborted; i += 6) {
                        await Promise.all(
                            tokens.slice(i, i + 6).map(async (x) => {
                                const name = await client
                                    .readContract({
                                        address: x.tokenAddress as Address,
                                        abi: erc20Abi,
                                        functionName: "name",
                                        authorizationList: undefined,
                                    })
                                    .catch(() => "");
                                if (!ac.signal.aborted)
                                    setWallet((prev) =>
                                        prev.map((y) => (y.tokenAddress === x.tokenAddress ? { ...y, name } : y)),
                                    );
                            }),
                        );
                    }
            })
            .catch(() => {})
            .finally(() => {
                if (!ac.signal.aborted) setLoading(false);
            });
        return () => ac.abort();
    }, [address, client]);
    const seen = new Set<string>();
    const options: Token[] = [{ tokenAddress: BANMAO_TOKEN, symbol: "BANMAO" }, ...wallet, ...recent];
    return (
        <div className={styles.studio}>
            <input
                aria-label={t("Tìm token", "Search tokens")}
                placeholder={t("Tên, ký hiệu hoặc địa chỉ", "Name, symbol or address")}
                value={query}
                onChange={(e) => search(e.target.value)}
            />
            <div className={styles.tokenList}>
                {options.map((x) => {
                    const key = x.tokenAddress?.toLowerCase();
                    if (!isAddress(key) || seen.has(key)) return null;
                    seen.add(key);
                    if (
                        key !== BANMAO_TOKEN &&
                        ![key, x.name, x.symbol].some((s) => s?.toLowerCase().includes(query.toLowerCase().trim()))
                    )
                        return null;
                    return (
                        <button key={key} disabled={disabled} onClick={() => select(x.tokenAddress)}>
                            <strong>
                                {x.symbol} {x.name}
                            </strong>{" "}
                            ·{" "}
                            {key === BANMAO_TOKEN
                                ? t("Mặc định", "Default")
                                : x.balance
                                  ? t("Trong ví", "Wallet") + " · " + x.balance
                                  : t("Gần đây", "Recent")}
                            <code>{x.tokenAddress}</code>
                        </button>
                    );
                })}
            </div>
            <small>
                {!address
                    ? t("Kết nối ví để xem số dư", "Connect to see wallet tokens")
                    : loading
                      ? t("Đang tải…", "Loading…")
                      : !wallet.length
                        ? t(
                              "Chưa tải được token trong ví. Có thể nhập hợp đồng.",
                              "No wallet tokens loaded. Enter a contract below.",
                          )
                        : ""}
            </small>
            {isAddress(query.trim()) && (
                <button disabled={disabled} onClick={() => select(query.trim())}>
                    {t("Tải địa chỉ này", "Load this address")}
                </button>
            )}
        </div>
    );
}

type Props = {
    equal: boolean;
    setEqual: (v: boolean) => void;
    lang: string;
    kind: number;
    raw: string;
    change: (v: string) => void;
    collection: string;
    choose: (v: string) => void;
    balance?: bigint;
};
export function AssetStudio(p: Props) {
    const { address } = useAccount();
    return (
        <div className={styles.studio}>
            {p.kind === 1 ? (
                <Native {...p} />
            ) : (
                <Gallery key={address + "-" + p.kind + "-" + p.collection} {...p} />
            )}
        </div>
    );
}
function Native({ raw, change, lang, balance, equal, setEqual }: Props) {
    const t = translator(lang);
    const [amount, setAmount] = useState(() => (equal ? raw.split("\n")[0].split(",")[1] || "" : "")),
        [wallets, setWallets] = useState(() =>
            equal
                ? raw
                      .split("\n")
                      .map((x) => x.split(",")[0])
                      .join("\n")
                : "",
        );
    function update(w: string, a: string) {
        setWallets(w);
        setAmount(a);
        change(
            w
                .split(/[\s,;]+/)
                .filter(Boolean)
                .map((v) => v + "," + a)
                .join("\n"),
        );
    }
    let remaining = "";
    try {
        const lines = raw
            .trim()
            .split(/\r?\n/)
            .filter((x) => x && !/^(address|wallet|recipient)[,;\s]/i.test(x));
        const total = lines.reduce((s, x) => {
            const a = x.trim().split(/[,;\s]+/)[1];
            if (!/^\d+(\.\d{1,18})?$/.test(a)) throw Error();
            return s + parseEther(a);
        }, 0n);
        if (balance != null) remaining = formatEther(balance - total);
    } catch {}
    return (
        <>
            <div className={styles.assetHead}>
                <strong>OKB · X Layer</strong>
                <small>
                    {t("Khả dụng", "Available")} · {balance == null ? "—" : formatEther(balance)} OKB
                </small>
            </div>
            <div className={styles.row}>
                <button
                    aria-pressed={equal}
                    onClick={() => {
                        if (!equal) {
                            const rows = raw
                                .trim()
                                .split(/\r?\n/)
                                .filter((x) => x && !/^(address|wallet|recipient)[,;\s]/i.test(x))
                                .map((x) => x.trim().split(/[,;\s]+/));
                            if (
                                raw &&
                                !window.confirm(
                                    t(
                                        "Thay số lượng từng ví bằng một mức chung?",
                                        "Replace per-wallet amounts with one amount?",
                                    ),
                                )
                            )
                                return;
                            update(rows.map((x) => x[0]).join("\n"), rows[0]?.[1] || "");
                            setEqual(true);
                        }
                    }}
                >
                    {t("Chia đều", "Equal")}
                </button>
                <button aria-pressed={!equal} onClick={() => setEqual(false)}>
                    {t("Tùy chỉnh / CSV", "Custom / CSV")}
                </button>
            </div>
            {equal && (
                <>
                    <label>
                        {t("Mỗi dòng một ví", "One wallet per line")}
                        <textarea
                            rows={3}
                            placeholder="0x"
                            value={wallets}
                            onChange={(e) => update(e.target.value, amount)}
                        />
                    </label>
                    <label>
                        {t("OKB mỗi ví", "OKB per wallet")}
                        <input
                            inputMode="decimal"
                            placeholder="0.001"
                            value={amount}
                            onChange={(e) => update(wallets, e.target.value.trim())}
                        />
                    </label>
                </>
            )}
            {remaining && (
                <small>
                    {t("Còn lại trước phí và gas", "Remaining before fees and gas")} · {remaining} OKB
                </small>
            )}
        </>
    );
}
function Gallery({ kind, raw, change, collection, choose, lang }: Props) {
    const { address } = useAccount(),
        client = usePublicClient({ chainId: 196 }),
        t = translator(lang);
    const contract = collectionAddress(collection),
        multi = kind === 3;
    const [items, setItems] = useState<Item[]>([]),
        [busy, setBusy] = useState(false),
        [notice, setNotice] = useState("");
    const [id, setId] = useState(""),
        [bulk, setBulk] = useState(""),
        [page, setPage] = useState(1),
        [offset, setOffset] = useState(0n);
    const active = useRef<AbortController | null>(null);
    const lines = raw.split(/\r?\n/).filter((x) => x.trim());
    const rows = lines.map((x) => x.trim().split(/\s*[,;\t]\s*| +/));
    const header = /^(address|wallet|recipient)[,;\s]/i.test(lines[0] || "") ? 1 : 0;
    async function load(mode: "wallet" | "ids" | "enum") {
        if (!client || !address || busy) return;
        const ac = new AbortController();
        active.current?.abort();
        active.current = ac;
        const signal = ac.signal;
        setBusy(true);
        setNotice("");
        try {
            let candidates: { contract: Address; id: bigint }[] = [];
            let fallback = false;
            if (mode === "wallet") {
                try {
                    const r = await fetch(
                        "/api/airdrop-records/inventory?address=" +
                            address +
                            "&kind=" +
                            kind +
                            "&page=" +
                            page +
                            (contract ? "&collection=" + contract : ""),
                        { signal: AbortSignal.any([signal, AbortSignal.timeout(10500)]) },
                    );
                    if (!r.ok) throw Error();
                    const data = await r.json();
                    candidates = data.items.map((x: Item) => ({ contract: x.contract, id: BigInt(x.id) }));
                    if (!signal.aborted) setPage(data.more ? page + 1 : 1);
                    if (!candidates.length) throw Error();
                } catch {
                    if (signal.aborted) return;
                    fallback = true;
                    candidates = await incoming(client, address, kind, await client.getBlockNumber(), contract);
                }
            } else if (contract && mode === "enum") {
                const data = await enumerate(client, address, contract, offset);
                candidates = data.ids.map((id) => ({ contract, id }));
                if (!signal.aborted) setOffset(offset + 16n < data.count ? offset + 16n : 0n);
            } else if (contract) {
                candidates = id
                    .trim()
                    .split(/[,;\s]+/)
                    .map((v) => {
                        if (!/^\d{1,78}$/.test(v)) throw Error();
                        return { contract, id: BigInt(v) };
                    });
                if (candidates.length > 50) throw Error();
            }
            const unique = Array.from(
                new Map(candidates.map((x) => [x.contract.toLowerCase() + "/" + x.id, x])).values(),
            );
            const owned: Item[] = [];
            let errors = 0;
            for (let i = 0; i < unique.length && !signal.aborted; i += 6) {
                await Promise.all(
                    unique.slice(i, i + 6).map(async (x) => {
                        try {
                            const n = await held(client, address, x.contract, kind, x.id);
                            if (n > 0n) owned.push({ contract: x.contract, id: String(x.id), balance: String(n) });
                        } catch {
                            errors++;
                        }
                    }),
                );
            }
            if (signal.aborted) return;
            setItems((prev) => {
                const map = new Map(prev.map((x) => [x.contract.toLowerCase() + "/" + x.id, x]));
                for (const x of unique) map.delete(x.contract.toLowerCase() + "/" + x.id);
                for (const x of owned) map.set(x.contract.toLowerCase() + "/" + x.id, x);
                return Array.from(map.values());
            });
            setNotice(
                (fallback ? t("Chỉ quét 100 block gần nhất. ", "Last 100 blocks only. ") : "") +
                    (errors ? t("Một số ID không đọc được. ", "Some IDs could not be read. ") : "") +
                    (owned.length
                        ? ""
                        : t(
                              "Không thấy vật phẩm ở lượt này. Thử nhập hợp đồng và ID.",
                              "No items in this scan. Try a contract and IDs.",
                          )),
            );
        } catch {
            if (!signal.aborted)
                setNotice(
                    t(
                        "Không tải được. Kiểm tra RPC, chuẩn NFT hoặc nhập ID.",
                        "Unable to load. Check RPC, NFT standard or enter IDs.",
                    ),
                );
        } finally {
            if (!signal.aborted) setBusy(false);
        }
    }
    useEffect(() => {
        if (address && client && (!collection || contract)) void load("wallet");
        return () => active.current?.abort();
    }, [address, client, contract]);
    function add(x: Item) {
        if (!contract) {
            if (
                raw.trim() &&
                !window.confirm(t("Xóa dòng cũ để chọn bộ sưu tập?", "Clear old rows to choose this collection?"))
            )
                return;
            choose(x.contract);
        }
        change([...(contract ? lines : []), "," + x.id + (multi ? ",1" : "")].join("\n"));
    }
    function edit(i: number, j: number, value: string) {
        const row = rows[i].slice();
        row[j] = value.trim().replace(/[,;\s]/g, "");
        change(lines.map((v, k) => (k === i ? row.join(",") : v)).join("\n"));
    }
    return (
        <>
            <div className={styles.assetHead}>
                <strong>{t("Vật phẩm trong ví", "My NFTs")}</strong>
                <button disabled={!address || busy || (!!collection && !contract)} onClick={() => load("wallet")}>
                    {busy
                        ? t("Đang đọc…", "Loading…")
                        : page > 1
                          ? t("Tải thêm", "Load more")
                          : t("Quét ví", "Scan wallet")}
                </button>
            </div>
            <small>
                {!address
                    ? t(
                          "Kết nối ví để chọn NFT hoặc nhập thủ công bên dưới.",
                          "Connect to select NFTs or enter manually below.",
                      )
                    : t(
                          "Một bộ sưu tập mỗi đợt. Kiểm tra địa chỉ trước khi duyệt.",
                          "One collection per drop. Check the address before approval.",
                      )}
            </small>
            {contract && (
                <>
                    <a href={explorer + "/token/" + contract} target="_blank" rel="noreferrer">
                        {collection} ↗
                    </a>
                    <div className={styles.row}>
                        <input
                            aria-label="Token IDs"
                            placeholder="Token IDs · 1, 42, 81"
                            value={id}
                            onChange={(e) => setId(e.target.value)}
                        />
                        <button disabled={!address || busy || !id} onClick={() => load("ids")}>
                            {t("Kiểm tra ID", "Check IDs")}
                        </button>
                    </div>
                    {!multi && (
                        <button disabled={!address || busy} onClick={() => load("enum")}>
                            {offset ? t("Tải thêm", "More") : t("Đọc NFT từ hợp đồng", "Read collection")} ·
                            ERC721Enumerable
                        </button>
                    )}
                </>
            )}
            <small role="status">{notice}</small>
            {items.length > 0 && (
                <div className={styles.gallery}>
                    {items.map((x) => (
                        <Tile
                            key={x.contract + x.id}
                            item={x}
                            kind={kind}
                            disabled={!multi && rows.some((r) => r[1] === x.id)}
                            select={() => add(x)}
                        />
                    ))}
                </div>
            )}
            {contract && (
                <button onClick={() => add({ contract, id: "", balance: "" })}>
                    ＋ {t("Thêm thủ công", "Add manually")}
                </button>
            )}
            {rows.length > header && (
                <>
                    {rows.slice(0, 100 + header).map((r, i) =>
                        i < header ? null : (
                            <div className={styles.itemRow} key={i}>
                                <label>
                                    Token ID
                                    <input
                                        inputMode="numeric"
                                        value={r[1] ?? ""}
                                        onChange={(e) => edit(i, 1, e.target.value)}
                                    />
                                </label>
                                {multi && (
                                    <label>
                                        {t("Số lượng", "Quantity")}
                                        <input
                                            inputMode="numeric"
                                            value={r[2] ?? ""}
                                            onChange={(e) => edit(i, 2, e.target.value)}
                                        />
                                    </label>
                                )}
                                <label>
                                    {t("Ví nhận", "Recipient")}
                                    <input
                                        placeholder="0x"
                                        value={r[0]}
                                        onChange={(e) => edit(i, 0, e.target.value)}
                                    />
                                </label>
                                <button
                                    aria-label={t("Xóa dòng", "Remove row") + " " + (i + 1)}
                                    onClick={() => change(lines.filter((_, j) => j !== i).join("\n"))}
                                >
                                    ×
                                </button>
                            </div>
                        ),
                    )}
                    {rows.length > 100 + header && (
                        <small>
                            {t(
                                "Chỉ hiển thị 100 dòng đầu. Sửa đầy đủ bên dưới.",
                                "Showing first 100 rows. Edit all below.",
                            )}
                        </small>
                    )}
                    <details>
                        <summary>{t("Gán ví theo thứ tự", "Assign wallets in order")}</summary>
                        <textarea
                            rows={3}
                            placeholder={t("Mỗi dòng một ví", "One address per line")}
                            value={bulk}
                            onChange={(e) => setBulk(e.target.value)}
                        />
                        <button
                            disabled={
                                bulk.trim().split(/[\s,;]+/).length !== rows.length - header ||
                                !bulk
                                    .trim()
                                    .split(/[\s,;]+/)
                                    .every((a) => isAddress(a))
                            }
                            onClick={() => {
                                const list = bulk.trim().split(/[\s,;]+/);
                                change(
                                    rows
                                        .map((r, i) =>
                                            i < header ? lines[i] : [list[i - header], ...r.slice(1)].join(","),
                                        )
                                        .join("\n"),
                                );
                            }}
                        >
                            {t("Gán", "Assign")} · {rows.length - header}
                        </button>
                    </details>
                </>
            )}
        </>
    );
}
function Tile({
    item,
    kind,
    disabled,
    select,
}: {
    item: Item;
    kind: number;
    disabled: boolean;
    select: () => void;
}) {
    const client = usePublicClient({ chainId: 196 });
    const [meta, setMeta] = useState<Partial<Item>>({});
    useEffect(() => {
        const ac = new AbortController();
        if (client)
            metadata(client, item, kind, ac.signal)
                .then((x) => {
                    if (!ac.signal.aborted) setMeta(x);
                })
                .catch(() => {});
        return () => ac.abort();
    }, [client, item, kind]);
    return (
        <button disabled={disabled} aria-pressed={disabled} onClick={select}>
            {meta.image ? (
                <img
                    loading="lazy"
                    alt=""
                    referrerPolicy="no-referrer"
                    src={meta.image}
                    onError={() => setMeta({ ...meta, image: "" })}
                />
            ) : (
                <strong>◇</strong>
            )}
            <b>
                {meta.name} #{item.id}
            </b>
            <small>
                × {item.balance} {disabled ? "✓" : "＋"}
            </small>
            <code>{item.contract}</code>
        </button>
    );
}
