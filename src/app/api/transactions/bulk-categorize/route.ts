import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const { transaction_ids, category_id } = await request.json();
  if (!Array.isArray(transaction_ids) || !category_id) {
    return NextResponse.json({ error: "transaction_ids and category_id required" }, { status: 400 });
  }
  if (transaction_ids.length > 500) {
    return NextResponse.json({ error: "Maximum 500 transactions per batch" }, { status: 400 });
  }
  const db = getDb();
  const placeholders = transaction_ids.map(() => "?").join(",");
  db.prepare("UPDATE transactions SET category_id = ? WHERE id IN (" + placeholders + ")").run(category_id, ...transaction_ids);
  return NextResponse.json({ data: { updated: transaction_ids.length } });
}
