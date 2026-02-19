import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { resetPlaidClient } from "@/lib/plaid";

export function GET() {
  const db = getDb();
  const clientId = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_client_id'").get() as { value: string } | undefined;
  const env = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_env'").get() as { value: string } | undefined;
  const hasSecret = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_secret'").get() as { value: string } | undefined;

  // Fall back to env vars if not in DB
  const resolvedClientId = clientId?.value || process.env.PLAID_CLIENT_ID || "";
  const resolvedEnv = env?.value || process.env.PLAID_ENV || "development";

  return NextResponse.json({
    data: {
      client_id: resolvedClientId ? resolvedClientId.slice(0, 6) + "..." : "",
      has_secret: !!(hasSecret?.value || process.env.PLAID_SECRET),
      env: resolvedEnv,
    },
  });
}

export async function POST(request: Request) {
  const { client_id, secret, env } = await request.json();

  if (!client_id || !secret) {
    return NextResponse.json({ error: "client_id and secret are required" }, { status: 400 });
  }

  const db = getDb();
  const upsert = db.prepare("INSERT OR REPLACE INTO app_config (key, value) VALUES (?, ?)");
  upsert.run("plaid_client_id", client_id);
  upsert.run("plaid_secret", secret);
  upsert.run("plaid_env", env || "development");

  // Reset the cached Plaid client so it picks up new credentials
  resetPlaidClient();

  return NextResponse.json({ data: { success: true } });
}
