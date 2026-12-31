import test from "node:test";
import assert from "node:assert/strict";
import {
  categoryOptions,
  groupTotals,
  starterView,
  viewRows,
  categoryKey,
} from "../lib/spending-views.ts";
import { fromLunchMoney, goalProgress } from "../lib/pace.ts";

const lunch = {
  id: 1,
  date: "2026-12-10",
  currency: "usd",
  payee: "Cafe",
  category_id: 2,
  category_name: "Dining",
  category_group_name: "Food",
  amount: "-15.75",
  plaid_account_id: 1,
};
const rows = fromLunchMoney(
  [
    lunch,
    { ...lunch, id: 2, date: "2026-12-13", amount: "2.25" },
    {
      ...lunch,
      id: 3,
      category_id: 3,
      category_name: "Bars",
      category_group_name: "Nightlife",
      amount: "-4.50",
      plaid_account_id: 2,
    },
    {
      ...lunch,
      id: 4,
      category_id: 4,
      category_name: "Grocery",
      category_group_name: null,
    },
    {
      ...lunch,
      id: 5,
      date: "2026-11-01",
      plaid_account_id: null,
      asset_id: 1,
    },
    {
      ...lunch,
      id: 6,
      category_id: null,
      category_name: null,
      category_group_name: null,
    },
  ],
  "USD",
  100,
);

test("catalog has one entry per ID, including unused group children and uncategorized spending", () => {
  const child = { id: 5, name: "Takeout", group_id: 1 };
  const choices = categoryOptions(rows, [
    { id: 1, is_group: true, name: "Food", children: [child] },
    child,
    { id: 2, group_id: 1, name: "Restaurants" },
    { id: 6, is_income: true, name: "Salary" },
  ]);
  assert.deepEqual(
    choices.map((c) => c.name),
    ["Bars", "Grocery", "Restaurants", "Takeout", "Uncategorized"],
  );
  assert.deepEqual(starterView(choices).categories.sort(), ["2", "3", "5"]);
});

test("month and category totals count only selected spending and net out refunds", () => {
  const view = starterView(categoryOptions(rows, []));
  const selected = viewRows(rows, view);
  assert.deepEqual(
    [...groupTotals(selected, (r) => r.date.slice(0, 7))],
    [
      ["2026-12", 1800],
      ["2026-11", 1575],
    ],
  );
  assert.deepEqual(
    [
      ...groupTotals(
        selected.filter((r) => r.date.startsWith("2026-12")),
        categoryKey,
      ),
    ],
    [
      ["2", 1350],
      ["3", 450],
    ],
  );
});

test("account filters intersect selected category IDs without confusing asset and bank accounts", () => {
  const view = { categories: ["2", "3"], accounts: ["plaid:1"] };
  assert.deepEqual(
    viewRows(rows, view).map((r) => r.id),
    ["1", "2"],
  );
  assert.deepEqual(
    viewRows(rows, { ...view, accounts: ["asset:1"] }).map((r) => r.id),
    ["5"],
  );
  assert.equal(viewRows(rows, { ...view, categories: ["missing"] }).length, 0);
  assert.equal(viewRows(rows).length, 6);
});

test("view goals measure filtered net spending independently for each reset interval", () => {
  const weekly = {
    categories: ["2"],
    accounts: ["plaid:1"],
    goal: { interval: "week", amount: 2000 },
  };
  const monthly = {
    categories: ["2", "3"],
    accounts: [],
    goal: { interval: "month", amount: 1600 },
  };
  const now = new Date(2026, 11, 13, 12);
  const food = goalProgress(now, weekly.goal, viewRows(rows, weekly));
  const dining = goalProgress(now, monthly.goal, viewRows(rows, monthly));
  assert.equal(food.spent, 1350);
  assert.equal(food.remaining, 650);
  assert.equal(food.pace.available, Math.floor((2000 * 6.5) / 7) - 1350);
  assert.equal(food.reset.getTime(), new Date(2026, 11, 14).getTime());
  assert.equal(dining.spent, 1800);
  assert.equal(dining.remaining, -200);
  assert.equal(dining.pace.resets, true);
  assert.equal(dining.reset.getTime(), new Date(2027, 0, 1).getTime());
  const monday = new Date(2026, 11, 14);
  assert.equal(
    goalProgress(monday, weekly.goal, viewRows(rows, weekly)).spent,
    0,
  );
  assert.equal(
    goalProgress(monday, monthly.goal, viewRows(rows, monthly)).spent,
    1800,
  );
});

test("January starts a fresh month without cutting a weekly view short", () => {
  const entries = [
    { date: "2026-12-27", amount: 900 },
    { date: "2026-12-28", amount: 2000 },
    { date: "2027-01-01", amount: 750 },
    { date: "2027-01-02", amount: 500 },
  ];
  const now = new Date(2027, 0, 1, 12);
  const week = goalProgress(now, { interval: "week", amount: 5000 }, entries);
  const month = goalProgress(
    now,
    { interval: "month", amount: 10000 },
    entries,
  );
  assert.equal(week.spent, 2750);
  assert.equal(month.spent, 750);
  assert.equal(week.reset.getTime(), new Date(2027, 0, 4).getTime());
});
