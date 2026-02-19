import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { deriveKey } from "@/lib/crypto";
import fs from "fs";
import path from "path";

export async function POST(request: Request) {
  const { passphrase } = await request.json();

  if (!passphrase || passphrase.length < 8) {
    return NextResponse.json({ error: "Passphrase must be at least 8 characters" }, { status: 400 });
  }

  const key = deriveKey(passphrase);
  const dataDir = process.env.DATA_DIR ?? "./data";
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, "encryption.key"), key.toString("hex"));

  const db = getDb();
  db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES ('setup_complete', 'true')").run();

  return NextResponse.json({ data: { success: true } });
}
