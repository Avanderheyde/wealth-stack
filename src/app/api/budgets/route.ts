import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const db = getDb();
  const budgets = db.prepare(
    `SELECT b.*, c.name as category_name, c.color as category_color, c.icon as category_icon
     FROM budgets b JOIN categories c ON b.category_id = c.id WHERE b.month = ? ORDER BY c.name`
  ).all(month);
  return NextResponse.json({ data: budgets });
}

export async function POST(request: Request) {
  const { category_id, amount, month } = await request.json();
  if (!category_id || amount === undefined || !month) {
    return NextResponse.json({ error: "category_id, amount, and month required" }, { status: 400 });
  }
  const db = getDb();
  const result = db.prepare(
    "INSERT INTO budgets (category_id, amount, month) VALUES (?, ?, ?) ON CONFLICT(category_id, month) DO UPDATE SET amount = ?"
  ).run(category_id, amount, month, amount);
  return NextResponse.json({ data: { id: result.lastInsertRowid } }, { status: 201 });
}
