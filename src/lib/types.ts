export interface PlaidItem {
  id: string;
  institution_id: string;
  institution_name: string;
  access_token: string;
  cursor: string | null;
  last_synced_at: string | null;
  created_at: string;
}

export interface Account {
  id: string;
  plaid_item_id: string;
  plaid_account_id: string;
  name: string;
  official_name: string | null;
  type: string;
  subtype: string | null;
  mask: string | null;
  current_balance: number;
  available_balance: number | null;
  currency: string;
  hidden: number;
  updated_at: string;
}

export type AccountGroup = "cash" | "investments" | "credit" | "loans";

export interface GroupedAccounts {
  cash: Account[];
  investments: Account[];
  credit: Account[];
  loans: Account[];
}

export interface Transaction {
  id: string;
  account_id: string;
  plaid_txn_id: string;
  date: string;
  name: string;
  amount: number;
  category_id: number | null;
  plaid_category: string | null;
  pending: number;
  notes: string | null;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  parent_id: number | null;
  color: string;
  icon: string;
  plaid_mappings: string;
}

export interface Budget {
  id: number;
  category_id: number;
  amount: number;
  month: string;
  created_at: string;
}

export interface SyncLogEntry {
  id: number;
  plaid_item_id: string;
  synced_at: string;
  txns_added: number;
  txns_modified: number;
  txns_removed: number;
  status: "success" | "error";
  error_message: string | null;
}

export interface NetWorthSnapshot {
  date: string;
  cash: number;
  investments: number;
  credit: number;
  loans: number;
  total: number;
}

export interface BudgetSummary {
  category_id: number;
  category_name: string;
  category_color: string;
  category_icon: string;
  budget_amount: number;
  spent: number;
}

export interface SankeyData {
  nodes: { name: string }[];
  links: { source: number; target: number; value: number }[];
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pages: number;
}

export const ACCOUNT_TYPE_MAP: Record<string, AccountGroup> = {
  depository: "cash",
  investment: "investments",
  credit: "credit",
  loan: "loans",
};
