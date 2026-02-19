import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getPlaidClient } from "@/lib/plaid";
import { decrypt } from "@/lib/crypto";
import fs from "fs";
import path from "path";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();

  // Revoke access token on Plaid's side
  const item = db.prepare("SELECT access_token FROM plaid_items WHERE id = ?").get(id) as { access_token: string } | undefined;
  if (item) {
    try {
      const dataDir = process.env.DATA_DIR ?? "./data";
      const keyHex = fs.readFileSync(path.join(dataDir, "encryption.key"), "utf-8");
      const key = Buffer.from(keyHex, "hex");
      const accessToken = decrypt(item.access_token, key);
      const client = getPlaidClient();
      await client.itemRemove({ access_token: accessToken });
    } catch {
      // Continue with local deletion even if Plaid revocation fails
    }
  }

  db.prepare("DELETE FROM transactions WHERE account_id IN (SELECT id FROM accounts WHERE plaid_item_id = ?)").run(id);
  db.prepare("DELETE FROM accounts WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM sync_log WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM plaid_items WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
