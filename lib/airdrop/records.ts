import { db, initializeDatabase } from "../db";

// ========== AIRDROP LEADERBOARD & HISTORY ==========

export async function insertAirdropRecord(
    txHash: string,
    senderAddress: string,
    tokenAddress: string,
    tokenSymbol: string,
    recipientCount: number,
    totalAmount: string,
    mode: string,
    chain: string,
    successCount: number,
    failedCount: number
) {
    await initializeDatabase();
    try {
        await db.execute({
            sql: `INSERT OR IGNORE INTO airdrop_history (tx_hash, sender_address, token_address, token_symbol, recipient_count, total_amount, mode, chain, timestamp, success_count, failed_count)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [txHash.toLowerCase(), senderAddress.toLowerCase(), tokenAddress.toLowerCase(), tokenSymbol, recipientCount, totalAmount, mode, chain, Math.floor(Date.now() / 1000), successCount, failedCount]
        });
        return { success: true };
    } catch (error) {
        console.error('[Airdrop] Failed to insert record:', error);
        return { success: false };
    }
}

export async function upsertAirdropProfile(
    address: string,
    amountWei: string,
    recipientCount: number,
    txCount: number
) {
    await initializeDatabase();
    const existing = await db.execute({
        sql: `SELECT * FROM airdrop_profiles WHERE LOWER(address) = LOWER(?)`,
        args: [address]
    });

    const now = Math.floor(Date.now() / 1000);

    if (existing.rows.length > 0) {
        const row = existing.rows[0];
        const oldTotal = BigInt(row.total_amount as string || '0');
        const newTotal = oldTotal + BigInt(amountWei);
        await db.execute({
            sql: `UPDATE airdrop_profiles SET
                  total_amount = ?,
                  total_recipients = total_recipients + ?,
                  total_airdrops = total_airdrops + 1,
                  total_tx = total_tx + ?,
                  last_airdrop = ?
                  WHERE LOWER(address) = LOWER(?)`,
            args: [newTotal.toString(), recipientCount, txCount, now, address]
        });
    } else {
        await db.execute({
            sql: `INSERT INTO airdrop_profiles (address, total_amount, total_recipients, total_airdrops, total_tx, first_airdrop, last_airdrop)
                  VALUES (?, ?, ?, 1, ?, ?, ?)`,
            args: [address.toLowerCase(), amountWei, recipientCount, txCount, now, now]
        });
    }
}

export async function getAirdropLeaderboard(limit = 20, offset = 0, token?: string) {
    await initializeDatabase();
    if (token) {
        // Filter by token: aggregate from airdrop_history
        const result = await db.execute({
            sql: `SELECT sender_address as address, 
                  CAST(SUM(CAST(total_amount AS REAL)) AS TEXT) as total_amount,
                  SUM(recipient_count) as total_recipients,
                  COUNT(*) as total_airdrops,
                  COUNT(*) as total_tx,
                  MIN(timestamp) as first_airdrop,
                  MAX(timestamp) as last_airdrop
                  FROM airdrop_history
                  WHERE LOWER(token_address) = LOWER(?)
                  GROUP BY LOWER(sender_address)
                  ORDER BY SUM(CAST(total_amount AS REAL)) DESC
                  LIMIT ? OFFSET ?`,
            args: [token, limit, offset]
        });
        return result.rows;
    }
    const result = await db.execute({
        sql: `SELECT * FROM airdrop_profiles ORDER BY LENGTH(total_amount) DESC, total_amount DESC LIMIT ? OFFSET ?`,
        args: [limit, offset]
    });
    return result.rows;
}

export async function getAirdropHistory(senderAddress: string, limit = 20) {
    await initializeDatabase();
    const result = await db.execute({
        sql: `SELECT * FROM airdrop_history WHERE LOWER(sender_address) = LOWER(?) ORDER BY timestamp DESC LIMIT ?`,
        args: [senderAddress, limit]
    });
    return result.rows;
}

export async function getAllAirdropHistory(limit = 50, token?: string) {
    await initializeDatabase();
    if (token) {
        const result = await db.execute({
            sql: `SELECT * FROM airdrop_history WHERE LOWER(token_address) = LOWER(?) ORDER BY timestamp DESC LIMIT ?`,
            args: [token, limit]
        });
        return result.rows;
    }
    const result = await db.execute({
        sql: `SELECT * FROM airdrop_history ORDER BY timestamp DESC LIMIT ?`,
        args: [limit]
    });
    return result.rows;
}

export async function getAirdropStats(token?: string) {
    await initializeDatabase();
    const tokenFilter = token ? `WHERE LOWER(token_address) = LOWER(?)` : ``;
    const args = token ? [token] : [];
    const result = await db.execute({
        sql: `SELECT
            COUNT(*) as total_airdrops,
            COALESCE(SUM(recipient_count), 0) as total_recipients,
            COALESCE(SUM(success_count), 0) as total_success,
            COUNT(DISTINCT sender_address) as unique_senders,
            COALESCE(SUM(CAST(total_amount AS REAL)), 0) as total_amount_raw
        FROM airdrop_history ${tokenFilter}`,
        args
    });
    const row: any = result.rows[0] || {};
    // Convert total_amount from wei (18 decimals) to human-readable
    const rawAmt = BigInt(Math.floor(Number(row.total_amount_raw || 0)));
    row.total_distributed = Number(rawAmt) / 1e18;
    return row;
}

export async function getAirdropAnalytics(token?: string) {
    await initializeDatabase();
    const tokenFilter = token ? `AND LOWER(token_address) = LOWER(?)` : ``;
    const tokenFilterWhere = token ? `WHERE LOWER(token_address) = LOWER(?)` : ``;
    const tokenArgs = token ? [token] : [];
    // Daily stats for last 14 days
    const daily = await db.execute({
        sql: `SELECT 
            DATE(timestamp, 'unixepoch') as day,
            COUNT(*) as count,
            COALESCE(SUM(recipient_count), 0) as recipients,
            COALESCE(SUM(success_count), 0) as successes
        FROM airdrop_history
        WHERE timestamp > (strftime('%s', 'now') - 14 * 86400) ${tokenFilter}
        GROUP BY day
        ORDER BY day ASC`,
        args: tokenArgs
    });
    // Top 5 senders
    const topSenders = await db.execute({
        sql: `SELECT 
            sender_address,
            COUNT(*) as count,
            COALESCE(SUM(recipient_count), 0) as total_recipients
        FROM airdrop_history
        ${tokenFilterWhere}
        GROUP BY sender_address
        ORDER BY count DESC
        LIMIT 5`,
        args: tokenArgs
    });
    return { daily: daily.rows, topSenders: topSenders.rows };
}
