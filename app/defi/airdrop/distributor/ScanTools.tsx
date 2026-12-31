"use client";
import { useState } from "react";
import { parseEther } from "viem";
import { translator } from "./locale";
import styles from "./distributor.module.css";
export const defaults = {
    okb: "",
    usd: "",
    blocks: "",
    excludePrior: false,
    contracts: false,
    holders: false,
    contractsOnly: false,
};
type Filters = typeof defaults;
type Candidate = {
    address: string;
    balances: { OKB: string };
    hasToken?: boolean;
    isContract?: boolean;
    observedBlock?: number;
    sourceChain?: string;
    checkedToken?: string;
};
export function match(
    w: Candidate,
    f: Filters,
    prior: Set<string>,
    total: string | undefined,
    head: number,
    token: string,
) {
    const addr = w.address.toLowerCase();
    if (f.excludePrior && prior.has(addr)) return false;
    if (f.contractsOnly && f.contracts && !w.isContract) return false;
    if (w.isContract && !f.contracts) return false;
    if (w.hasToken && !f.holders && w.checkedToken?.toLowerCase() === token.toLowerCase()) return false;
    if (f.usd && (!Number.isFinite(+f.usd) || +f.usd < 0 || !total || !Number.isFinite(+total) || +total < +f.usd))
        return false;
    if (
        f.blocks &&
        (!Number.isSafeInteger(+f.blocks) ||
            +f.blocks < 1 ||
            !w.observedBlock ||
            head < w.observedBlock ||
            head - w.observedBlock >= Number(f.blocks))
    )
        return false;
    if (f.okb) {
        if (
            (w.sourceChain && w.sourceChain !== "xlayer") ||
            !w.observedBlock ||
            !/^(?=.*\d)\d*(\.\d{0,18})?$/.test(f.okb)
        )
            return false;
        try {
            if (parseEther(w.balances.OKB) < parseEther(f.okb)) return false;
        } catch {
            return false;
        }
    }
    return true;
}
export function ScanTools({
    f,
    update,
    lang,
    disabled,
    xlayer,
    visible,
    choose,
    clearHidden,
    hidden,
    head,
}: {
    f: Filters;
    update: (f: Filters) => void;
    lang: string;
    disabled: boolean;
    xlayer: boolean;
    visible: string[];
    clearHidden: () => void;
    choose: (values: string[]) => void;
    hidden: number;
    head: number;
}) {
    const [count, setCount] = useState("10");
    const t = translator(lang);
    const set = (patch: Partial<Filters>) => update({ ...f, ...patch });
    const random = () => {
        const rows = visible.slice();
        const take = Number(count);
        if (!Number.isSafeInteger(take) || take < 1 || take > rows.length) return;
        for (let i = 0; i < take; i++) {
            const j = i + Math.floor(Math.random() * (rows.length - i));
            [rows[i], rows[j]] = [rows[j], rows[i]];
        }
        choose(rows.slice(0, take));
    };
    return (
        <div className={styles.scanTools}>
            <details>
                <summary>
                    {t("Bộ lọc và chọn ngẫu nhiên", "Filters and random selection")} · {visible.length}
                </summary>
                <fieldset disabled={disabled}>
                    <div className={styles.options}>
                        {xlayer && (
                            <>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={f.contracts}
                                        onChange={(e) =>
                                            set({ contracts: e.target.checked, contractsOnly: false })
                                        }
                                    />
                                    {t("Quét cả hợp đồng", "Include contracts")}
                                </label>
                                <label>
                                    <input
                                        type="checkbox"
                                        checked={f.holders}
                                        onChange={(e) => set({ holders: e.target.checked })}
                                    />
                                    {t("Quét cả ví đã có token", "Include existing holders")}
                                </label>
                            </>
                        )}
                        {f.contracts && (
                            <label>
                                <input
                                    type="checkbox"
                                    checked={f.contractsOnly}
                                    onChange={(e) => set({ contractsOnly: e.target.checked })}
                                />
                                {t("Chỉ hợp đồng", "Contracts only")}
                            </label>
                        )}
                        <label>
                            <input
                                type="checkbox"
                                checked={f.excludePrior}
                                onChange={(e) => set({ excludePrior: e.target.checked })}
                            />
                            {t(
                                "Ẩn ví đã nhận token này trong 50 giao dịch lưu trên thiết bị",
                                "Hide previous recipients of this token in 50 local records",
                            )}
                        </label>
                    </div>
                    <small>
                        {t(
                            "Tùy chọn quét áp dụng từ lần quét X Layer tiếp theo. Bộ lọc số bỏ qua dữ liệu chưa có.",
                            "Scan options apply to the next X Layer scan. Numeric filters skip missing data.",
                        )}
                    </small>
                    <div className={styles.filterFields}>
                        <label>
                            OKB ≥
                            <input
                                inputMode="decimal"
                                value={f.okb}
                                onChange={(e) => {
                                    if (/^\d*\.?\d{0,18}$/.test(e.target.value)) set({ okb: e.target.value });
                                }}
                            />
                        </label>
                        <label>
                            USD ≥
                            <input
                                type="number"
                                step="any"
                                min="0"
                                value={f.usd}
                                onChange={(e) => set({ usd: e.target.value })}
                            />
                        </label>
                        <label>
                            {t("Hoạt động trong N block", "Active in last N blocks")}
                            <input
                                min="1"
                                type="number"
                                value={f.blocks}
                                onChange={(e) => set({ blocks: e.target.value })}
                            />
                        </label>
                    </div>
                    <small>
                        {t(
                            "OKB và hoạt động dựa trên các block X Layer đã quét.",
                            "OKB and activity use scanned X Layer blocks.",
                        )}{" "}
                        {" USDT · WOKB · BANMAO "}{head ? "#" + head : ""}
                    </small>
                    <div className={styles.row}>
                        <input
                            type="number"
                            aria-label={t("Số ví", "Wallet count")}
                            min="1"
                            max={visible.length}
                            value={count}
                            onChange={(e) => setCount(e.target.value)}
                        />
                        <button
                            disabled={!Number.isSafeInteger(+count) || +count < 1 || +count > visible.length}
                            onClick={random}
                        >
                            {t("Chọn ngẫu nhiên thay danh sách cũ", "Replace selection at random")}
                        </button>
                        <button onClick={() => update(defaults)}>{t("Đặt lại bộ lọc", "Reset filters")}</button>
                    </div>
                </fieldset>
            </details>
            {hidden > 0 && (
                <div className={styles.hiddenRows} role="status">
                    {hidden}{" "}
                    {t(
                        "ví đã chọn đang bị ẩn và vẫn sẽ nhận.",
                        "hidden selected wallets will still receive funds.",
                    )}{" "}
                    <button onClick={clearHidden}>{t("Bỏ chọn ví ẩn", "Deselect hidden wallets")}</button>
                </div>
            )}
        </div>
    );
}
