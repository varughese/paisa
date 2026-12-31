import type { Bonus, Expense, Interval, Plan } from "./pace";
import type { LunchMoneyCategory } from "./lunch-money-client";

export type ViewGoal = { interval: Interval; amount: number };

export type SpendingView = {
  bonuses?: Bonus[];
  goal?: ViewGoal;
  id: string;
  name: string;
  categories: string[];
  accounts: string[];
};
export type CategoryOption = { key: string; name: string; group?: string };

export const categoryKey = (row: Expense) =>
  row.categoryId ? String(row.categoryId) : "name:" + row.category;
export const accountKey = (row: Expense) =>
  row.accountKey ??
  row.accountName ??
  (row.local ? "Local entries" : "No account");

// Categories can appear both at the top level and under their parent.
export function categoryOptions(
  rows: Expense[],
  catalog: LunchMoneyCategory[],
) {
  const options = new Map<string, CategoryOption>();
  const groups = new Map(
    catalog.filter((c) => c.is_group).map((c) => [c.id, c.name]),
  );
  for (const row of rows) {
    const key = categoryKey(row);
    options.set(key, { key, name: row.category, group: row.group });
  }
  for (const category of catalog.flatMap((c) => [c, ...(c.children ?? [])])) {
    if (
      category.is_income ||
      category.is_group ||
      category.archived ||
      category.exclude_from_budget ||
      category.exclude_from_totals
    )
      continue;
    const key = String(category.id);
    const group = category.group_id ? groups.get(category.group_id) : undefined;
    options.set(key, {
      key,
      name: category.name,
      group: group ?? options.get(key)?.group,
    });
  }
  return [...options.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function starterView(
  options: CategoryOption[],
): SpendingView | undefined {
  const categories = options
    .filter(
      (c) =>
        /^food$/i.test(c.group ?? "") ||
        /^(bars?|food|dining|restaurants?)$/i.test(c.name),
    )
    .map((c) => c.key);
  if (categories.length)
    return { id: "food-bars", name: "Food & Bars", categories, accounts: [] };
}

export function viewRows(rows: Expense[], view?: SpendingView) {
  if (!view) return rows;
  const categories = new Set(view.categories);
  const accounts = new Set(view.accounts);
  return rows.filter(
    (row) =>
      categories.has(categoryKey(row)) &&
      (!accounts.size || accounts.has(accountKey(row))),
  );
}

export function groupTotals(rows: Expense[], key: (item: Expense) => string) {
  const sums = new Map<string, number>();
  for (const row of rows) {
    const id = key(row);
    sums.set(id, (sums.get(id) ?? 0) + row.amount);
  }
  return sums;
}

export type ViewPreferences = {
  views: SpendingView[];
  selected: string;
  allGoal?: ViewGoal;
};

export function viewPlan(
  base: Plan,
  view: SpendingView | undefined,
  cycle: string,
): Plan {
  if (!view) return base;
  const goal = view.goal;
  return {
    ...base,
    interval: goal?.interval ?? "month",
    goals: goal?.interval === "month" ? { [cycle]: goal.amount } : {},
    weeklyGoals: goal?.interval === "week" ? { [cycle]: goal.amount } : {},
    bonuses: view.bonuses ?? [],
    // A named view has its own explicit filters, including categories
    // that might be excluded from the general budget.
    excluded: [],
    pending: true,
    recurring: true,
    entries: viewRows(base.entries, view),
  };
}
