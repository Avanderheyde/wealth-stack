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

CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);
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
