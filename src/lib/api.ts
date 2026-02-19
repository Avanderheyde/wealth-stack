const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Request failed");
  return json;
}

export const api = {
  getSetupStatus: () =>
    request<{ data: { setup_complete: boolean } }>("/setup/status"),
  completeSetup: (passphrase: string) =>
    request("/setup/complete", {
      method: "POST",
      body: JSON.stringify({ passphrase }),
    }),
  createLinkToken: () =>
    request<{ data: { link_token: string } }>("/plaid/link-token", {
      method: "POST",
    }),
  exchangeToken: (public_token: string) =>
    request("/plaid/exchange", {
      method: "POST",
      body: JSON.stringify({ public_token }),
    }),
  getPlaidItems: () => request<{ data: any[] }>("/plaid/items"),
  deletePlaidItem: (id: string) =>
    request(`/plaid/items/${id}`, { method: "DELETE" }),
  triggerSync: () => request("/sync", { method: "POST" }),
  getSyncStatus: () => request<{ data: any[] }>("/sync/status"),
  getAccounts: () => request<{ data: any }>("/accounts"),
  updateAccount: (id: string, body: any) =>
    request(`/accounts/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  getNetWorth: (period?: string) =>
    request<{ data: any[] }>(`/accounts/networth?period=${period ?? "6m"}`),
  getTransactions: (params?: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<any>(`/transactions?${qs}`);
  },
  updateTransaction: (id: string, body: any) =>
    request(`/transactions/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  bulkCategorize: (transaction_ids: string[], category_id: number) =>
    request("/transactions/bulk-categorize", {
      method: "POST",
      body: JSON.stringify({ transaction_ids, category_id }),
    }),
  getCategories: () => request<{ data: any[] }>("/categories"),
  createCategory: (body: any) =>
    request("/categories", { method: "POST", body: JSON.stringify(body) }),
  updateCategory: (id: number, body: any) =>
    request(`/categories/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  deleteCategory: (id: number) =>
    request(`/categories/${id}`, { method: "DELETE" }),
  getBudgets: (month?: string) =>
    request<{ data: any[] }>(`/budgets?month=${month ?? ""}`),
  createBudget: (body: any) =>
    request("/budgets", { method: "POST", body: JSON.stringify(body) }),
  deleteBudget: (id: number) =>
    request(`/budgets/${id}`, { method: "DELETE" }),
  getBudgetSummary: (month?: string) =>
    request<{ data: any[] }>(`/budgets/summary?month=${month ?? ""}`),
  getCashFlow: (month?: string) =>
    request<{ data: any }>(`/cashflow?month=${month ?? ""}`),
  getPlaidConfig: () =>
    request<{ data: { client_id: string; has_secret: boolean; env: string } }>("/settings/plaid"),
  updatePlaidConfig: (client_id: string, secret: string, env?: string) =>
    request("/settings/plaid", {
      method: "POST",
      body: JSON.stringify({ client_id, secret, env }),
    }),
};
