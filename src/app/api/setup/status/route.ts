import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const config = db.prepare("SELECT value FROM app_config WHERE key = 'setup_complete'").get() as { value: string } | undefined;
  return NextResponse.json({ data: { setup_complete: config?.value === "true" } });
}
