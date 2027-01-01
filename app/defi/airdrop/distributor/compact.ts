/** Presentation only. Copy, transaction data and Explorer URLs use the original value. */
export function compact(value: string) {
    return /^0x(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(value)
        ? value.slice(0, value.length === 42 ? 6 : 10) + "…" + value.slice(-4)
        : value;
}

// Display only. Keep the decimal string exact even above Number.MAX_SAFE_INTEGER.
export function displayBalance(value: string) {
    const parts = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(value.trim());
    if (!parts) return "—";
    const exponent = Number(parts[3] || 0);
    if (Math.abs(exponent) > 1000) return "—";
    const digits = parts[1] + (parts[2] || "");
    const point = parts[1].length + exponent;
    const whole = point > 0 ? digits.slice(0, point).padEnd(point, "0") : "0";
    const fraction = ("0".repeat(Math.max(0, -point)) + digits.slice(Math.max(point, 0)))
        .slice(0, 3)
        .replace(/0+$/, "");
    const grouped = BigInt(whole).toLocaleString("en-US");
    if (grouped === "0" && !fraction && /[1-9]/.test(digits)) return "<0.001";
    return fraction ? grouped + "." + fraction : grouped;
}
