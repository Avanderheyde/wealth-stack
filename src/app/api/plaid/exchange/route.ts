import { NextResponse } from "next/server";
import { getPlaidClient } from "@/lib/plaid";
import { getDb } from "@/lib/db";
import { encrypt } from "@/lib/crypto";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";

export async function POST(request: Request) {
  const { public_token } = await request.json();
  if (!public_token) {
    return NextResponse.json({ error: "public_token required" }, { status: 400 });
  }

  try {
    const client = getPlaidClient();
    const exchangeRes = await client.itemPublicTokenExchange({ public_token });
    const accessToken = exchangeRes.data.access_token;
    const itemId = exchangeRes.data.item_id;

    const itemRes = await client.itemGet({ access_token: accessToken });
    const institutionId = itemRes.data.item.institution_id ?? "";
    let institutionName = "";
    if (institutionId) {
      try {
        const instRes = await client.institutionsGetById({
          institution_id: institutionId,
          country_codes: ["US" as any],
        });
        institutionName = instRes.data.institution.name;
      } catch {
        institutionName = institutionId;
      }
    }

    const dataDir = process.env.DATA_DIR ?? "./data";
    const keyHex = fs.readFileSync(path.join(dataDir, "encryption.key"), "utf-8");
    const key = Buffer.from(keyHex, "hex");
    const encryptedToken = encrypt(accessToken, key);

    const db = getDb();
    db.prepare(
      "INSERT INTO plaid_items (id, institution_id, institution_name, access_token) VALUES (?, ?, ?, ?)"
    ).run(itemId, institutionId, institutionName, encryptedToken);

    const accountsRes = await client.accountsGet({ access_token: accessToken });
    const insertAccount = db.prepare(
      `INSERT OR REPLACE INTO accounts
       (id, plaid_item_id, plaid_account_id, name, official_name, type, subtype, mask, current_balance, available_balance, currency, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`
    );
    for (const acct of accountsRes.data.accounts) {
      insertAccount.run(
        uuid(), itemId, acct.account_id, acct.name, acct.official_name ?? null,
        acct.type, acct.subtype ?? null, acct.mask ?? null,
        acct.balances.current ?? 0, acct.balances.available ?? null,
        acct.balances.iso_currency_code ?? "USD"
      );
    }

    return NextResponse.json({
      data: { item_id: itemId, institution_name: institutionName, accounts_linked: accountsRes.data.accounts.length },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data?.error_message ?? error.message }, { status: 500 });
  }
}
