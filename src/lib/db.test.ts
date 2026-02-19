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
    getDb(":memory:");
    expect(() => getDb(":memory:")).not.toThrow();
  });
});
