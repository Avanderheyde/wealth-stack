"use client";
import { useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import { TransactionTable } from "@/components/TransactionTable";
import type { SortingState, RowSelectionState } from "@tanstack/react-table";

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [accountFilter, setAccountFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sorting, setSorting] = useState<SortingState>([
    { id: "date", desc: true },
  ]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [bulkCategoryId, setBulkCategoryId] = useState<number | "">("");
  const [loading, setLoading] = useState(true);

  const loadTransactions = useCallback(() => {
    const params: Record<string, string> = {
      page: String(page),
      limit: "50",
    };
    if (search) params.search = search;
    if (categoryFilter) params.category = categoryFilter;
    if (accountFilter) params.account = accountFilter;
    if (dateFrom) params.from = dateFrom;
    if (dateTo) params.to = dateTo;
    if (sorting.length > 0) {
      params.sort = sorting[0].id;
      params.order = sorting[0].desc ? "desc" : "asc";
    }
    api
      .getTransactions(params)
      .then((r: any) => {
        setTransactions(r.data);
        setTotal(r.total);
        setPages(r.pages);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, search, categoryFilter, accountFilter, dateFrom, dateTo, sorting]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    api.getCategories().then((r) => setCategories(r.data)).catch(() => {});
    api
      .getAccounts()
      .then((r) => {
        const all: any[] = [];
        const groups = r.data?.accounts ?? {};
        for (const key of Object.keys(groups)) {
          for (const acct of groups[key]) all.push(acct);
        }
        setAccounts(all);
      })
      .catch(() => {});
  }, []);

  const handleCategoryChange = async (
    transactionId: string,
    categoryId: number
  ) => {
    await api.updateTransaction(transactionId, { category_id: categoryId });
    loadTransactions();
  };

  const handleBulkCategorize = async () => {
    if (bulkCategoryId === "") return;
    const selectedIds = Object.keys(rowSelection);
    if (selectedIds.length === 0) return;
    await api.bulkCategorize(selectedIds, Number(bulkCategoryId));
    setRowSelection({});
    setBulkCategoryId("");
    loadTransactions();
  };

  const handleSortingChange = (newSorting: SortingState) => {
    setSorting(newSorting);
    setPage(1);
  };

  const handleSearchSubmit = () => {
    setPage(1);
    loadTransactions();
  };

  const selectedCount = Object.keys(rowSelection).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        Loading...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Transactions</h1>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 items-end">
        <div>
          <label className="block text-xs text-gray-500 mb-1">Search</label>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSearchSubmit()}
            placeholder="Search merchants..."
            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm w-48"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
          >
            <option value="">All Categories</option>
            {categories.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">Account</label>
          <select
            value={accountFilter}
            onChange={(e) => {
              setAccountFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
          >
            <option value="">All Accounts</option>
            {accounts.map((a: any) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">From</label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">To</label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
          />
        </div>
      </div>

      {/* Bulk actions */}
      {selectedCount > 0 && (
        <div className="flex items-center gap-3 p-3 rounded-lg bg-blue-50 dark:bg-blue-950 border border-blue-200 dark:border-blue-800">
          <span className="text-sm font-medium">
            {selectedCount} selected
          </span>
          <select
            value={bulkCategoryId}
            onChange={(e) =>
              setBulkCategoryId(e.target.value ? Number(e.target.value) : "")
            }
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm"
          >
            <option value="">Select category...</option>
            {categories.map((c: any) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
          <button
            onClick={handleBulkCategorize}
            disabled={bulkCategoryId === ""}
            className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
          >
            Categorize
          </button>
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-800">
        <TransactionTable
          data={transactions}
          categories={categories.map((c: any) => ({
            id: c.id,
            name: c.name,
            icon: c.icon,
          }))}
          rowSelection={rowSelection}
          onRowSelectionChange={setRowSelection}
          onCategoryChange={handleCategoryChange}
          sorting={sorting}
          onSortingChange={handleSortingChange}
        />
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between text-sm">
        <span className="text-gray-500">
          {total} transaction{total !== 1 ? "s" : ""}
        </span>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            Previous
          </button>
          <span className="text-gray-500">
            Page {page} of {pages || 1}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(pages, p + 1))}
            disabled={page >= pages}
            className="px-3 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
