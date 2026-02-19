import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { SankeyData } from "@/lib/types";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const db = getDb();

  const income = db.prepare(`
    SELECT c.name as category_name, ABS(SUM(t.amount)) as total
    FROM transactions t JOIN categories c ON t.category_id = c.id
    WHERE t.amount < 0 AND t.date >= (? || '-01') AND t.date < date((? || '-01'), '+1 month')
    GROUP BY c.id HAVING total > 0 ORDER BY total DESC
  `).all(month, month) as { category_name: string; total: number }[];

  const expenses = db.prepare(`
    SELECT c.name as category_name, SUM(t.amount) as total
    FROM transactions t JOIN categories c ON t.category_id = c.id
    WHERE t.amount > 0 AND t.date >= (? || '-01') AND t.date < date((? || '-01'), '+1 month')
    GROUP BY c.id HAVING total > 0 ORDER BY total DESC
  `).all(month, month) as { category_name: string; total: number }[];

  const nodes: { name: string }[] = [];
  const links: { source: number; target: number; value: number }[] = [];

  for (const inc of income) nodes.push({ name: inc.category_name });
  const hubIndex = nodes.length;
  nodes.push({ name: "Total Income" });
  for (const exp of expenses) nodes.push({ name: exp.category_name });

  for (let i = 0; i < income.length; i++) {
    links.push({ source: i, target: hubIndex, value: income[i].total });
  }
  for (let i = 0; i < expenses.length; i++) {
    links.push({ source: hubIndex, target: hubIndex + 1 + i, value: expenses[i].total });
  }

  return NextResponse.json({ data: { nodes, links } as SankeyData });
}
