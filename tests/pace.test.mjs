import test from "node:test";
import assert from "node:assert/strict";
import {
  calendarDays,
  cycleKey,
  mileageReward,
  countdown,
  emptyPlan,
  fromLunchMoney,
  goalFor,
  paceAt,
  period,
  savings,
  spendingLevel,
  total,
  visibleExpenses,
} from "../lib/pace.ts";

const transaction = {
  id: 1,
  date: "2026-06-08",
  payee: "Store",
  amount: "-12.34",
  currency: "usd",
  to_base: 12.34,
  category_name: "Shopping",
};
const normalize = (...rows) =>
  fromLunchMoney(
    rows.map((row) => ({ ...transaction, ...row })),
    "USD",
    100,
  );

test("debits, refunds, conversions, splits and groups count once", () => {
  const rows = normalize(
    { id: 1, has_children: true },
    { id: 2, amount: "-8.00" },
    { id: 3, amount: "-4.34" },
    { id: 4, currency: "cad", amount: "-10.00", to_base: 7.33 },
    { id: 5, currency: "eur", amount: "2.00", to_base: -2.2 },
    { id: 6, group_id: 7 },
    { id: 7, is_group: true },
    { id: 7, is_group: true },
    { id: 8, is_income: true },
    { id: 9, exclude_from_totals: true },
    { id: 10, exclude_from_budget: true },
    { id: 11, category_name: null, amount: "50" },
    { id: 12, category_name: null, amount: "-5" },
  );
  assert.deepEqual(
    rows.map((r) => r.amount),
    [800, 434, 733, -220, 1234, 500],
  );
  assert.equal(rows.at(-1).category, "Uncategorized");
  assert.throws(
    () => normalize({ currency: "eur", to_base: null }),
    /conversion/,
  );
});

test("only visible transactions affect the pace", () => {
  const rows = normalize(
    {},
    { id: 2, is_pending: true },
    { id: 3, recurring_id: 123 },
    { id: 4, date: "2026-06-09" },
    { id: 5, category_name: "Rent" },
  );
  const plan = {
    ...emptyPlan,
    pending: false,
    recurring: false,
    excluded: ["Rent"],
  };
  assert.equal(total(visibleExpenses(rows, plan, "2026-06-08")), 1234);
  assert.equal(total(visibleExpenses(rows, emptyPlan, "2026-06-08")), 1234 * 4);
});

test("allowance ticks up, then a purchase counts down to the exact recovery time", () => {
  // One cent per second for a 30-day month.
  const goal = 30 * 86400;
  const now = new Date(2026, 5, 1, 0, 0, 59, 500);
  assert.equal(paceAt(now, goal, 0).available, 59);
  assert.equal(paceAt(now, goal, 0).seconds, 1);
  const red = paceAt(now, goal, 70);
  assert.equal(red.over, true);
  assert.equal(red.seconds, 11);
  const green = paceAt(new Date(2026, 5, 1, 0, 1, 10), goal, 70);
  assert.equal(green.available, 0);
  assert.equal(green.over, false);
  assert.equal(countdown(90001), "1d 01:00:01");
});

test("overspending beyond the entire goal counts down only to the reset", () => {
  assert.equal(
    paceAt(new Date(2026, 11, 31, 23, 59, 40), 10000, 20000).seconds,
    20,
  );
  assert.equal(paceAt(new Date(2027, 0, 1), 10000, 0).available, 0);
});

test("a day shows the cumulative position at local midnight, today shows the live amount", () => {
  const now = new Date(2026, 5, 3, 12);
  const rows = normalize({ date: "2026-06-01", amount: "-15.00" });
  const days = calendarDays(
    "2026-06",
    now,
    { ...emptyPlan, goals: { "2026-06": 30000 } },
    rows,
  );
  assert.equal(days[0].balance, -500);
  assert.equal(days[1].balance, 500);
  assert.equal(days[2].balance, paceAt(now, 30000, 1500).available);
  assert.equal(days[3].future, true);
  assert.equal(period("2024-02").days, 29);
  assert.equal(period("2026-03").end.getHours(), 0);
  assert.equal(period("2026-03").days, 31);
});

test("piggy bank includes previous months only and respects historic goals", () => {
  const goals = { "2026-11": 10000, "2026-12": 8000 };
  assert.equal(goalFor("2027-01", goals), 8000);
  const rows = normalize(
    { date: "2026-12-04", amount: "-85" },
    { id: 2, date: "2027-01-01" },
  );
  assert.deepEqual(savings("2027-01", rows, goals, "2026-01"), [
    { key: "2026-12", amount: -500 },
    { key: "2026-11", amount: 10000 },
  ]);
});

