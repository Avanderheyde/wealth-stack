# WealthStack Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a self-hosted NerdWallet/Monarch alternative that runs as a SelfStack app with Plaid integration.

**Architecture:** Single Next.js container with SQLite. App Router for pages and API routes. node-cron for periodic Plaid sync. All data in one Docker volume.

**Tech Stack:** Next.js 14 (App Router), TypeScript, better-sqlite3, Plaid Node SDK, node-cron, Recharts, d3-sankey, TanStack Table, Tailwind CSS

**Design doc:** `docs/plans/2026-02-18-wealthstack-design.md`

---

## Phase 1: Project Foundation

### Task 1: Initialize Next.js project

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `.gitignore`
- Create: `src/app/layout.tsx`, `src/app/page.tsx`

**Step 1: Scaffold Next.js project**

Run:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --no-import-alias --use-npm
```

**Step 2: Install dependencies**

Run:
```bash
npm install better-sqlite3 plaid node-cron recharts d3-sankey @tanstack/react-table uuid
npm install -D @types/better-sqlite3 @types/node-cron @types/d3-sankey @types/uuid vitest
```

**Step 3: Configure Next.js for standalone output**

In `next.config.ts`:
```typescript
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
```

**Step 4: Add vitest config**

Create `vitest.config.ts`:
```typescript
import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
```

Add to `package.json` scripts:
```json
"test": "vitest run",
"test:watch": "vitest"
```

**Step 5: Verify project builds**

Run: `npm run build`
Expected: Build succeeds

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: initialize Next.js project with dependencies"
```

---

### Task 2: TypeScript types

**Files:**
- Create: `src/lib/types.ts`

**Step 1: Write all shared types**

```typescript
export interface PlaidItem {
  id: string;
  institution_id: string;
  institution_name: string;
  access_token: string;
  cursor: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface Account {
  id: string;
  plaid_item_id: string;
  plaid_account_id: string;
  name: string;
  official_name: string | null;
  type: string;
  subtype: string | null;
  mask: string | null;
  current_balance: number;
  available_balance: number | null;
  currency: string;
  hidden: number;
  updated_at: string;
}

export type AccountGroup = "cash" | "investments" | "credit" | "loans";

export interface GroupedAccounts {
  cash: Account[];
  investments: Account[];
  credit: Account[];
  loans: Account[];
}

export interface Transaction {
  id: string;
  account_id: string;
  plaid_txn_id: string;
  date: string;
  name: string;
  amount: number;
  category_id: number | null;
  plaid_category: string | null;
  pending: number;
  notes: string | null;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  parent_id: number | null;
  color: string;
  icon: string;
  plaid_mappings: string;
}

export interface Budget {
  id: number;
  category_id: number;
  amount: number;
  month: string;
  created_at: string;
}

export interface SyncLogEntry {
  id: number;
  plaid_item_id: string;
  synced_at: string;
  txns_added: number;
  txns_modified: number;
  txns_removed: number;
  status: "success" | "error";
  error_message: string | null;
}

export interface NetWorthSnapshot {
  date: string;
  cash: number;
  investments: number;
  credit: number;
  loans: number;
  total: number;
}

export interface BudgetSummary {
  category_id: number;
  category_name: string;
  category_color: string;
  category_icon: string;
  budget_amount: number;
  spent: number;
}

export interface SankeyData {
  nodes: { name: string }[];
  links: { source: number; target: number; value: number }[];
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pages: number;
}

export const ACCOUNT_TYPE_MAP: Record<string, AccountGroup> = {
  depository: "cash",
  investment: "investments",
  credit: "credit",
  loan: "loans",
};
```

**Step 2: Commit**

```bash
git add src/lib/types.ts
git commit -m "feat: add shared TypeScript types"
```

---

### Task 3: SQLite database connection and migrations

**Files:**
- Create: `src/lib/db.ts`
- Create: `src/lib/db.test.ts`

**Step 1: Write the failing test**

```typescript
// src/lib/db.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { getDb, closeDb } from "./db";

describe("database", () => {
  afterEach(() => {
    closeDb();
  });

  it("creates all tables on initialization", () => {
    const db = getDb(":memory:");
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
      .all() as { name: string }[];
    const names = tables.map((t) => t.name);

    expect(names).toContain("plaid_items");
    expect(names).toContain("accounts");
    expect(names).toContain("transactions");
    expect(names).toContain("categories");
    expect(names).toContain("budgets");
    expect(names).toContain("sync_log");
    expect(names).toContain("net_worth_snapshots");
  });

  it("is idempotent", () => {
    const db = getDb(":memory:");
    expect(() => getDb(":memory:")).not.toThrow();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/db.test.ts`
Expected: FAIL - cannot find module `./db`

**Step 3: Write implementation**

