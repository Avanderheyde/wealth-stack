"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const periods = ["6m", "1y", "all"] as const;

export function NetWorthChart() {
  const [data, setData] = useState<any[]>([]);
  const [period, setPeriod] = useState<string>("6m");

  useEffect(() => {
    api.getNetWorth(period).then((r) => setData(r.data)).catch(() => {});
  }, [period]);

  const latest = data[data.length - 1];

  return (
    <div className="rounded-xl border border-gray-200 dark:border-gray-800 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-sm text-gray-500 dark:text-gray-400">Net Worth</p>
          <p className="text-3xl font-bold">
            {latest
              ? `$${Number(latest.total).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
              : "--"}
          </p>
        </div>
        <div className="flex gap-1">
          {periods.map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1 text-sm rounded-md ${
                period === p
                  ? "bg-gray-200 dark:bg-gray-700 font-semibold"
                  : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              }`}
            >
              {p.toUpperCase()}
            </button>
          ))}
        </div>
      </div>
      {data.length > 0 ? (
        <ResponsiveContainer width="100%" height={250}>
          <LineChart data={data}>
            <XAxis
              dataKey="date"
              tick={{ fontSize: 12 }}
              tickFormatter={(d) =>
                new Date(d).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })
              }
            />
            <YAxis
              tick={{ fontSize: 12 }}
              tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
            />
            <Tooltip
              formatter={(v: number) => [
                `$${v.toLocaleString("en-US", { minimumFractionDigits: 2 })}`,
                "Net Worth",
              ]}
            />
            <Line
              type="monotone"
              dataKey="total"
              stroke="#3b82f6"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[250px] flex items-center justify-center text-gray-400">
          No data yet. Sync your accounts to get started.
        </div>
      )}
    </div>
  );
}
