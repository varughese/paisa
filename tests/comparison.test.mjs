import test from "node:test";
import assert from "node:assert/strict";
import { fetchComparison } from "../lib/lunch-money-client.ts";
import {
  breakdown,
  canAdjust,
  cumulative,
  dayIndex,
  presets,
  priceEntries,
  transactionsFor,
  transactionRange,
} from "../lib/comparison.ts";

const years = [2024, 2025, 2026];
const rows = [
  { date: "2024-02-29", amount: 40, category: "Flight" },
  { date: "2025-03-01", amount: 15, category: "Rent" },
  { date: "2026-01-03", amount: 52, category: "Flight" },
  { date: "2026-03-01", amount: -7, category: "Flight", notes: "Refund" },
  { date: "2026-03-01", amount: 20, category: "Lodging" },
  { date: "2026-04-02", amount: 5, category: "Unknown" },
].map((row, i) => ({
  id: i,
  payee: "Store",
  account: "Main",
  tags: ["Trip"],
  ...row,
}));

test("align calendar dates and carry the leap-day balance forward", () => {
  const lines = cumulative(priceEntries(rows, false), years);
  assert.equal(dayIndex("2026-03-01"), 60);
  assert.equal(lines[2024][58], 0);
  assert.equal(lines[2024][59], 40);
  assert.equal(lines[2025][59], 0);
  assert.equal(lines[2025][60], 15);
  assert.equal(lines[2026][60], 65);
  assert.equal(lines[2026][365], 70);
});

test("the lines, stacks and drilldowns agree across dates, pricing and presets", () => {
  const choices = presets([...new Set(rows.map((t) => t.category))]);
  for (const adjust of [true, false])
    for (const choice of choices) {
      const priced = priceEntries(rows, adjust);
      const selected = priced.filter((t) => choice.names.includes(t.category));
      const lines = cumulative(selected, years);
      for (const through of [0, 58, 59, 60, 365]) {
        const parts = breakdown(selected, years, through);
        for (const year of years) {
          const total = parts.reduce((sum, p) => sum + p.totals[year], 0);
          assert.ok(Math.abs(total - lines[year][through]) < 1e-8);
          for (const part of parts) {
            const scope = { year, through, categories: part.categories };
            const matches = transactionsFor(priced, scope, "", 0);
            assert.ok(
              Math.abs(
                part.totals[year] - matches.reduce((s, t) => s + t.value, 0),
              ) < 1e-8,
            );
          }
        }
      }
    }
});

test("searches retain category, year and date filters including credits", () => {
  const priced = priceEntries(rows, false);
  const scope = { year: 2026, categories: ["Flight"], through: 60 };
  assert.deepEqual(
    transactionsFor(priced, scope, "trip", 60).map((t) => t.amount),
    [-7],
  );
  assert.deepEqual(
    transactionsFor(priced, scope, " REFUND ", 0).map((t) => t.amount),
    [-7],
  );
  assert.equal(transactionsFor(priced, scope, "Main", 0).length, 2);
  assert.equal(transactionsFor(priced, scope, "Lodging", 0).length, 0);
});
test("CPI only applies to supported USD years and preserves original amounts", () => {
  assert.ok(canAdjust(years, "USD"));
  assert.ok(!canAdjust(years, "EUR"));
  assert.ok(!canAdjust([2025, 2026, 2027], "USD"));
  const [oct, dec] = priceEntries(
    [
      { ...rows[0], date: "2025-10-31" },
      { ...rows[0], date: "2026-12-31" },
    ],
    true,
  );
  assert.equal(oct.amount, 40);
  assert.ok(
    Math.abs(oct.value - (40 * 336.04) / Math.sqrt(324.8 * 324.122)) < 1e-8,
  );
  assert.equal(dec.value, 40);
});

test("comparison pages account data, skips investments, and counts each expense once", async (t) => {
  const tx = {
    id: 1,
    plaid_account_id: 11,
    date: "2026-03-01",
    amount: "10.125",
    currency: "usd",
    category_id: 3,
    payee: "Cafe",
    tag_ids: [5],
    split_parent_id: 20,
  };
  let paged = false;
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams: p } = new URL(url);
    const json = (body) => Response.json(body);
    switch (pathname) {
      case "/v2/categories":
        return json({
          categories: [
            { id: 1, is_income: true },
            { id: 2, exclude_from_totals: true },
            { id: 3, name: "Food" },
          ],
        });
      case "/v2/plaid_accounts":
        return json({
          plaid_accounts: [
            { id: 11, type: "credit", display_name: "Card" },
            { id: 12, type: "other asset", name: "Plan 401(k)" },
            { id: 13, type: "investment" },
          ],
        });
      case "/v2/manual_accounts":
        return json({ manual_accounts: [{ id: 14, type: "investment" }] });
      case "/v2/tags":
        return json({ tags: [{ id: 5, name: "Lunch" }] });
      case "/v2/transactions": {
        assert.equal(p.get("include_pending"), "true");
        assert.ok(!["12", "13"].includes(p.get("plaid_account_id")));
        assert.notEqual(p.get("manual_account_id"), "14");
        if (p.get("plaid_account_id") !== "11")
          return json({ transactions: [], has_more: false });
        if (p.get("offset") === "0")
          return json({ transactions: [tx], has_more: true });
        assert.equal(p.get("offset"), "1");
        paged = true;
        return json({
          has_more: false,
          transactions: [
            tx,
            { ...tx, id: 20, is_split_parent: true },
            { ...tx, id: 21, group_parent_id: 50 },
            { ...tx, id: 22, category_id: 1 },
            { ...tx, id: 23, category_id: 2 },
            { ...tx, id: 24, currency: "eur", to_base: -3 },
          ],
        });
      }
      default:
        assert.fail("Unexpected resource");
    }
  });
  const { rows } = await fetchComparison(
    "test",
    "2024-01-01",
    "2026-12-31",
    "USD",
  );
  assert.ok(paged);
  assert.deepEqual(
    rows.map((t) => t.amount),
    [10.125, -3],
  );
  assert.equal(rows[0].account, "Card");
  assert.equal(rows[0].split, true);
  assert.deepEqual(rows[0].tags, ["Lunch"]);
});

test("drawer month and day filters use the actual last day of February", () => {
  assert.deepEqual(transactionRange(2024, 365, "m-1"), {
    from: 31,
    through: 59,
  });
  assert.deepEqual(transactionRange(2025, 365, "m-1"), {
    from: 31,
    through: 58,
  });
  assert.deepEqual(transactionRange(2026, 59, "day"), {
    from: 58,
    through: 58,
  });
  assert.deepEqual(transactionRange(2026, 60, "month"), {
    from: 60,
    through: 60,
  });
  assert.deepEqual(transactionRange(2026, 365, "all"), {
    from: 0,
    through: 365,
  });
});
