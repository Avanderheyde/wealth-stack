import { NextResponse } from "next/server";
import { syncAll } from "@/lib/sync";

export async function POST() {
  try {
    const result = await syncAll();
    return NextResponse.json({ data: result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
