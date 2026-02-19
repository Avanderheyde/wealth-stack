"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { BudgetBar } from "@/components/BudgetBar";

function formatMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function displayMonth(month: string): string {
  const [y, m] = month.split("-");
  const d = new Date(Number(y), Number(m) - 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default function BudgetsPage() {
  const [month, setMonth] = useState(() => formatMonth(new Date()));
  const [summary, setSummary] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [newCategoryId, setNewCategoryId] = useState<number | "">("");
  const [newAmount, setNewAmount] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api.getBudgetSummary(month).then((r) => setSummary(r.data)),
      api.getCategories().then((r) => setCategories(r.data)),
    ])
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  const shiftMonth = (delta: number) => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(y, m - 1 + delta);
    setMonth(formatMonth(d));
  };

  const handleAdd = async () => {
    if (newCategoryId === "" || !newAmount) return;
    await api.createBudget({
      category_id: Number(newCategoryId),
      amount: Number(newAmount),
      month,
    });
    setNewCategoryId("");
    setNewAmount("");
    load();
  };

  const handleDelete = async (id: number) => {
    await api.deleteBudget(id);
    load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Loading...
      </div>
    );
  }

  // Categories that don't already have a budget this month
  const budgetedCategoryIds = new Set(summary.map((b: any) => b.category_id));
  const availableCategories = categories.filter(
    (c: any) => !budgetedCategoryIds.has(c.id)
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Budgets</h1>
        <div className="flex items-center gap-3">
          <button
            onClick={() => shiftMonth(-1)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            &larr;
          </button>
          <span className="text-sm font-medium w-40 text-center">
            {displayMonth(month)}
          </span>
          <button
            onClick={() => shiftMonth(1)}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            &rarr;
          </button>
        </div>
      </div>

      {/* Budget bars */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6 space-y-5">
        {summary.length > 0 ? (
          summary.map((b: any) => (
            <div key={b.id} className="flex items-start gap-3">
              <div className="flex-1">
                <BudgetBar
                  icon={b.category_icon}
                  name={b.category_name}
                  spent={b.spent}
                  budget={b.budget_amount}
                  color={b.category_color}
                />
              </div>
              <button
                onClick={() => handleDelete(b.id)}
                className="text-gray-400 hover:text-red-500 transition-colors text-sm mt-0.5"
                title="Delete budget"
              >
                &times;
              </button>
            </div>
          ))
        ) : (
          <p className="text-gray-500 text-sm text-center py-4">
            No budgets set for {displayMonth(month)}.
          </p>
        )}
      </div>

      {/* Add budget form */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        <h2 className="text-lg font-semibold mb-4">Add Budget</h2>
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Category
            </label>
            <select
              value={newCategoryId}
              onChange={(e) =>
                setNewCategoryId(
                  e.target.value ? Number(e.target.value) : ""
                )
              }
              className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
            >
              <option value="">Select category...</option>
              {availableCategories.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.icon} {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-500 mb-1">
              Amount ($)
            </label>
            <input
              type="number"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              placeholder="500"
              min="0"
              className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm w-32"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={newCategoryId === "" || !newAmount}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            Add Budget
          </button>
        </div>
      </div>
    </div>
  );
}
