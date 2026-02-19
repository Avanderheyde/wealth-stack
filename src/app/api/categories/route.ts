import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const categories = db.prepare("SELECT * FROM categories ORDER BY name").all();
  return NextResponse.json({ data: categories });
}

export async function POST(request: Request) {
  const { name, parent_id, color, icon, plaid_mappings } = await request.json();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const db = getDb();
  const result = db.prepare(
    "INSERT INTO categories (name, parent_id, color, icon, plaid_mappings) VALUES (?, ?, ?, ?, ?)"
  ).run(name, parent_id ?? null, color ?? "#6B7280", icon ?? null, JSON.stringify(plaid_mappings ?? []));

  return NextResponse.json({ data: { id: result.lastInsertRowid } }, { status: 201 });
}
