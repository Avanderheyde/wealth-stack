"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { SankeyChart } from "@/components/SankeyChart";
import type { SankeyData } from "@/lib/types";

function formatMonth(date: Date): string {
  return date.toISOString().slice(0, 7);
}

function displayMonth(month: string): string {
  const [y, m] = month.split("-");
  const d = new Date(Number(y), Number(m) - 1);
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

export default function CashFlowPage() {
  const [month, setMonth] = useState(() => formatMonth(new Date()));
  const [data, setData] = useState<SankeyData>({ nodes: [], links: [] });
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api
      .getCashFlow(month)
      .then((r) => setData(r.data))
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Cash Flow</h1>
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

      <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
        {loading ? (
          <div className="flex items-center justify-center h-64 text-gray-500">
            Loading...
          </div>
        ) : (
          <SankeyChart data={data} />
        )}
      </div>
    </div>
  );
}
