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
