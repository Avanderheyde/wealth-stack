import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const items = db.prepare(
    "SELECT id, institution_id, institution_name, last_synced_at, created_at FROM plaid_items"
  ).all();
  return NextResponse.json({ data: items });
}
