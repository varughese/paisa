/**
 * Client-side Lunch Money API calls. All requests run in the browser;
 * no Next.js API routes are used.
 */

const LUNCH_MONEY_BASE = "https://dev.lunchmoney.app/v1";

export interface LunchMoneyUser {
  account_id: number;
  user_name: string;
  budget_name: string;
  primary_currency: string;
}

export interface LunchMoneyTransaction {
  id: number;
  date: string;
  amount: string;
  currency: string;
  to_base: number | null;
  payee: string;
  category_name: string | null;
  category_id?: number | null;
  plaid_account_id?: number | null;
  plaid_metadata?:
    | string
    | { authorized_date?: string | null; date?: string | null }
    | null;
  asset_id?: number | null;
  account_display_name?: string | null;
  plaid_account_name?: string | null;
  asset_name?: string | null;
  category_group_name: string | null;
  is_income: boolean;
  exclude_from_totals: boolean;
  has_children?: boolean;
  group_id?: number | null;
  recurring_id?: number | null;
  is_pending?: boolean;
  exclude_from_budget?: boolean;
}

async function request<T>(path: string, apiKey: string): Promise<T> {
  const url = `${LUNCH_MONEY_BASE}${path}`;
  const res = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.error || `Lunch Money API error: ${res.status}`);
  }

  return res.json();
}

export async function fetchUser(apiKey: string): Promise<LunchMoneyUser> {
  return request<LunchMoneyUser>("/me", apiKey);
}

export async function fetchTransactions(
  apiKey: string,
  startDate: string,
  endDate: string,
): Promise<LunchMoneyTransaction[]> {
  const limit = 500;
  let offset = 0;
  const all: LunchMoneyTransaction[] = [];

  while (true) {
    const path = `/transactions?start_date=${encodeURIComponent(startDate)}&end_date=${encodeURIComponent(endDate)}&debit_as_negative=true&limit=${limit}&offset=${offset}`;
    const data = await request<{ transactions: LunchMoneyTransaction[] }>(
      path,
      apiKey,
    );
    const transactions = data.transactions || [];
    all.push(...transactions);
    if (transactions.length < limit) break;
    offset += limit;
  }

  return all;
}

export interface LunchMoneyCategory {
  id: number;
  name: string;
  is_group: boolean;
  group_id: number | null;
  children?: LunchMoneyCategory[];
  is_income: boolean;
  exclude_from_totals: boolean;
  exclude_from_budget: boolean;
  archived: boolean;
}

export async function fetchCategories(apiKey: string) {
  const data = await request<{ categories: LunchMoneyCategory[] }>(
    "/categories",
    apiKey,
  );
  return data.categories;
}
