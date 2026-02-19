import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = Math.min(parseInt(searchParams.get("limit") ?? "50", 10), 200);
  const account = searchParams.get("account");
  const category = searchParams.get("category");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const search = searchParams.get("search");
  const sort = searchParams.get("sort") ?? "date";
  const order = searchParams.get("order") ?? "desc";

  const conditions: string[] = [];
  const params: any[] = [];

  if (account) { conditions.push("t.account_id = ?"); params.push(account); }
  if (category) { conditions.push("t.category_id = ?"); params.push(category); }
  if (from) { conditions.push("t.date >= ?"); params.push(from); }
  if (to) { conditions.push("t.date <= ?"); params.push(to); }
  if (search) { conditions.push("t.name LIKE ?"); params.push("%" + search + "%"); }

  const where = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
  const sortCol = ["date", "amount", "name"].includes(sort) ? sort : "date";
  const sortDir = order === "asc" ? "ASC" : "DESC";

  const db = getDb();
  const total = db.prepare("SELECT COUNT(*) as c FROM transactions t " + where).get(...params) as { c: number };
  const offset = (page - 1) * limit;
  const rows = db.prepare(
    `SELECT t.*, c.name as category_name, c.color as category_color, c.icon as category_icon,
            a.name as account_name, a.mask as account_mask
     FROM transactions t
     LEFT JOIN categories c ON t.category_id = c.id
     LEFT JOIN accounts a ON t.account_id = a.id
     ${where} ORDER BY t.${sortCol} ${sortDir} LIMIT ? OFFSET ?`
  ).all(...params, limit, offset);

  return NextResponse.json({ data: rows, total: total.c, page, pages: Math.ceil(total.c / limit) });
}
