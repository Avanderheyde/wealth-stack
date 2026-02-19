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
  const netWorth = totals.cash + totals.investments - totals.credit - totals.loans;

  return NextResponse.json({ data: { accounts: grouped, totals, netWorth } });
}