```typescript
// src/lib/db.ts
import Database from "better-sqlite3";
import path from "path";

let db: Database.Database | null = null;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS plaid_items (
  id TEXT PRIMARY KEY,
  institution_id TEXT,
  institution_name TEXT,
  access_token TEXT,
  cursor TEXT,
  last_synced_at TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  plaid_item_id TEXT REFERENCES plaid_items(id),
  plaid_account_id TEXT,
  name TEXT,
  official_name TEXT,
  type TEXT,
  subtype TEXT,
  mask TEXT,
  current_balance REAL DEFAULT 0,
  available_balance REAL,
  currency TEXT DEFAULT 'USD',
  hidden INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  parent_id INTEGER REFERENCES categories(id),
  color TEXT DEFAULT '#6B7280',
  icon TEXT DEFAULT '📁',
  plaid_mappings TEXT DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT REFERENCES accounts(id),
  plaid_txn_id TEXT UNIQUE,
  date TEXT,
  name TEXT,
  amount REAL,
  category_id INTEGER REFERENCES categories(id),
  plaid_category TEXT,
  pending INTEGER DEFAULT 0,
  notes TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS budgets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_id INTEGER REFERENCES categories(id),
  amount REAL NOT NULL,
  month TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  UNIQUE(category_id, month)
);

CREATE TABLE IF NOT EXISTS sync_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  plaid_item_id TEXT REFERENCES plaid_items(id),
  synced_at TEXT DEFAULT (datetime('now')),
  txns_added INTEGER DEFAULT 0,
  txns_modified INTEGER DEFAULT 0,
  txns_removed INTEGER DEFAULT 0,
  status TEXT DEFAULT 'success',
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  cash REAL DEFAULT 0,
  investments REAL DEFAULT 0,
  credit REAL DEFAULT 0,
  loans REAL DEFAULT 0,
  total REAL DEFAULT 0,
  UNIQUE(date)
);

CREATE TABLE IF NOT EXISTS app_config (
  key TEXT PRIMARY KEY,
  value TEXT
);
`;

const DEFAULT_CATEGORIES = [
  { name: "Income", color: "#10B981", icon: "💰", plaid_mappings: '["Income","Transfer > Deposit"]' },
  { name: "Groceries", color: "#F59E0B", icon: "🛒", plaid_mappings: '["Food and Drink > Groceries"]' },
  { name: "Dining", color: "#EF4444", icon: "🍽", plaid_mappings: '["Food and Drink > Restaurants","Food and Drink > Coffee Shop"]' },
  { name: "Transportation", color: "#3B82F6", icon: "🚗", plaid_mappings: '["Transportation > Gas","Transportation > Parking","Transportation > Ride Share"]' },
  { name: "Housing", color: "#8B5CF6", icon: "🏠", plaid_mappings: '["Rent","Mortgage"]' },
  { name: "Utilities", color: "#06B6D4", icon: "⚡", plaid_mappings: '["Utilities"]' },
  { name: "Subscriptions", color: "#EC4899", icon: "📱", plaid_mappings: '["Service > Subscription"]' },
  { name: "Shopping", color: "#F97316", icon: "🛍", plaid_mappings: '["Shops"]' },
  { name: "Health", color: "#14B8A6", icon: "🏥", plaid_mappings: '["Healthcare"]' },
  { name: "Entertainment", color: "#A855F7", icon: "🎬", plaid_mappings: '["Entertainment","Recreation"]' },
  { name: "Travel", color: "#0EA5E9", icon: "✈️", plaid_mappings: '["Travel"]' },
  { name: "Transfer", color: "#6B7280", icon: "🔄", plaid_mappings: '["Transfer"]' },
  { name: "Uncategorized", color: "#9CA3AF", icon: "❓", plaid_mappings: '[]' },
];

