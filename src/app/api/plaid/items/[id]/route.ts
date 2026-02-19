import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  db.prepare("DELETE FROM transactions WHERE account_id IN (SELECT id FROM accounts WHERE plaid_item_id = ?)").run(id);
  db.prepare("DELETE FROM accounts WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM sync_log WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM plaid_items WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
