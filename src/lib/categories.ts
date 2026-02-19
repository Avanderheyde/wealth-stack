import { getDb } from "./db";
import type { Category } from "./types";

export function autoCategorize(plaidCategory: string, cachedCategories?: Category[]): number {
  const categories = cachedCategories ?? (getDb().prepare("SELECT * FROM categories").all() as Category[]);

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