export function getDb(dbPath?: string): Database.Database {
  if (db) return db;

  const resolvedPath =
    dbPath ?? path.join(process.env.DATA_DIR ?? "./data", "wealthstack.db");

  db = new Database(resolvedPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.exec(SCHEMA);

  const count = db.prepare("SELECT COUNT(*) as c FROM categories").get() as { c: number };
  if (count.c === 0) {
    const insert = db.prepare(
      "INSERT INTO categories (name, color, icon, plaid_mappings) VALUES (?, ?, ?, ?)"
    );
    for (const cat of DEFAULT_CATEGORIES) {
      insert.run(cat.name, cat.color, cat.icon, cat.plaid_mappings);
    }
  }

  return db;
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
```

**Step 4: Run test to verify it passes**

Run: `npx vitest run src/lib/db.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/db.ts src/lib/db.test.ts
git commit -m "feat: SQLite database with schema and default categories"
```

---

### Task 4: Crypto module for encrypting Plaid tokens

**Files:**
- Create: `src/lib/crypto.ts`
- Create: `src/lib/crypto.test.ts`

**Step 1: Write failing tests**

```typescript
// src/lib/crypto.test.ts
import { describe, it, expect } from "vitest";
import { encrypt, decrypt, deriveKey } from "./crypto";

describe("crypto", () => {
  const passphrase = "test-passphrase-123";

  it("encrypts and decrypts a string", () => {
    const key = deriveKey(passphrase);
    const plaintext = "access-sandbox-abc123";
    const encrypted = encrypt(plaintext, key);
    expect(encrypted).not.toBe(plaintext);
    expect(encrypted).toContain(":");
    const decrypted = decrypt(encrypted, key);
    expect(decrypted).toBe(plaintext);
  });

  it("produces different ciphertext each time", () => {
    const key = deriveKey(passphrase);
    const a = encrypt("secret", key);
    const b = encrypt("secret", key);
    expect(a).not.toBe(b);
  });

  it("fails to decrypt with wrong key", () => {
    const key1 = deriveKey("passphrase-one");
    const key2 = deriveKey("passphrase-two");
    const encrypted = encrypt("secret", key1);
    expect(() => decrypt(encrypted, key2)).toThrow();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/crypto.test.ts`
Expected: FAIL

**Step 3: Write implementation**

```typescript
// src/lib/crypto.ts
import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 16;
const SALT = "wealthstack-v1";

export function deriveKey(passphrase: string): Buffer {
  return crypto.scryptSync(passphrase, SALT, 32);
}

export function encrypt(plaintext: string, key: Buffer): string {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");
  const tag = cipher.getAuthTag().toString("hex");
  return `${iv.toString("hex")}:${encrypted}:${tag}`;
}

export function decrypt(ciphertext: string, key: Buffer): string {
  const [ivHex, encryptedHex, tagHex] = ciphertext.split(":");
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}
```

**Step 4: Run tests**

Run: `npx vitest run src/lib/crypto.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/crypto.ts src/lib/crypto.test.ts
git commit -m "feat: AES-256-GCM crypto module for Plaid token encryption"
```

---

### Task 5: Plaid client wrapper

**Files:**
- Create: `src/lib/plaid.ts`

**Step 1: Write Plaid client wrapper**

```typescript
// src/lib/plaid.ts
import { Configuration, PlaidApi, PlaidEnvironments, Products, CountryCode } from "plaid";

let client: PlaidApi | null = null;

export function getPlaidClient(): PlaidApi {
  if (client) return client;

  const clientId = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  const env = process.env.PLAID_ENV ?? "development";

  if (!clientId || !secret) {
    throw new Error("PLAID_CLIENT_ID and PLAID_SECRET must be set");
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
```

**Step 2: Commit**

```bash
git add src/lib/plaid.ts
git commit -m "feat: Plaid client wrapper"
```

---

## Phase 2: API Routes - Setup and Plaid

### Task 6: Health check and setup APIs

**Files:**
- Create: `src/app/api/health/route.ts`
- Create: `src/app/api/setup/status/route.ts`
- Create: `src/app/api/setup/complete/route.ts`

**Step 1: Health check**

```typescript
// src/app/api/health/route.ts
import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ status: "ok", app: "wealthstack", version: "1.0.0" });
}
```

**Step 2: Setup status**

```typescript
// src/app/api/setup/status/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const config = db.prepare("SELECT value FROM app_config WHERE key = 'setup_complete'").get() as { value: string } | undefined;
  return NextResponse.json({ data: { setup_complete: config?.value === "true" } });
}
```

**Step 3: Setup complete**

```typescript
// src/app/api/setup/complete/route.ts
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
```

**Step 4: Commit**

```bash
git add src/app/api/health/ src/app/api/setup/
git commit -m "feat: health check and setup API routes"
```

---

### Task 7: Plaid Link token and exchange APIs

**Files:**
- Create: `src/app/api/plaid/link-token/route.ts`
- Create: `src/app/api/plaid/exchange/route.ts`
- Create: `src/app/api/plaid/items/route.ts`
- Create: `src/app/api/plaid/items/[id]/route.ts`

**Step 1: Link token endpoint**

```typescript
// src/app/api/plaid/link-token/route.ts
import { NextResponse } from "next/server";
import { getPlaidClient, Products, CountryCode } from "@/lib/plaid";

export async function POST() {
  try {
    const client = getPlaidClient();
    const response = await client.linkTokenCreate({
      user: { client_user_id: "wealthstack-user" },
      client_name: "WealthStack",
      products: [Products.Transactions],
      country_codes: [CountryCode.Us],
      language: "en",
    });
    return NextResponse.json({ data: { link_token: response.data.link_token } });
  } catch (error: any) {
    return NextResponse.json({ error: error.response?.data?.error_message ?? error.message }, { status: 500 });
  }
}
```

**Step 2: Exchange endpoint**

```typescript
// src/app/api/plaid/exchange/route.ts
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
```

**Step 3: List and delete plaid items**

```typescript
// src/app/api/plaid/items/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const items = db.prepare(
    "SELECT id, institution_id, institution_name, last_synced_at, created_at FROM plaid_items"
  ).all();
  return NextResponse.json({ data: items });
}
```

```typescript
// src/app/api/plaid/items/[id]/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  db.prepare("DELETE FROM transactions WHERE account_id IN (SELECT id FROM accounts WHERE plaid_item_id = ?)").run(id);
  db.prepare("DELETE FROM accounts WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM sync_log WHERE plaid_item_id = ?").run(id);
  db.prepare("DELETE FROM plaid_items WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
```

**Step 4: Commit**

```bash
git add src/app/api/plaid/
git commit -m "feat: Plaid Link token, exchange, and items API routes"
```

---

## Phase 3: Sync Engine

### Task 8: Auto-categorization logic

**Files:**
- Create: `src/lib/categories.ts`
- Create: `src/lib/categories.test.ts`

**Step 1: Write failing tests**

```typescript
// src/lib/categories.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { getDb, closeDb } from "./db";
import { autoCategorize } from "./categories";

describe("autoCategorize", () => {
  beforeEach(() => { getDb(":memory:"); });
  afterEach(() => { closeDb(); });

  it("maps a Plaid category to a WealthStack category", () => {
    const categoryId = autoCategorize("Food and Drink > Restaurants");
    const db = getDb();
    const cat = db.prepare("SELECT name FROM categories WHERE id = ?").get(categoryId) as { name: string };
    expect(cat.name).toBe("Dining");
  });

  it("returns Uncategorized for unknown Plaid categories", () => {
    const categoryId = autoCategorize("Something > Unknown");
    const db = getDb();
    const cat = db.prepare("SELECT name FROM categories WHERE id = ?").get(categoryId) as { name: string };
    expect(cat.name).toBe("Uncategorized");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/categories.test.ts`
Expected: FAIL

**Step 3: Write implementation**

```typescript
// src/lib/categories.ts
import { getDb } from "./db";
import type { Category } from "./types";

export function autoCategorize(plaidCategory: string): number {
  const db = getDb();
  const categories = db.prepare("SELECT * FROM categories").all() as Category[];

  for (const cat of categories) {
    const mappings: string[] = JSON.parse(cat.plaid_mappings);
    for (const mapping of mappings) {
      if (plaidCategory.startsWith(mapping) || plaidCategory === mapping) {
        return cat.id;
      }
    }
  }

  const uncategorized = categories.find((c) => c.name === "Uncategorized");
  return uncategorized?.id ?? categories[categories.length - 1].id;
}
```

**Step 4: Run tests**

Run: `npx vitest run src/lib/categories.test.ts`
Expected: PASS

**Step 5: Commit**

```bash
git add src/lib/categories.ts src/lib/categories.test.ts
git commit -m "feat: auto-categorization logic for Plaid transactions"
```

---

### Task 9: Transaction sync logic

**Files:**
- Create: `src/lib/sync.ts`

**Step 1: Write sync module**

```typescript
// src/lib/sync.ts
import { getDb } from "./db";
import { getPlaidClient } from "./plaid";
import { decrypt } from "./crypto";
import { autoCategorize } from "./categories";
import type { PlaidItem } from "./types";
import { v4 as uuid } from "uuid";
import fs from "fs";
import path from "path";

export async function syncItem(itemId: string): Promise<{ added: number; modified: number; removed: number }> {
  const db = getDb();
  const client = getPlaidClient();

  const item = db.prepare("SELECT * FROM plaid_items WHERE id = ?").get(itemId) as PlaidItem;
  if (!item) throw new Error("Item not found: " + itemId);

  const dataDir = process.env.DATA_DIR ?? "./data";
  const keyHex = fs.readFileSync(path.join(dataDir, "encryption.key"), "utf-8");
  const key = Buffer.from(keyHex, "hex");
  const accessToken = decrypt(item.access_token, key);

  const accounts = db.prepare("SELECT id, plaid_account_id FROM accounts WHERE plaid_item_id = ?").all(itemId) as { id: string; plaid_account_id: string }[];
  const accountMap = new Map(accounts.map((a) => [a.plaid_account_id, a.id]));

  let cursor = item.cursor ?? undefined;
  let totalAdded = 0, totalModified = 0, totalRemoved = 0;
  let hasMore = true;

  while (hasMore) {
    const response = await client.transactionsSync({ access_token: accessToken, cursor });
    const { added, modified, removed, next_cursor, has_more } = response.data;

    const insertTxn = db.prepare(
      `INSERT OR IGNORE INTO transactions (id, account_id, plaid_txn_id, date, name, amount, category_id, plaid_category, pending)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const txn of added) {
      const accountId = accountMap.get(txn.account_id);
      if (!accountId) continue;
      const plaidCat = txn.personal_finance_category?.primary ?? txn.category?.join(" > ") ?? "";
      insertTxn.run(uuid(), accountId, txn.transaction_id, txn.date, txn.name, txn.amount, autoCategorize(plaidCat), plaidCat, txn.pending ? 1 : 0);
    }

    const updateTxn = db.prepare("UPDATE transactions SET date = ?, name = ?, amount = ?, plaid_category = ?, pending = ? WHERE plaid_txn_id = ?");
    for (const txn of modified) {
      const plaidCat = txn.personal_finance_category?.primary ?? txn.category?.join(" > ") ?? "";
      updateTxn.run(txn.date, txn.name, txn.amount, plaidCat, txn.pending ? 1 : 0, txn.transaction_id);
    }

    const deleteTxn = db.prepare("DELETE FROM transactions WHERE plaid_txn_id = ?");
    for (const txn of removed) {
      deleteTxn.run(txn.transaction_id);
    }

    totalAdded += added.length;
    totalModified += modified.length;
    totalRemoved += removed.length;
    cursor = next_cursor;
    hasMore = has_more;
  }

  db.prepare("UPDATE plaid_items SET cursor = ?, last_synced_at = datetime('now') WHERE id = ?").run(cursor, itemId);

  // Refresh balances
  const balancesRes = await client.accountsGet({ access_token: accessToken });
  const updateBalance = db.prepare("UPDATE accounts SET current_balance = ?, available_balance = ?, updated_at = datetime('now') WHERE plaid_account_id = ?");
  for (const acct of balancesRes.data.accounts) {
    updateBalance.run(acct.balances.current ?? 0, acct.balances.available ?? null, acct.account_id);
  }

  db.prepare("INSERT INTO sync_log (plaid_item_id, txns_added, txns_modified, txns_removed, status) VALUES (?, ?, ?, ?, 'success')").run(itemId, totalAdded, totalModified, totalRemoved);

  return { added: totalAdded, modified: totalModified, removed: totalRemoved };
}

export async function syncAll(): Promise<{ results: Record<string, any> }> {
  const db = getDb();
  const items = db.prepare("SELECT id, institution_name FROM plaid_items").all() as Pick<PlaidItem, "id" | "institution_name">[];

  const results: Record<string, any> = {};
  for (const item of items) {
    try {
      results[item.institution_name] = await syncItem(item.id);
    } catch (error: any) {
      results[item.institution_name] = { error: error.message };
      db.prepare("INSERT INTO sync_log (plaid_item_id, status, error_message) VALUES (?, 'error', ?)").run(item.id, error.message);
    }
  }

  snapshotNetWorth();
  return { results };
}

function snapshotNetWorth() {
  const db = getDb();
  const today = new Date().toISOString().split("T")[0];
  const sums = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN type = 'depository' THEN current_balance ELSE 0 END), 0) as cash,
      COALESCE(SUM(CASE WHEN type = 'investment' THEN current_balance ELSE 0 END), 0) as investments,
      COALESCE(SUM(CASE WHEN type = 'credit' THEN current_balance ELSE 0 END), 0) as credit,
      COALESCE(SUM(CASE WHEN type = 'loan' THEN current_balance ELSE 0 END), 0) as loans
    FROM accounts WHERE hidden = 0
  `).get() as { cash: number; investments: number; credit: number; loans: number };

  const total = sums.cash + sums.investments - sums.credit - sums.loans;
  db.prepare("INSERT OR REPLACE INTO net_worth_snapshots (date, cash, investments, credit, loans, total) VALUES (?, ?, ?, ?, ?, ?)").run(today, sums.cash, sums.investments, -sums.credit, -sums.loans, total);
}
```

**Step 2: Commit**

```bash
git add src/lib/sync.ts
git commit -m "feat: transaction sync engine with incremental Plaid sync"
```

---

### Task 10: Scheduler and sync API routes

**Files:**
- Create: `src/lib/scheduler.ts`
- Create: `src/app/api/sync/route.ts`
- Create: `src/app/api/sync/status/route.ts`

**Step 1: Scheduler**

```typescript
// src/lib/scheduler.ts
import cron from "node-cron";
import { syncAll } from "./sync";

let task: cron.ScheduledTask | null = null;

export function startScheduler() {
  const intervalMinutes = parseInt(process.env.SYNC_INTERVAL_MINUTES ?? "60", 10);
  const cronExpr = `*/${intervalMinutes} * * * *`;
  if (task) task.stop();

  task = cron.schedule(cronExpr, async () => {
    console.log("[WealthStack] Running scheduled sync...");
    try {
      const result = await syncAll();
      console.log("[WealthStack] Sync complete:", result);
    } catch (error) {
      console.error("[WealthStack] Sync failed:", error);
    }
  });

  console.log("[WealthStack] Scheduler started: syncing every " + intervalMinutes + " minutes");
}

export function stopScheduler() {
  if (task) { task.stop(); task = null; }
}
```

**Step 2: Sync API routes**

```typescript
// src/app/api/sync/route.ts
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
```

```typescript
// src/app/api/sync/status/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const items = db.prepare(`
    SELECT pi.id, pi.institution_name, pi.last_synced_at,
      sl.status as last_status, sl.error_message as last_error,
      sl.txns_added, sl.txns_modified, sl.txns_removed
    FROM plaid_items pi
    LEFT JOIN sync_log sl ON sl.id = (
      SELECT id FROM sync_log WHERE plaid_item_id = pi.id ORDER BY synced_at DESC LIMIT 1
    )
  `).all();
  return NextResponse.json({ data: items });
}
```

**Step 3: Commit**

```bash
git add src/lib/scheduler.ts src/app/api/sync/
git commit -m "feat: scheduler and sync API routes"
```

---

## Phase 4: Core Data APIs

### Task 11: Accounts API

**Files:**
- Create: `src/app/api/accounts/route.ts`
- Create: `src/app/api/accounts/[id]/route.ts`
- Create: `src/app/api/accounts/networth/route.ts`

**Step 1: List accounts grouped by type**

```typescript
// src/app/api/accounts/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import type { Account, GroupedAccounts } from "@/lib/types";
import { ACCOUNT_TYPE_MAP } from "@/lib/types";

export function GET() {
  const db = getDb();
  const accounts = db.prepare("SELECT * FROM accounts WHERE hidden = 0 ORDER BY type, name").all() as Account[];

  const grouped: GroupedAccounts = { cash: [], investments: [], credit: [], loans: [] };
  for (const acct of accounts) {
    const group = ACCOUNT_TYPE_MAP[acct.type] ?? "cash";
    grouped[group].push(acct);
  }

  const totals = {
    cash: grouped.cash.reduce((s, a) => s + a.current_balance, 0),
    investments: grouped.investments.reduce((s, a) => s + a.current_balance, 0),
    credit: grouped.credit.reduce((s, a) => s + a.current_balance, 0),
    loans: grouped.loans.reduce((s, a) => s + a.current_balance, 0),
  };
  const netWorth = totals.cash + totals.investments + totals.credit + totals.loans;

  return NextResponse.json({ data: { accounts: grouped, totals, netWorth } });
}
```

**Step 2: Update account**

```typescript
// src/app/api/accounts/[id]/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();
  if (body.hidden !== undefined) db.prepare("UPDATE accounts SET hidden = ? WHERE id = ?").run(body.hidden ? 1 : 0, id);
  if (body.name !== undefined) db.prepare("UPDATE accounts SET name = ? WHERE id = ?").run(body.name, id);
  return NextResponse.json({ data: { success: true } });
}
```

**Step 3: Net worth history**

```typescript
// src/app/api/accounts/networth/route.ts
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
```

**Step 4: Commit**

```bash
git add src/app/api/accounts/
git commit -m "feat: accounts API with grouping and net worth history"
```

---

### Task 12: Categories API

**Files:**
- Create: `src/app/api/categories/route.ts`
- Create: `src/app/api/categories/[id]/route.ts`

**Step 1: CRUD endpoints**

```typescript
// src/app/api/categories/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET() {
  const db = getDb();
  const categories = db.prepare("SELECT * FROM categories ORDER BY name").all();
  return NextResponse.json({ data: categories });
}

export async function POST(request: Request) {
  const { name, parent_id, color, icon, plaid_mappings } = await request.json();
  if (!name) return NextResponse.json({ error: "name required" }, { status: 400 });

  const db = getDb();
  const result = db.prepare(
    "INSERT INTO categories (name, parent_id, color, icon, plaid_mappings) VALUES (?, ?, ?, ?, ?)"
  ).run(name, parent_id ?? null, color ?? "#6B7280", icon ?? "📁", JSON.stringify(plaid_mappings ?? []));

  return NextResponse.json({ data: { id: result.lastInsertRowid } }, { status: 201 });
}
```

```typescript
// src/app/api/categories/[id]/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();

  const fields: string[] = [];
  const values: any[] = [];
  if (body.name !== undefined) { fields.push("name = ?"); values.push(body.name); }
  if (body.color !== undefined) { fields.push("color = ?"); values.push(body.color); }
  if (body.icon !== undefined) { fields.push("icon = ?"); values.push(body.icon); }
  if (body.plaid_mappings !== undefined) { fields.push("plaid_mappings = ?"); values.push(JSON.stringify(body.plaid_mappings)); }

  if (fields.length > 0) {
    values.push(id);
    db.prepare("UPDATE categories SET " + fields.join(", ") + " WHERE id = ?").run(...values);
  }
  return NextResponse.json({ data: { success: true } });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = getDb();
  const uncategorized = db.prepare("SELECT id FROM categories WHERE name = 'Uncategorized'").get() as { id: number };
  db.prepare("UPDATE transactions SET category_id = ? WHERE category_id = ?").run(uncategorized.id, id);
  db.prepare("DELETE FROM budgets WHERE category_id = ?").run(id);
  db.prepare("DELETE FROM categories WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
```

**Step 2: Commit**

```bash
git add src/app/api/categories/
git commit -m "feat: categories API with CRUD"
```

---

### Task 13: Transactions API

**Files:**
- Create: `src/app/api/transactions/route.ts`
- Create: `src/app/api/transactions/[id]/route.ts`
- Create: `src/app/api/transactions/bulk-categorize/route.ts`

**Step 1: List with filters**

```typescript
// src/app/api/transactions/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const page = parseInt(searchParams.get("page") ?? "1", 10);
  const limit = parseInt(searchParams.get("limit") ?? "50", 10);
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
```

**Step 2: Update and bulk categorize**

```typescript
// src/app/api/transactions/[id]/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await request.json();
  const db = getDb();
  if (body.category_id !== undefined) db.prepare("UPDATE transactions SET category_id = ? WHERE id = ?").run(body.category_id, id);
  if (body.notes !== undefined) db.prepare("UPDATE transactions SET notes = ? WHERE id = ?").run(body.notes, id);
  return NextResponse.json({ data: { success: true } });
}
```

```typescript
// src/app/api/transactions/bulk-categorize/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function POST(request: Request) {
  const { transaction_ids, category_id } = await request.json();
  if (!Array.isArray(transaction_ids) || !category_id) {
    return NextResponse.json({ error: "transaction_ids and category_id required" }, { status: 400 });
  }
  const db = getDb();
  const placeholders = transaction_ids.map(() => "?").join(",");
  db.prepare("UPDATE transactions SET category_id = ? WHERE id IN (" + placeholders + ")").run(category_id, ...transaction_ids);
  return NextResponse.json({ data: { updated: transaction_ids.length } });
}
```

**Step 3: Commit**

```bash
git add src/app/api/transactions/
git commit -m "feat: transactions API with filters and bulk categorize"
```

---

### Task 14: Budgets and cash flow APIs

**Files:**
- Create: `src/app/api/budgets/route.ts`
- Create: `src/app/api/budgets/[id]/route.ts`
- Create: `src/app/api/budgets/summary/route.ts`
- Create: `src/app/api/cashflow/route.ts`

**Step 1: Budget CRUD + summary**

```typescript
// src/app/api/budgets/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const db = getDb();
  const budgets = db.prepare(
    `SELECT b.*, c.name as category_name, c.color as category_color, c.icon as category_icon
     FROM budgets b JOIN categories c ON b.category_id = c.id WHERE b.month = ? ORDER BY c.name`
  ).all(month);
  return NextResponse.json({ data: budgets });
}

export async function POST(request: Request) {
  const { category_id, amount, month } = await request.json();
  if (!category_id || amount === undefined || !month) {
    return NextResponse.json({ error: "category_id, amount, and month required" }, { status: 400 });
  }
  const db = getDb();
  const result = db.prepare(
    "INSERT INTO budgets (category_id, amount, month) VALUES (?, ?, ?) ON CONFLICT(category_id, month) DO UPDATE SET amount = ?"
  ).run(category_id, amount, month, amount);
  return NextResponse.json({ data: { id: result.lastInsertRowid } }, { status: 201 });
}
```

```typescript
// src/app/api/budgets/[id]/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  getDb().prepare("DELETE FROM budgets WHERE id = ?").run(id);
  return NextResponse.json({ data: { success: true } });
}
```

```typescript
// src/app/api/budgets/summary/route.ts
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const month = searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  const db = getDb();
  const summary = db.prepare(`
    SELECT b.id, b.amount as budget_amount,
      c.id as category_id, c.name as category_name, c.color as category_color, c.icon as category_icon,
      COALESCE(SUM(CASE WHEN t.amount > 0 THEN t.amount ELSE 0 END), 0) as spent
    FROM budgets b
    JOIN categories c ON b.category_id = c.id
    LEFT JOIN transactions t ON t.category_id = c.id
      AND t.date >= ? || '-01' AND t.date < date(? || '-01', '+1 month')
    WHERE b.month = ?
    GROUP BY b.id ORDER BY c.name
  `).all(month, month, month);
  return NextResponse.json({ data: summary });
}
```

**Step 2: Cash flow Sankey data**

```typescript
// src/app/api/cashflow/route.ts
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
    WHERE t.amount < 0 AND t.date >= ? || '-01' AND t.date < date(? || '-01', '+1 month')
    GROUP BY c.id HAVING total > 0 ORDER BY total DESC
  `).all(month, month) as { category_name: string; total: number }[];

  const expenses = db.prepare(`
    SELECT c.name as category_name, SUM(t.amount) as total
    FROM transactions t JOIN categories c ON t.category_id = c.id
    WHERE t.amount > 0 AND t.date >= ? || '-01' AND t.date < date(? || '-01', '+1 month')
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
```

**Step 3: Commit**

```bash
git add src/app/api/budgets/ src/app/api/cashflow/
git commit -m "feat: budgets and cash flow APIs"
```

---

## Phase 5: UI

### Task 15: Layout, navigation, and API client

**Files:**
- Modify: `src/app/layout.tsx`
- Create: `src/lib/api.ts`
- Create: `src/components/Nav.tsx`

**Step 1:** Create `src/lib/api.ts` with a typed fetch wrapper and methods for every API endpoint (setup, plaid, sync, accounts, transactions, categories, budgets, cashflow).

**Step 2:** Create `src/components/Nav.tsx` as a client component with links to Dashboard, Accounts, Transactions, Budgets, Cash Flow, Settings. Highlight active route using `usePathname()`.

**Step 3:** Update `src/app/layout.tsx` to include the Nav component, Inter font, dark mode class on html, and max-w-7xl container for main content.

**Step 4: Commit**

```bash
git add src/lib/api.ts src/components/Nav.tsx src/app/layout.tsx
git commit -m "feat: layout, navigation, and API client"
```

---

### Task 16: Setup wizard page

**Files:**
- Create: `src/app/setup/page.tsx`
- Create: `src/components/PlaidLink.tsx`

**Step 1:** Create `src/components/PlaidLink.tsx` -- loads Plaid Link script via `<script>` tag, creates link handler with token from API, calls exchange on success. Exports `PlaidLinkButton` component with `onSuccess` callback prop.

**Step 2:** Create `src/app/setup/page.tsx` -- three-step wizard: (1) set encryption passphrase, (2) instructions to get Plaid keys, (3) link first account via PlaidLinkButton. Redirects to dashboard on completion.

**Step 3: Commit**

```bash
git add src/app/setup/page.tsx src/components/PlaidLink.tsx
git commit -m "feat: setup wizard with Plaid Link"
```

---

### Task 17: Dashboard page

**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/components/NetWorthChart.tsx`
- Create: `src/components/BudgetBar.tsx`

**Step 1:** Create `src/components/NetWorthChart.tsx` -- Recharts LineChart showing net worth over time. Period toggle (6M/1Y/All). Fetches from `/api/accounts/networth`.

**Step 2:** Create `src/components/BudgetBar.tsx` -- progress bar component with category icon, name, spent/budget amounts, colored fill that turns red when over budget.

**Step 3:** Update `src/app/page.tsx` -- checks setup status (redirects to `/setup` if not complete). Renders: NetWorthChart, accounts summary card, this-month income/spending card, recent transactions list, budget progress bars. "Sync Now" button triggers manual sync.

**Step 4: Commit**

```bash
git add src/app/page.tsx src/components/NetWorthChart.tsx src/components/BudgetBar.tsx
git commit -m "feat: dashboard with net worth, accounts, transactions, budgets"
```

---

### Task 18: Accounts page

**Files:**
- Create: `src/app/accounts/page.tsx`

**Step 1:** Create accounts page with four sections (Cash, Investments, Credit Cards, Loans). Each section shows accounts with name, mask, and balance. Subtotal per section. Net worth total at bottom. "Link Account" button using PlaidLinkButton.

**Step 2: Commit**

```bash
git add src/app/accounts/page.tsx
git commit -m "feat: accounts page grouped by type"
```

---

### Task 19: Transactions page

**Files:**
- Create: `src/app/transactions/page.tsx`
- Create: `src/components/TransactionTable.tsx`

**Step 1:** Create `src/components/TransactionTable.tsx` using TanStack Table. Columns: Date, Merchant, Category (clickable dropdown for inline editing), Account, Amount. Sortable headers. Checkbox column for bulk selection.

**Step 2:** Create `src/app/transactions/page.tsx` with search input, category/account/date filters, the TransactionTable, pagination controls, and bulk categorize button.

**Step 3: Commit**

```bash
git add src/app/transactions/page.tsx src/components/TransactionTable.tsx
git commit -m "feat: transactions page with search, filter, and inline categorization"
```

---

### Task 20: Budgets page

**Files:**
- Create: `src/app/budgets/page.tsx`

**Step 1:** Create budgets page with month selector, budget progress bars (BudgetBar component), "Add Budget" form with category dropdown and amount input, delete buttons per budget.

**Step 2: Commit**

```bash
git add src/app/budgets/page.tsx
git commit -m "feat: budgets page with progress bars and CRUD"
```

---

### Task 21: Cash flow / Sankey page

**Files:**
- Create: `src/app/cashflow/page.tsx`
- Create: `src/components/SankeyChart.tsx`

**Step 1:** Create `src/components/SankeyChart.tsx` wrapping d3-sankey in React. SVG-based. Income nodes left, "Total Income" hub center, expense nodes right. Color-coded links. Hover tooltips with dollar amounts.

**Step 2:** Create `src/app/cashflow/page.tsx` with month selector and full-width SankeyChart.

**Step 3: Commit**

```bash
git add src/app/cashflow/page.tsx src/components/SankeyChart.tsx
git commit -m "feat: cash flow page with Sankey diagram"
```

---

### Task 22: Settings page

**Files:**
- Create: `src/app/settings/page.tsx`

**Step 1:** Create settings page with sections: Linked Institutions (list with unlink button, last sync time), Sync (interval display, last status, Sync Now button), Add Account (PlaidLinkButton), Categories (list with edit/delete, add form).

**Step 2: Commit**

```bash
git add src/app/settings/page.tsx
git commit -m "feat: settings page"
```

---

## Phase 6: Docker and SelfStack Packaging

### Task 23: Dockerfile, docker-compose, selfstack.yml

**Files:**
- Create: `Dockerfile`
- Create: `docker-compose.yml`
- Create: `selfstack.yml`
- Create: `.dockerignore`

**Step 1:** Create all four files using the exact contents from the design doc (Section 6). `.dockerignore` should exclude node_modules, .next, .git, docs.

**Step 2:** Run `docker compose build` -- verify image builds.

**Step 3:** Run `docker compose up -d` then `curl http://localhost:3000/api/health` -- verify health check returns OK. Then `docker compose down`.

**Step 4: Commit**

```bash
git add Dockerfile docker-compose.yml selfstack.yml .dockerignore
git commit -m "feat: Docker packaging and SelfStack manifest"
```

---

### Task 24: Initialize scheduler on app start

**Files:**
- Create: `src/instrumentation.ts`
- Modify: `next.config.ts`

**Step 1:** Create `src/instrumentation.ts` with `register()` function that starts the scheduler and initializes the DB on server boot (guarded by `process.env.NEXT_RUNTIME === "nodejs"`).

**Step 2:** Enable instrumentation in `next.config.ts` via `experimental: { instrumentationHook: true }`.

**Step 3: Commit**

```bash
git add src/instrumentation.ts next.config.ts
git commit -m "feat: start sync scheduler on app boot"
```

---

### Task 25: Final build verification

**Step 1:** Run `npm test` -- all tests pass.

**Step 2:** Run `npm run build` -- standalone output builds.

**Step 3:** Run `docker compose build && docker compose up -d` -- container starts, health check passes.

**Step 4:** Run `docker compose down`.

**Step 5: Commit**

```bash
git add -A
git commit -m "chore: final integration verification"
```

---

## Summary

| Phase | Tasks | What it delivers |
|---|---|---|
| 1. Foundation | 1-5 | Project scaffold, types, DB, crypto, Plaid client |
| 2. Setup and Plaid APIs | 6-7 | Health check, setup wizard API, Plaid Link flow |
| 3. Sync Engine | 8-10 | Auto-categorization, transaction sync, scheduler |
| 4. Core Data APIs | 11-14 | Accounts, categories, transactions, budgets, cash flow |
| 5. UI | 15-22 | Layout, setup, dashboard, accounts, transactions, budgets, Sankey, settings |
| 6. Packaging | 23-25 | Dockerfile, docker-compose, selfstack.yml, scheduler boot |
