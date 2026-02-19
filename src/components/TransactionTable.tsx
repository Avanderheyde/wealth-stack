"use client";
import { useState, useRef, useEffect } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  createColumnHelper,
  type SortingState,
  type RowSelectionState,
} from "@tanstack/react-table";

interface Transaction {
  id: string;
  date: string;
  name: string;
  amount: number;
  category_id: number | null;
  category_name: string | null;
  category_color: string | null;
  category_icon: string | null;
  account_name: string | null;
  account_mask: string | null;
}

interface CategoryOption {
  id: number;
  name: string;
  icon: string;
}

interface TransactionTableProps {
  data: Transaction[];
  categories: CategoryOption[];
  rowSelection: RowSelectionState;
  onRowSelectionChange: (selection: RowSelectionState) => void;
  onCategoryChange: (transactionId: string, categoryId: number) => void;
  sorting: SortingState;
  onSortingChange: (sorting: SortingState) => void;
}

function CategoryCell({
  transaction,
  categories,
  onCategoryChange,
}: {
  transaction: Transaction;
  categories: CategoryOption[];
  onCategoryChange: (transactionId: string, categoryId: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="text-left text-sm px-2 py-1 rounded hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
      >
        {transaction.category_icon && transaction.category_name
          ? `${transaction.category_icon} ${transaction.category_name}`
          : "Uncategorized"}
      </button>
      {open && (
        <div className="absolute z-50 mt-1 w-48 max-h-60 overflow-auto rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-lg">
          {categories.map((cat) => (
            <button
              key={cat.id}
              onClick={() => {
                onCategoryChange(transaction.id, cat.id);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              {cat.icon} {cat.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const columnHelper = createColumnHelper<Transaction>();

export function TransactionTable({
  data,
  categories,
  rowSelection,
  onRowSelectionChange,
  onCategoryChange,
  sorting,
  onSortingChange,
}: TransactionTableProps) {
  const columns = [
    columnHelper.display({
      id: "select",
      header: ({ table }) => (
        <input
          type="checkbox"
          checked={table.getIsAllRowsSelected()}
          onChange={table.getToggleAllRowsSelectedHandler()}
          className="rounded"
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          className="rounded"
        />
      ),
      size: 40,
    }),
    columnHelper.accessor("date", {
      header: "Date",
      cell: (info) => info.getValue(),
    }),
    columnHelper.accessor("name", {
      header: "Merchant",
      cell: (info) => (
        <span className="font-medium">{info.getValue()}</span>
      ),
    }),
    columnHelper.display({
      id: "category",
      header: "Category",
      cell: ({ row }) => (
        <CategoryCell
          transaction={row.original}
          categories={categories}
          onCategoryChange={onCategoryChange}
        />
      ),
    }),
    columnHelper.display({
      id: "account",
      header: "Account",
      cell: ({ row }) => {
        const t = row.original;
        return t.account_name
          ? `${t.account_name}${t.account_mask ? ` ····${t.account_mask}` : ""}`
          : "";
      },
    }),
    columnHelper.accessor("amount", {
      header: "Amount",
      cell: (info) => {
        const v = info.getValue();
        return (
          <span
            className={
              v < 0
                ? "text-green-600 dark:text-green-400 font-medium"
                : "font-medium"
            }
          >
            {v < 0 ? "-" : ""}${Math.abs(v).toFixed(2)}
          </span>
        );
      },
    }),
  ];

  const table = useReactTable({
    data,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      onSortingChange(next);
    },
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === "function" ? updater(rowSelection) : updater;
      onRowSelectionChange(next);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId: (row) => row.id,
    manualSorting: true,
  });

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr
              key={headerGroup.id}
              className="border-b border-gray-200 dark:border-gray-800"
            >
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  className="text-left py-3 px-3 font-medium text-gray-500 dark:text-gray-400"
                  style={{ width: header.getSize() !== 150 ? header.getSize() : undefined }}
                >
                  {header.isPlaceholder ? null : header.column.getCanSort() ? (
                    <button
                      className="flex items-center gap-1 hover:text-gray-900 dark:hover:text-gray-100"
                      onClick={header.column.getToggleSortingHandler()}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext()
                      )}
                      {{
                        asc: " \u2191",
                        desc: " \u2193",
                      }[header.column.getIsSorted() as string] ?? ""}
                    </button>
                  ) : (
                    flexRender(
                      header.column.columnDef.header,
                      header.getContext()
                    )
                  )}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr
              key={row.id}
              className="border-b border-gray-100 dark:border-gray-800/50 hover:bg-gray-50 dark:hover:bg-gray-900"
            >
              {row.getVisibleCells().map((cell) => (
                <td key={cell.id} className="py-3 px-3">
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          ))}
          {table.getRowModel().rows.length === 0 && (
            <tr>
              <td
                colSpan={columns.length}
                className="py-8 text-center text-gray-500"
              >
                No transactions found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
