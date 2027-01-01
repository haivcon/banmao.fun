import type { Client } from "@libsql/client";

export async function initializeAirdropSchema(db: Client) {
    // =========== AIRDROP LEADERBOARD & HISTORY ===========
    await db.execute(`
        CREATE TABLE IF NOT EXISTS airdrop_profiles (
            address TEXT PRIMARY KEY,
            total_amount TEXT DEFAULT '0',
            total_recipients INTEGER DEFAULT 0,
            total_airdrops INTEGER DEFAULT 0,
            total_tx INTEGER DEFAULT 0,
            first_airdrop INTEGER,
            last_airdrop INTEGER,
            name TEXT DEFAULT '',
            avatar INTEGER DEFAULT 0
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS idx_airdrop_profiles_total
        ON airdrop_profiles(total_amount DESC)
    `);

    await db.execute(`
        CREATE TABLE IF NOT EXISTS airdrop_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            tx_hash TEXT UNIQUE NOT NULL,
            sender_address TEXT NOT NULL,
            token_address TEXT NOT NULL,
            token_symbol TEXT DEFAULT 'BANMAO',
            recipient_count INTEGER NOT NULL,
            total_amount TEXT NOT NULL,
            mode TEXT NOT NULL,
            chain TEXT DEFAULT '196',
            timestamp INTEGER NOT NULL,
            success_count INTEGER DEFAULT 0,
            failed_count INTEGER DEFAULT 0
        )
    `);

    await db.execute(`
        CREATE INDEX IF NOT EXISTS idx_airdrop_history_sender
        ON airdrop_history(sender_address, timestamp DESC)
    `);
}
