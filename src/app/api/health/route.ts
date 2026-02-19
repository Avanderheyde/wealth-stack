import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ status: "ok", app: "wealthstack", version: "1.0.0" });
}
