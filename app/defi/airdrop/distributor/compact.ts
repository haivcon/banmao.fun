/** Presentation only. Copy, transaction data and Explorer URLs use the original value. */
export function compact(value: string) {
    return /^0x(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value)
        ? value.slice(0, value.length === 42 ? 6 : 10) + "…" + value.slice(-4)
        : value;
}
