import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();

  const fields: string[] = [];
  const values: any[] = [];
  if (body.name !== undefined) { fields.push("name = ?"); values.push(body.name); }
  if (body.color !== undefined) { fields.push("color = ?"); values.push(body.color); }
  if (body.icon !== undefined) { fields.push("icon = ?"); values.push(body.icon); }
  if (body.plaid_mappings !== undefined) { fields.push("plaid_mappings = ?"); values.push(JSON.stringify(body.plaid_mappings)); }

  if (fields.length > 0) {
    values.push(id);
    db.prepare("UPDATE categories SET " + fields.join(", ") + " WHERE id = ?").run(...values);
  }
  return NextResponse.json({ data: { success: true } });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const uncategorized = db.prepare("SELECT id FROM categories WHERE name = 'Uncategorized'").get() as { id: number };
  db.prepare("UPDATE transactions SET category_id = ? WHERE category_id = ?").run(uncategorized.id, id);
  db.prepare("DELETE FROM budgets WHERE category_id = ?").run(id);
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
