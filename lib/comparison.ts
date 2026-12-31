import type { ComparisonEntry } from "./lunch-money-client";

// BLS CUUR0000SA0, US city average, all items, unadjusted. The missing
// October 2025 observation uses the geometric mean of its neighbours.
// December 2026 is held at the final published observation (November).
const cpi: Record<number, number[]> = {
  2024: [
    308.417, 310.326, 312.332, 313.548, 314.069, 314.175, 314.54, 314.796,
    315.301, 315.664, 315.493, 315.605,
  ],
  2025: [
    317.671,
    319.082,
    319.799,
    320.795,
    321.465,
    322.561,
    323.048,
    323.976,
    324.8,
    Math.sqrt(324.8 * 324.122),
    324.122,
    324.054,
  ],
  2026: [
    325.252, 326.785, 330.213, 333.02, 335.123, 333.952, 333.918, 334.98,
    336.94, 337.511, 336.04, 336.04,
  ],
};

export const canAdjust = (years: number[], currency: string) =>
  currency === "USD" && years.every((y) => cpi[y]);

// One leap-year axis aligns the same month and day across years.
export const dates = Array.from(
  { length: 366 },
  (_, i) => new Date(Date.UTC(2024, 0, i + 1)),
);
const dateLabels = dates.map((date) =>
  date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
  }),
);
export const dayLabel = (day: number) => dateLabels[day];
export function dayIndex(date: string) {
  return (Date.parse("2024" + date.slice(4)) - Date.UTC(2024, 0, 1)) / 86400000;
}

export const groups = [
  {
    name: "Housing",
    color: "#99a9e1",
    categories: ["Rent", "Utilities", "Mortgage"],
  },
  {
    name: "Travel",
    color: "#50c7b1",
    categories: [
      "Flight",
      "Flights",
      "Lodging",
      "Vacation",
      "Train",
      "Misc Travel",
      "Travel",
    ],
  },
  {
    name: "Dining & bars",
    color: "#efae61",
    categories: ["Restaurants", "Bars", "Dining"],
  },
  {
    name: "Shopping & home",
    color: "#d794c9",
    categories: [
      "Fashion",
      "Furniture",
      "Household",
      "Electronics",
      "Laundry",
      "Shopping",
    ],
  },
  {
    name: "Health & fitness",
    color: "#8cbf72",
    categories: ["Health", "Fitness"],
  },
  {
    name: "Gifts & fun",
    color: "#62b5e6",
    categories: ["Gift", "Gifts", "Entertainment"],
  },
  { name: "Other", color: "#acacb4", categories: [] },
  { name: "Tax", color: "#ef8179", categories: ["Tax", "Taxes"] },
];

export function groupFor(category: string) {
  return (
    groups.find((g) =>
      g.categories.some((c) => c.toLowerCase() === category.toLowerCase()),
    ) ?? groups[6]
  );
}
export function presets(categories: string[]) {
  const match = (...names: string[]) =>
    categories.filter((c) => names.includes(groupFor(c).name));
  return [
    { label: "All spending", names: categories },
    {
      label: "No tax",
      names: categories.filter((c) => groupFor(c).name !== "Tax"),
    },
    {
      label: "No housing or tax",
      names: categories.filter(
        (c) => !["Housing", "Tax"].includes(groupFor(c).name),
      ),
    },
    { label: "Dining & bars", names: match("Dining & bars") },
    { label: "Travel", names: match("Travel") },
  ].filter(
    (p, i, all) =>
      p.names.length &&
      all.findIndex((x) => x.names.join("\0") === p.names.join("\0")) === i,
  );
}

export function priceEntries(rows: ComparisonEntry[], adjust: boolean) {
  return rows.map((t) => {
    const year = Number(t.date.slice(0, 4)),
      day = dayIndex(t.date);
    const factor = adjust
      ? cpi[2026][10] / cpi[year][dates[day].getUTCMonth()]
      : 1;
    return { ...t, day, year, value: t.amount * factor };
  });
}
export type PricedEntry = ReturnType<typeof priceEntries>[number];
export type Totals = Record<number, number>;
export interface Part {
  name: string;
  color: string;
  categories: string[];
  totals: Totals;
  children: Part[];
}
export function cumulative(rows: PricedEntry[], years: number[]) {
  const lines: Record<number, number[]> = Object.fromEntries(
    years.map((y) => [y, Array(366).fill(0)]),
  );
  for (const t of rows) lines[t.year][t.day] += t.value;
  for (const y of years)
    for (let d = 1; d < 366; d++) lines[y][d] += lines[y][d - 1];
  return lines;
}

export function breakdown(
  rows: PricedEntry[],
  years: number[],
  through: number,
) {
  const zero = (): Totals => Object.fromEntries(years.map((y) => [y, 0]));
  const leaves = new Map<string, Part>();
  for (const t of rows) {
    let part = leaves.get(t.category);
    if (!part) {
      part = {
        name: t.category,
        color: groupFor(t.category).color,
        categories: [t.category],
        totals: zero(),
        children: [],
      };
      leaves.set(t.category, part);
    }
    if (t.day <= through) part.totals[t.year] += t.value;
  }
  const parts: Part[] = [];
  for (const g of groups) {
    const children = [...leaves.values()]
      .filter((x) => groupFor(x.name) === g)
      .sort((a, b) => a.name.localeCompare(b.name));
    if (!children.length) continue;
    if (children.length === 1) {
      parts.push(children[0]);
      continue;
    }
    const totals = zero();
    for (const child of children)
      for (const y of years) totals[y] += child.totals[y];
    parts.push({
      name: g.name,
      color: g.color,
      categories: children.map((c) => c.name),
      totals,
      children,
    });
  }
  // A filtered group can itself be decomposed, e.g. travel into flights and lodging.
  if (parts.length === 1 && parts[0].children.length) {
    return parts[0].children.map((p, i) => ({
      ...p,
      color: groups[i % groups.length].color,
    }));
  }
  return parts;
}

export type Inspection = {
  name: string;
  categories: string[];
  year: number;
  through: number;
};
// A February cutoff on the shared axis must end on an actual date in the
// selected year. For example, February 2025 ends one day before axis day 59.
export function transactionRange(year: number, cutoff: number, period: string) {
  const month = dates[cutoff].getUTCMonth();
  const chosen = period.startsWith("m-") ? Number(period.slice(2)) : month;
  const first = dates.findIndex((d) => d.getUTCMonth() === chosen);
  const last = first + new Date(Date.UTC(year, chosen + 1, 0)).getUTCDate() - 1;
  const through = Math.min(last, cutoff);
  const from = period === "day" ? through : period === "all" ? 0 : first;
  return { from, through };
}

export function transactionsFor(
  rows: PricedEntry[],
  scope: Inspection,
  search: string,
  from: number,
) {
  const q = search.trim().toLowerCase();
  return rows.filter(
    (t) =>
      t.year === scope.year &&
      t.day >= from &&
      t.day <= scope.through &&
      scope.categories.includes(t.category) &&
      (!q ||
        [t.payee, t.category, t.notes, t.account, t.date, ...t.tags].some((x) =>
          x?.toLowerCase().includes(q),
        )),
  );
}
