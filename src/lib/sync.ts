import { getDb } from "./db";
import { getPlaidClient } from "./plaid";
import { decrypt } from "./crypto";
import { autoCategorize } from "./categories";
import type { PlaidItem, Category } from "./types";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";

let syncing = false;

export async function syncItem(itemId: string): Promise<{ added: number; modified: number; removed: number }> {
  const db = getDb();
  const client = getPlaidClient();

  const item = db.prepare("SELECT * FROM plaid_items WHERE id = ?").get(itemId) as PlaidItem;
  if (!item) throw new Error("Item not found: " + itemId);

  const dataDir = process.env.DATA_DIR ?? "./data";
  const keyHex = fs.readFileSync(path.join(dataDir, "encryption.key"), "utf-8");
  const key = Buffer.from(keyHex, "hex");
  const accessToken = decrypt(item.access_token, key);

  const accounts = db.prepare("SELECT id, plaid_account_id FROM accounts WHERE plaid_item_id = ?").all(itemId) as { id: string; plaid_account_id: string }[];
  const accountMap = new Map(accounts.map((a) => [a.plaid_account_id, a.id]));

  // Cache categories once for the entire sync
  const categories = db.prepare("SELECT * FROM categories").all() as Category[];

  let cursor = item.cursor ?? undefined;
  let totalAdded = 0, totalModified = 0, totalRemoved = 0;
  let hasMore = true;

  while (hasMore) {
    const response = await client.transactionsSync({ access_token: accessToken, cursor });
    const { added, modified, removed, next_cursor, has_more } = response.data;

    const insertTxn = db.prepare(
      `INSERT OR IGNORE INTO transactions (id, account_id, plaid_txn_id, date, name, amount, category_id, plaid_category, pending)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const txn of added) {
      const accountId = accountMap.get(txn.account_id);
      if (!accountId) continue;
      const plaidCat = txn.personal_finance_category?.primary ?? txn.category?.join(" > ") ?? "";
      insertTxn.run(uuid(), accountId, txn.transaction_id, txn.date, txn.name, txn.amount, autoCategorize(plaidCat, categories), plaidCat, txn.pending ? 1 : 0);
    }

    const updateTxn = db.prepare("UPDATE transactions SET date = ?, name = ?, amount = ?, plaid_category = ?, pending = ? WHERE plaid_txn_id = ?");
    for (const txn of modified) {
      const plaidCat = txn.personal_finance_category?.primary ?? txn.category?.join(" > ") ?? "";
      updateTxn.run(txn.date, txn.name, txn.amount, plaidCat, txn.pending ? 1 : 0, txn.transaction_id);
    }

    const deleteTxn = db.prepare("DELETE FROM transactions WHERE plaid_txn_id = ?");
    for (const txn of removed) {
      deleteTxn.run(txn.transaction_id);
    }

    totalAdded += added.length;
    totalModified += modified.length;
    totalRemoved += removed.length;
    cursor = next_cursor;
    hasMore = has_more;
  }

  db.prepare("UPDATE plaid_items SET cursor = ?, last_synced_at = datetime('now') WHERE id = ?").run(cursor, itemId);

  const balancesRes = await client.accountsGet({ access_token: accessToken });
  const updateBalance = db.prepare("UPDATE accounts SET current_balance = ?, available_balance = ?, updated_at = datetime('now') WHERE plaid_account_id = ?");
  for (const acct of balancesRes.data.accounts) {
    updateBalance.run(acct.balances.current ?? 0, acct.balances.available ?? null, acct.account_id);
  }

  db.prepare("INSERT INTO sync_log (plaid_item_id, txns_added, txns_modified, txns_removed, status) VALUES (?, ?, ?, ?, 'success')").run(itemId, totalAdded, totalModified, totalRemoved);

  return { added: totalAdded, modified: totalModified, removed: totalRemoved };
}

export async function syncAll(): Promise<{ results: Record<string, any> }> {
  if (syncing) return { results: { skipped: "sync already in progress" } };
  syncing = true;
  try {
    const db = getDb();
    const items = db.prepare("SELECT id, institution_name FROM plaid_items").all() as Pick<PlaidItem, "id" | "institution_name">[];

    const results: Record<string, any> = {};
    for (const item of items) {
      try {
        results[item.institution_name] = await syncItem(item.id);
      } catch (error: any) {
        results[item.institution_name] = { error: error.message };
        db.prepare("INSERT INTO sync_log (plaid_item_id, status, error_message) VALUES (?, 'error', ?)").run(item.id, error.message);
      }
    }

    snapshotNetWorth();
    return { results };
  } finally {
    syncing = false;
  }
}

function snapshotNetWorth() {
  const db = getDb();
  const today = new Date().toISOString().split("T")[0];
  const sums = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'depository' THEN current_balance ELSE 0 END), 0) as cash,
      COALESCE(SUM(CASE WHEN type = 'investment' THEN current_balance ELSE 0 END), 0) as investments,
      COALESCE(SUM(CASE WHEN type = 'credit' THEN current_balance ELSE 0 END), 0) as credit,
      COALESCE(SUM(CASE WHEN type = 'loan' THEN current_balance ELSE 0 END), 0) as loans
    FROM accounts WHERE hidden = 0
  `).get() as { cash: number; investments: number; credit: number; loans: number };

  const total = sums.cash + sums.investments - sums.credit - sums.loans;
  db.prepare("INSERT OR REPLACE INTO net_worth_snapshots (date, cash, investments, credit, loans, total) VALUES (?, ?, ?, ?, ?, ?)").run(today, sums.cash, sums.investments, sums.credit, sums.loans, total);
}
