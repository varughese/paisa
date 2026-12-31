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

async function request<T>(
  path: string,
  apiKey: string,
  base = LUNCH_MONEY_BASE,
): Promise<T> {
  const url = `${base}${path}`;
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

interface Account {
  id: number;
  type: string;
  subtype?: string;
  name: string;
  display_name?: string;
  status: string;
}

interface TrendTransaction {
  payee: string;
  notes: string | null;
  tag_ids: number[];
  is_pending: boolean;
  split_parent_id: number | null;
  id: number;
  date: string;
  category_id: number | null;
  currency: string;
  amount: string;
  to_base: number | null;
  plaid_account_id: number | null;
  manual_account_id: number | null;
  is_split_parent: boolean;
  group_parent_id: number | null;
}

// v2 supports account-scoped requests, including a filter for unassigned cash.
// Keep investment activity off the client, even for retirement plans typed "other asset".
function isInvestment(account: Account) {
  return /investment|brokerage|retirement|\b(?:401|403)\s*\(?[kb]|\bira\b/i.test(
    [account.type, account.subtype, account.name, account.display_name].join(
      " ",
    ),
  );
}

export interface ComparisonEntry {
  id: number;
  date: string;
  category: string;
  amount: number;
  payee: string;
  notes?: string | null;
  tags: string[];
  account: string;
  pending?: boolean;
  split?: boolean;
}

export async function fetchComparison(
  token: string,
  start: string,
  end: string,
  currency: string,
) {
  const get = <T>(path: string) =>
    request<T>(path, token, "https://api.lunchmoney.dev/v2");
  const [{ categories }, { plaid_accounts }, { manual_accounts }, { tags }] =
    await Promise.all([
      get<{ categories: LunchMoneyCategory[] }>("/categories?format=flattened"),
      get<{ plaid_accounts: Account[] }>("/plaid_accounts"),
      get<{ manual_accounts: Account[] }>("/manual_accounts"),
      get<{ tags: { id: number; name: string }[] }>("/tags"),
    ]);
  const catalog = new Map(categories.map((c) => [c.id, c]));
  const plaid = plaid_accounts.filter((a) => !isInvestment(a));
  const manual = manual_accounts.filter((a) => !isInvestment(a));
  const filters = [
    ...plaid.map((a) => "plaid_account_id=" + a.id),
    ...manual.map((a) => "manual_account_id=" + a.id),
    "plaid_account_id=0&manual_account_id=0",
    "is_group_parent=true",
  ];
  const entries = new Map<number, ComparisonEntry>();
  const labels = new Map(tags.map((t) => [t.id, t.name]));
  async function load(filter: string) {
    let offset = 0;
    while (true) {
      const params = new URLSearchParams({
        start_date: start,
        end_date: end,
        include_pending: "true",
        limit: "2000",
        offset: String(offset),
      });
      const { transactions, has_more } = await get<{
        transactions: TrendTransaction[];
        has_more: boolean;
      }>(`/transactions?${params}&${filter}`);
      for (const t of transactions) {
        if (t.is_split_parent || t.group_parent_id) continue;
        const account = t.plaid_account_id
          ? plaid.find((a) => a.id === t.plaid_account_id)
          : manual.find((a) => a.id === t.manual_account_id);
        if ((t.plaid_account_id || t.manual_account_id) && !account) continue;
        const category =
          t.category_id == null ? undefined : catalog.get(t.category_id);
        if (category?.exclude_from_totals || category?.is_income) continue;
        // v2 reports outflows as positive. Keep sub-cent splits until display.
        const value =
          t.currency.toUpperCase() === currency.toUpperCase()
            ? Number(t.amount)
            : t.to_base;
        if (value == null || !Number.isFinite(value))
          throw new Error("Missing exchange rate");
        entries.set(t.id, {
          id: t.id,
          date: t.date,
          category: category?.name || "Uncategorized",
          amount: value,
          payee: t.payee,
          notes: t.notes,
          tags: (t.tag_ids ?? []).flatMap((id) => labels.get(id) ?? []),
          account: account?.display_name || account?.name || "Cash",
          pending: t.is_pending,
          split: !!t.split_parent_id,
        });
      }
      if (!has_more) break;
      if (!transactions.length) throw new Error("Incomplete transaction page");
      offset += transactions.length;
    }
  }
  for (let i = 0; i < filters.length; i += 3)
    await Promise.all(filters.slice(i, i + 3).map(load));
  return {
    rows: [...entries.values()],
    relink: plaid
      .filter((a) => a.status === "relink")
      .map((a) => a.display_name || a.name),
  };
}
