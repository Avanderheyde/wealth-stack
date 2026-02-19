import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const period = searchParams.get("period") ?? "6m";
  const daysBack = period === "1y" ? 365 : period === "all" ? 36500 : 180;

  const db = getDb();
  const snapshots = db.prepare(
    "SELECT * FROM net_worth_snapshots WHERE date >= date('now', '-' || ? || ' days') ORDER BY date ASC"
  ).all(daysBack);

  return NextResponse.json({ data: snapshots });
}
