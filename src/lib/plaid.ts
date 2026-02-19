import { Configuration, PlaidApi, PlaidEnvironments, Products, CountryCode } from "plaid";
import { getDb } from "./db";

let client: PlaidApi | null = null;

function getPlaidConfig(): { clientId: string; secret: string; env: string } {
  // Check app_config DB first, then fall back to env vars
  try {
    const db = getDb();
    const clientIdRow = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_client_id'").get() as { value: string } | undefined;
    const secretRow = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_secret'").get() as { value: string } | undefined;
    const envRow = db.prepare("SELECT value FROM app_config WHERE key = 'plaid_env'").get() as { value: string } | undefined;

    const clientId = clientIdRow?.value || process.env.PLAID_CLIENT_ID;
    const secret = secretRow?.value || process.env.PLAID_SECRET;
    const env = envRow?.value || process.env.PLAID_ENV || "development";

    return { clientId: clientId ?? "", secret: secret ?? "", env };
  } catch {
    // DB not ready yet, use env vars
    return {
      clientId: process.env.PLAID_CLIENT_ID ?? "",
      secret: process.env.PLAID_SECRET ?? "",
      env: process.env.PLAID_ENV ?? "development",
    };
  }
}

export function getPlaidClient(): PlaidApi {
  if (client) return client;

  const { clientId, secret, env } = getPlaidConfig();

  if (!clientId || !secret) {
    throw new Error("PLAID_CLIENT_ID and PLAID_SECRET must be set. Configure them in Settings.");
  }

  const config = new Configuration({
    basePath: PlaidEnvironments[env] ?? PlaidEnvironments.development,
    baseOptions: {
      headers: {
        "PLAID-CLIENT-ID": clientId,
        "PLAID-SECRET": secret,
      },
    },
  });

  client = new PlaidApi(config);
  return client;
}

export function resetPlaidClient(): void {
  client = null;
}

export { Products, CountryCode };
