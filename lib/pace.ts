import type { LunchMoneyTransaction } from "./lunch-money-client";

export interface Expense {
  id: string;
  date: string;
  authorizedDate?: string;
  postedDate?: string;
  payee: string;
  category: string;
  categoryId?: number;
  group?: string;
  accountKey?: string;
  accountName?: string;
  // Signed minor units of the budget's primary currency. Spending is positive.
  amount: number;
  pending?: boolean;
  recurring?: boolean;
  local?: boolean;
}

export type Interval = "week" | "month";

export interface Bonus {
  id: string;
  date: string;
  amount: number;
  label: string;
  miles?: number;
  rate?: number;
}

export interface Plan {
  interval: Interval;
  weeklyGoals: Record<string, number>;
  bonuses: Bonus[];
  mileRate?: number;
  goals: Record<string, number>;
  excluded: string[];
  pending: boolean;
  recurring: boolean;
  entries: Expense[];
}

export const emptyPlan: Plan = {
  interval: "month",
  weeklyGoals: {},
  bonuses: [],
  goals: {},
  excluded: [],
  pending: true,
  recurring: true,
  entries: [],
};
export const pad = (n: number) => String(n).padStart(2, "0");
export const monthKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
export const dateKey = (date: Date) =>
  `${monthKey(date)}-${pad(date.getDate())}`;
export const monthStart = (month: string) => new Date(month + "-01T00:00:00");
export function shiftMonth(month: string, diff: number) {
  const date = monthStart(month);
  date.setMonth(date.getMonth() + diff);
  return monthKey(date);
}

function bankDates(transaction: LunchMoneyTransaction) {
  const raw = transaction.plaid_metadata;
  if (!raw) return {};
  try {
    const metadata = typeof raw === "string" ? JSON.parse(raw) : raw;
    const day = (value: unknown) =>
      typeof value === "string" &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      dateKey(new Date(value + "T12:00")) === value
        ? value
        : undefined;
    return {
      authorizedDate: day(metadata?.authorized_date),
      postedDate:
        transaction.is_pending || metadata?.pending
          ? undefined
          : day(metadata?.date),
    };
  } catch {
    // A malformed optional Plaid payload shouldn't hide the expense.
    return {};
  }
}

export function fromLunchMoney(
  rows: LunchMoneyTransaction[],
  currency: string,
  unit: number,
) {
  const result = new Map<number, Expense>();
  for (const t of rows) {
    if (
      t.has_children ||
      t.group_id ||
      t.is_income ||
      t.exclude_from_totals ||
      t.exclude_from_budget
    )
      continue;
    // With debit_as_negative, amount flips sign but to_base may not.
    const amount = Number(t.amount);
    const category = t.category_name?.trim();
    if (!category && amount > 0) continue; // No category to identify a refund vs. income.
    const value =
      t.currency.toUpperCase() === currency.toUpperCase() ? amount : t.to_base;
    if (
      value == null ||
      !Number.isFinite(Number(value)) ||
      !Number.isFinite(amount)
    ) {
      throw new Error(
        "A transaction is missing its currency conversion. Check Lunch Money and retry.",
      );
    }
    const cost = -Math.sign(amount) * Math.round(Math.abs(value) * unit);
    if (cost)
      result.set(t.id, {
        id: String(t.id),
        ...bankDates(t),
        date: t.date,
        amount: cost,
        payee: t.payee || "Expense",
        category: category || "Uncategorized",
        categoryId: t.category_id ?? undefined,
        group: t.category_group_name?.trim() || undefined,
        accountKey: t.plaid_account_id
          ? "plaid:" + t.plaid_account_id
          : t.asset_id
            ? "asset:" + t.asset_id
            : undefined,
        accountName:
          t.account_display_name ||
          t.plaid_account_name ||
          t.asset_name ||
          undefined,
        pending: t.is_pending,
        recurring: !!t.recurring_id,
      });
  }
  return Array.from(result.values());
}

export const total = (rows: { amount: number }[]) =>
  rows.reduce((sum, row) => sum + row.amount, 0);

