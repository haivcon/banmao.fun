import { type Hex, hexToBytes, keccak256, toHex } from "viem";

async function derive(password: string, salt: Uint8Array) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
        "deriveKey",
    ]);
    return crypto.subtle.deriveKey(
        { name: "PBKDF2", hash: "SHA-256", salt: new Uint8Array(salt), iterations: 600000 },
        key,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"],
    );
}

export async function fingerprint(seed: Uint8Array) {
    const { keygenFromSeed } = await import("xlayer-pqc/ml-dsa");
    const pair = keygenFromSeed(seed);
    try {
        return keccak256(pair.publicKey);
    } finally {
        pair.secretKey.fill(0);
    }
}

export async function newFile(password: string) {
    if (password.length < 12) throw Error("Password · min 12");
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const seed = crypto.getRandomValues(new Uint8Array(32));
    try {
        const key = await derive(password, salt);
        const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, seed);
        return JSON.stringify({
            format: "BanmaoBoxQuantum-ML-DSA-65-1",
            salt: toHex(salt),
            iv: toHex(iv),
            cipher: toHex(new Uint8Array(cipher)),
            hash: await fingerprint(seed),
        });
    } finally {
        seed.fill(0);
    }
}

export async function unlockFile(text: string, password: string) {
    if (text.length > 2048) throw Error("Invalid key file");
    const { format, salt, iv, cipher, hash } = JSON.parse(text);
    if (
        format !== "BanmaoBoxQuantum-ML-DSA-65-1" ||
        ![salt, iv, cipher, hash].every(
            (s, i) => typeof s === "string" && /^0x[a-f0-9]+$/i.test(s) && s.length === [34, 26, 98, 66][i],
        )
    )
        throw Error("Invalid key file");
    const key = await derive(password, hexToBytes(salt));
    const seed = new Uint8Array(
        await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: new Uint8Array(hexToBytes(iv)) },
            key,
            new Uint8Array(hexToBytes(cipher)),
        ),
    );
    if ((await fingerprint(seed)) !== hash) {
        seed.fill(0);
        throw Error("Invalid key file");
    }
    return { seed, hash: hash as Hex };
}
