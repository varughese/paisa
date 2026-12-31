import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  dayLabel,
  dates,
  transactionsFor,
  transactionRange,
  type PricedEntry,
  type Inspection,
} from "@/lib/comparison";

type Props = {
  rows: PricedEntry[];
  scope: Inspection;
  years: number[];
  currency: string;
  adjust: boolean;
  close: () => void;
};

export function Transactions({
  rows,
  scope,
  years,
  currency,
  adjust,
  close,
}: Props) {
  const [year, setYear] = useState(scope.year);
  const [q, search] = useState("");
  const [sort, order] = useState("largest");
  const [period, range] = useState("all");
  const [limit, show] = useState(50);
  const money = useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency],
  );
  const month = dates[scope.through].getUTCMonth();
  const { from, through } = transactionRange(year, scope.through, period);
  const cutoff = transactionRange(year, scope.through, "all").through;
  const items = transactionsFor(rows, { ...scope, year, through }, q, from);
  const net = items.reduce((s, t) => s + t.value, 0);
  items.sort((a, b) =>
    sort === "largest"
      ? Math.abs(b.value) - Math.abs(a.value)
      : sort === "refund"
        ? a.value - b.value
        : sort === "oldest"
          ? a.day - b.day
          : b.day - a.day,
  );
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <SheetContent className="w-full gap-0 bg-white sm:max-w-lg">
        <SheetHeader className="gap-2 border-b p-5">
          <SheetTitle className="pr-6 text-xl">{scope.name}</SheetTitle>
          <SheetDescription>
            {from === through ? "" : dayLabel(from) + " – "}
            {dayLabel(through)}, {year} ·{" "}
            {adjust ? "November 2026 dollars" : currency}
          </SheetDescription>
          <div className="flex items-center justify-between gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1">
              {years.map((y) => (
                <button
                  key={y}
                  className="rounded-md px-2 py-1.5 text-sm aria-pressed:bg-white aria-pressed:shadow-sm"
                  aria-pressed={year === y}
                  onClick={() => setYear(y)}
                >
                  {y}
                </button>
              ))}
            </div>
            <select
              aria-label="Transaction period"
              className="rounded-md border p-2 text-xs"
              value={period}
              onChange={(e) => range(e.target.value)}
            >
              <option value="all">
                {scope.through === 365 ? "Full year" : "Year to date"}
              </option>
              <option value="month">
                {dates[scope.through].toLocaleDateString("en-US", {
                  month: "short",
                  timeZone: "UTC",
                })}{" "}
                1–{dates[cutoff].getUTCDate()}
              </option>
              <option value="day">{dayLabel(cutoff)} only</option>
              {Array.from({ length: month }, (_, i) => (
                <option value={"m-" + i} key={i}>
                  {new Date(2024, i, 1).toLocaleDateString("en-US", {
                    month: "long",
                  })}
                </option>
              ))}
            </select>
          </div>
          <label className="flex items-center gap-2 rounded-lg border px-3 py-2">
            <Search size={16} />
            <input
              className="min-w-0 flex-1 text-sm outline-none"
              type="search"
              value={q}
              onChange={(e) => search(e.target.value)}
              placeholder="Search payees, notes, accounts or tags"
              aria-label="Search transactions"
            />
          </label>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
            <div aria-live="polite">
              <strong className="text-xl tabular-nums">
                {money.format(net)}
              </strong>
              <span className="ml-2 text-xs text-muted-foreground">
                {items.length} {items.length === 1 ? "entry" : "entries"}
              </span>
            </div>
            <select
              className="rounded-md border p-2 text-xs"
              aria-label="Sort transactions"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              <option value="largest">Largest first</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="refund">Refunds first</option>
            </select>
          </div>
        </SheetHeader>
        <div
          key={[year, q, period, sort].join(":")}
          className="min-h-0 flex-1 divide-y overflow-y-auto overscroll-contain px-5"
        >
          {!items.length && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No matching transactions.
            </p>
          )}
          {items.slice(0, limit).map((t) => (
            <div
              key={t.id}
              className="flex items-start justify-between gap-3 py-4 text-sm"
            >
              <div className="min-w-0 break-words">
                <div className="font-medium">
                  {t.payee || "Unnamed transaction"}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {dayLabel(t.day)} · {t.category} · {t.account}
                  {t.pending ? " · Pending" : ""}
                  {t.split ? " · Split" : ""}
                </div>
                {t.notes && (
                  <p className="mt-1.5 whitespace-pre-wrap text-xs">
                    {t.notes}
                  </p>
                )}
                {!!t.tags.length && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {t.tags.map((tag) => (
                      <button
                        key={tag}
                        className="rounded-full bg-slate-100 px-2 py-1 text-xs"
                        onClick={() => search(tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <span
                  className={
                    t.value < 0 ? "font-medium text-emerald-700" : "font-medium"
                  }
                >
                  {money.format(t.value)}
                </span>
                {adjust && (
                  <div className="mt-1 text-xs text-muted-foreground">
                    {money.format(t.amount)} original
                  </div>
                )}
              </div>
            </div>
          ))}
          {limit < items.length && (
            <button
              className="w-full py-4 text-sm font-medium"
              onClick={() => show(limit + 50)}
            >
              Show more
            </button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