test("weekly intervals reset Monday at local midnight, even across New Year", () => {
  const sunday = new Date(2027, 0, 3, 23, 59, 59);
  assert.equal(cycleKey(sunday, "week"), "2026-12-28");
  const end = paceAt(sunday, 70000, 92000, "week", 1000);
  assert.equal(end.resets, true);
  assert.equal(end.seconds, 1);
  assert.equal(cycleKey(new Date(2027, 0, 4), "week"), "2027-01-04");
  const next = paceAt(new Date(2027, 0, 4), 70000, 0, "week");
  assert.equal(next.available, 0);
  assert.equal(next.daily, 10000);
  assert.equal(next.days, 7);
  const dst = period("2026-03-02");
  assert.equal(dst.end.getHours(), 0);
  assert.equal(dst.end.getDate(), 9);
});

test("weekly calendar includes previous month spending, unlocks dated rewards, then resets", () => {
  const plan = {
    ...emptyPlan,
    interval: "week",
    weeklyGoals: { "2026-12-28": 70000 },
    bonuses: [{ date: "2027-01-02", amount: 15000 }],
  };
  const rows = normalize({ date: "2026-12-30", amount: "-710.00" });
  const days = calendarDays("2027-01", new Date(2027, 0, 4, 12), plan, rows);
  assert.equal(days[0].balance, -21000);
  assert.equal(days[1].balance, 4000);
  assert.equal(days[2].balance, 14000);
  assert.equal(days[3].balance, 5000);
  assert.equal(days[3].added, 0);
  assert.deepEqual(
    savings("2027-01-04", rows, plan.weeklyGoals, "2026-12-28", plan.bonuses),
    [{ key: "2026-12-28", amount: 14000 }],
  );
});

test("a running bonus instantly reduces recovery, without altering spend or release speed", () => {
  const reward = mileageReward(3.25, 1000);
  assert.equal(reward, 3250);
  const now = new Date(2026, 5, 1, 12);
  const before = paceAt(now, 7000, 2000, "week");
  const after = paceAt(now, 7000, 2000, "week", reward);
  assert.equal(before.seconds, 36 * 3600);
  assert.equal(paceAt(now, 7000, 2000, "week", 1000).seconds, 12 * 3600);
  assert.equal(after.available, 1750);
  assert.equal(after.average, before.average);
  assert.equal(after.daily, before.daily);
  assert.equal(after.accrued, before.accrued);
  assert.equal(paceAt(now, 7000, 7500, "week", 1000).resets, false);
});

test("monthly bonuses affect the day awarded and never carry into the next month", () => {
  const plan = {
    ...emptyPlan,
    goals: { "2026-06": 30000 },
    bonuses: [{ date: "2026-06-30", amount: 500 }],
  };
  const now = new Date(2026, 6, 1);
  const june = calendarDays("2026-06", now, plan, []);
  assert.equal(june[28].balance, 29000);
  assert.equal(june[29].balance, 30500);
  assert.equal(calendarDays("2026-07", now, plan, [])[0].balance, 0);
  assert.deepEqual(
    savings("2026-07", [], plan.goals, "2026-06", plan.bonuses),
    [{ key: "2026-06", amount: 30500 }],
  );
});

test("bank metadata explains authorization and posting without changing the budget date", () => {
  const [purchase, missing, pending, malformed, invalid] = normalize(
    {
      id: 1,
      plaid_metadata: JSON.stringify({
        authorized_date: "2026-06-07",
        date: "2026-06-09",
      }),
    },
    { id: 2, plaid_metadata: { authorized_date: null, date: "2026-06-08" } },
    {
      id: 3,
      is_pending: true,
      plaid_metadata: { authorized_date: "2026-06-07", date: "2026-06-08" },
    },
    { id: 4, plaid_metadata: "not JSON" },
    {
      id: 5,
      plaid_metadata: { authorized_date: "2026-02-30", date: "invalid" },
    },
  );
  assert.equal(purchase.date, "2026-06-08");
  assert.equal(purchase.authorizedDate, "2026-06-07");
  assert.equal(purchase.postedDate, "2026-06-09");
  assert.equal(missing.authorizedDate, undefined);
  assert.equal(missing.postedDate, "2026-06-08");
  assert.equal(pending.postedDate, undefined);
  assert.equal(pending.authorizedDate, "2026-06-07");
  assert.equal(malformed.amount, 1234);
  assert.equal(invalid.authorizedDate, undefined);
  assert.equal(invalid.postedDate, undefined);
});

test("spending shades use the active peak, with no intensity for net refunds or zero", () => {
  assert.equal(spendingLevel(0, 0), 0);
  assert.equal(spendingLevel(-50, 500), 0);
  assert.equal(spendingLevel(500, 500), 5);
  assert.ok(spendingLevel(1000, 250000) < spendingLevel(10000, 250000));
  assert.ok(spendingLevel(500, 500) > spendingLevel(500, 10000));
  const levels = Array.from({ length: 1001 }, (_, i) => spendingLevel(i, 1000));
  assert.deepEqual([...new Set(levels)], [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(
    levels,
    [...levels].sort((a, b) => a - b),
  );
});
