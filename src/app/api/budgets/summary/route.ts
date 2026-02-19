import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const db = getDb();
  const summary = db.prepare(`
    SELECT b.id, b.amount as budget_amount,
      c.id as category_id, c.name as category_name, c.color as category_color, c.icon as category_icon,
      COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) as spent
    FROM budgets b
    JOIN categories c ON b.category_id = c.id
    LEFT JOIN transactions t ON t.category_id = c.id
      AND t.date >= (? || '-01') AND t.date < date((? || '-01'), '+1 month')
    WHERE b.month = ?
    GROUP BY b.id ORDER BY c.name
  `).all(month, month, month);
  return NextResponse.json({ data: summary });
}
