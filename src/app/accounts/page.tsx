"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { PlaidLinkButton } from "@/components/PlaidLink";

const sections = [
  { key: "cash", label: "Cash", icon: "💰" },
  { key: "investments", label: "Investments", icon: "📈" },
  { key: "credit", label: "Credit Cards", icon: "💳" },
  { key: "loans", label: "Loans", icon: "🏦" },
] as const;

export default function AccountsPage() {
  const [data, setData] = useState<any>(null);

  const load = useCallback(() => {
    api.getAccounts().then((r) => setData(r.data)).catch(() => {});
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!data) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Accounts</h1>
        <PlaidLinkButton onSuccess={load} />
      </div>

      {sections.map(({ key, label, icon }) => {
        const accounts = data.accounts?.[key] ?? [];
        if (accounts.length === 0) return null;
        const subtotal = data.totals?.[key] ?? 0;

        return (
          <div
            key={key}
            className="rounded-xl border border-gray-200 dark:border-gray-800 p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold">
                {icon} {label}
              </h2>
              <span className="font-semibold">
                $
                {subtotal.toLocaleString("en-US", {
                  minimumFractionDigits: 2,
                })}
              </span>
            </div>
            <div className="divide-y divide-gray-100 dark:divide-gray-800">
              {accounts.map((acct: any) => (
                <div
                  key={acct.id}
                  className="flex items-center justify-between py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{acct.name}</p>
                    {acct.mask && (
                      <p className="text-xs text-gray-500">····{acct.mask}</p>
                    )}
                  </div>
                  <span className="text-sm font-medium">
                    $
                    {acct.current_balance.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}

      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6 flex items-center justify-between">
        <span className="text-lg font-bold">Net Worth</span>
        <span className="text-lg font-bold">
          $
          {(data.netWorth ?? 0).toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })}
        </span>
      </div>
    </div>
  );
}
