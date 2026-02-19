"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { NetWorthChart } from "@/components/NetWorthChart";
import { BudgetBar } from "@/components/BudgetBar";

export default function DashboardPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<any>(null);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [budgets, setBudgets] = useState<any[]>([]);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    api
      .getSetupStatus()
      .then((r) => {
        if (!r.data.setup_complete) {
          router.push("/setup");
          return;
        }
        return Promise.all([
          api.getAccounts().then((r) => setAccounts(r.data)),
          api
            .getTransactions({ limit: "10", sort: "date", order: "desc" })
            .then((r) => setTransactions(r.data)),
          api.getBudgetSummary().then((r) => setBudgets(r.data)),
        ]);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [router]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.triggerSync();
      const [acctRes, txnRes] = await Promise.all([
        api.getAccounts(),
        api.getTransactions({ limit: "10", sort: "date", order: "desc" }),
      ]);
      setAccounts(acctRes.data);
      setTransactions(txnRes.data);
    } catch {
      // sync may fail if no items linked
    }
    setSyncing(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {syncing ? "Syncing..." : "Sync Now"}
        </button>
      </div>

      <NetWorthChart />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Accounts summary */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
          <h2 className="text-lg font-semibold mb-4">Accounts</h2>
          {accounts ? (
            <div className="space-y-3">
              {[
                { label: "Cash", value: accounts.totals?.cash, icon: "💰" },
                {
                  label: "Investments",
                  value: accounts.totals?.investments,
                  icon: "📈",
                },
                {
                  label: "Credit Cards",
                  value: accounts.totals?.credit,
                  icon: "💳",
                },
                { label: "Loans", value: accounts.totals?.loans, icon: "🏦" },
              ].map((g) => (
                <div
                  key={g.label}
                  className="flex items-center justify-between text-sm"
                >
                  <span>
                    {g.icon} {g.label}
                  </span>
                  <span className="font-medium">
                    $
                    {(g.value ?? 0).toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              ))}
              <div className="border-t border-gray-200 dark:border-gray-800 pt-2 flex items-center justify-between font-semibold">
                <span>Net Worth</span>
                <span>
                  $
                  {(accounts.netWorth ?? 0).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-gray-400 text-sm">No accounts linked yet.</p>
          )}
        </div>

        {/* Budget progress */}
        <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
          <h2 className="text-lg font-semibold mb-4">Budget Progress</h2>
          {budgets.length > 0 ? (
            <div className="space-y-4">
              {budgets.map((b: any) => (
                <BudgetBar
                  key={b.category_id}
                  icon={b.category_icon}
                  name={b.category_name}
                  spent={b.spent}
                  budget={b.budget_amount}
                  color={b.category_color}
                />
              ))}
            </div>
          ) : (
            <p className="text-gray-400 text-sm">
              No budgets set for this month.
            </p>
          )}
        </div>
      </div>

      {/* Recent transactions */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Recent Transactions</h2>
        {transactions.length > 0 ? (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {transactions.map((t: any) => (
              <div
                key={t.id}
                className="flex items-center justify-between py-3"
              >
                <div>
                  <p className="text-sm font-medium">{t.name}</p>
                  <p className="text-xs text-gray-500">{t.date}</p>
                </div>
                <span
                  className={`text-sm font-medium ${
                    t.amount < 0
                      ? "text-green-600 dark:text-green-400"
                      : "text-gray-900 dark:text-gray-100"
                  }`}
                >
                  {t.amount < 0 ? "-" : ""}$
                  {Math.abs(t.amount).toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-gray-400 text-sm">
            No transactions yet. Sync your accounts to get started.
          </p>
        )}
      </div>
    </div>
  );
}