export function visibleExpenses(rows: Expense[], plan: Plan, today: string) {
  return [...plan.entries, ...rows]
    .filter(
      (t) =>
        t.date <= today &&
        (t.local ||
          ((!t.pending || plan.pending) &&
            (!t.recurring || plan.recurring) &&
            !plan.excluded.includes(t.category))),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
}

// Month keys are YYYY-MM. Week keys are the Monday's YYYY-MM-DD, even across years.
export function cycleKey(date: Date, interval: Interval) {
  if (interval === "month") return monthKey(date);
  const monday = new Date(date);
  monday.setDate(date.getDate() - ((date.getDay() + 6) % 7));
  return dateKey(monday);
}

export function cycleStart(key: string) {
  return key.length === 7 ? monthStart(key) : new Date(key + "T00:00:00");
}

export function shiftCycle(key: string, count: number) {
  if (key.length === 7) return shiftMonth(key, count);
  const day = cycleStart(key);
  day.setDate(day.getDate() + 7 * count);
  return dateKey(day);
}

export function goalsFor(plan: Plan) {
  return plan.interval === "week" ? plan.weeklyGoals : plan.goals;
}

// Each interval remembers its own goal history.
export function goalFor(month: string, goals: Plan["goals"]) {
  const keys = Object.keys(goals).sort();
  return goals[keys.filter((k) => k <= month).pop() ?? keys[0]] ?? 0;
}

export function period(key: string) {
  const start = cycleStart(key);
  const end = cycleStart(shiftCycle(key, 1));
  const days = key.length === 7 ? new Date(end.getTime() - 1).getDate() : 7;
  return { start, end, days, duration: end.getTime() - start.getTime() };
}

export function paceAt(
  now: Date,
  goal: number,
  spent: number,
  interval: Interval = "month",
  bonus = 0,
) {
  const { start, duration, days } = period(cycleKey(now, interval));
  const elapsed = now.getTime() - start.getTime();
  const accrued = Math.floor((goal * elapsed) / duration);
  // Bonuses unlock in full on their award date. They never reduce actual spending.
  const available = accrued + bonus - spent;
  const over = available < 0;
  const resets = spent >= goal + bonus;
  const target = over ? Math.min(goal, spent - bonus) : accrued + 1;
  const seconds = Math.ceil(((target * duration) / goal - elapsed) / 1000);
  const day =
    interval === "week" ? ((now.getDay() + 6) % 7) + 1 : now.getDate();
  return {
    available,
    accrued,
    over,
    resets,
    seconds,
    duration,
    days,
    daily: goal / days,
    average: spent / day,
  };
}

export function mileageReward(miles: number, rate: number) {
  return Math.round(miles * rate);
}

// Both screens use the same filtered expenses and current period bonuses.
export function goalProgress(
  now: Date,
  goal: { interval: Interval; amount: number },
  rows: Expense[],
  bonus = 0,
) {
  const key = cycleKey(now, goal.interval);
  const start = dateKey(cycleStart(key));
  const today = dateKey(now);
  const spent = total(
    rows.filter((row) => row.date >= start && row.date <= today),
  );
  return {
    spent,
    remaining: goal.amount + bonus - spent,
    reset: period(key).end,
    pace: paceAt(now, goal.amount, spent, goal.interval, bonus),
  };
}

export function countdown(seconds: number) {
  const days = Math.floor(seconds / 86400);
  return (
    (days ? days + "d " : "") +
    [
      Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60,
      seconds % 60,
    ]
      .map(pad)
      .join(":")
  );
}

function byDate(rows: { date: string; amount: number }[]) {
  const sums = new Map<string, number>();
  for (const row of rows)
    sums.set(row.date, (sums.get(row.date) ?? 0) + row.amount);
  return sums;
}

// A compressed scale keeps everyday purchases distinct even in months with a large bill.
export function spendingLevel(amount: number, peak: number) {
  if (amount <= 0 || peak <= 0) return 0;
  return Math.ceil(5 * Math.pow(Math.min(1, amount / peak), 0.4));
}

export function calendarDays(
  month: string,
  now: Date,
  plan: Plan,
  rows: Expense[],
) {
  const { start, end } = period(month);
  const today = dateKey(now);
  const costs = byDate(rows);
  const rewards = byDate(plan.bonuses);
  const result = [];
  // Include the portion of the first visible week that belongs to the previous month.
  const cursor = cycleStart(cycleKey(start, plan.interval));
  let spent = 0,
    bonus = 0;
  while (cursor < end) {
    const date = dateKey(cursor);
    const key = cycleKey(cursor, plan.interval);
    if (date === key || (plan.interval === "month" && cursor.getDate() === 1)) {
      spent = 0;
      bonus = 0;
    }
    const amount = costs.get(date) ?? 0;
    const added = rewards.get(date) ?? 0;
    spent += amount;
    bonus += added;
    const day = cursor.getDate();
    cursor.setDate(day + 1);
    if (date.slice(0, 7) !== month) continue;
    const { start: from, duration } = period(key);
    const goal = goalFor(key, goalsFor(plan));
    const cutoff = Math.min(now.getTime(), cursor.getTime());
    const balance =
      Math.floor((goal * (cutoff - from.getTime())) / duration) + bonus - spent;
    result.push({ day, date, amount, added, balance, future: date > today });
  }
  return result;
}

export function savings(
  current: string,
  rows: Expense[],
  goals: Plan["goals"],
  earliest: string,
  bonuses: Bonus[] = [],
) {
  const interval = current.length === 7 ? "month" : "week";
  const net = new Map<string, number>();
  function add(date: string, delta: number) {
    const key = cycleKey(cycleStart(date), interval);
    net.set(key, (net.get(key) ?? 0) + delta);
  }
  for (const row of rows) add(row.date, -row.amount);
  for (const bonus of bonuses) add(bonus.date, bonus.amount);
  const first = [...net.keys(), ...Object.keys(goals)].sort()[0];
  const history = [];
  for (
    let key = shiftCycle(current, -1);
    key >= first && key >= earliest;
    key = shiftCycle(key, -1)
  ) {
    history.push({ key, amount: goalFor(key, goals) + (net.get(key) ?? 0) });
  }
  return history;
}
