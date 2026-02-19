import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const items = db.prepare(`
    SELECT pi.id, pi.institution_name, pi.last_synced_at,
      sl.status as last_status, sl.error_message as last_error,
      sl.txns_added, sl.txns_modified, sl.txns_removed
    FROM plaid_items pi
    LEFT JOIN sync_log sl ON sl.id = (
      SELECT id FROM sync_log WHERE plaid_item_id = pi.id ORDER BY synced_at DESC LIMIT 1
    )
  `).all();
  return NextResponse.json({ data: items });
}
