import { memo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  Bike,
  BusFront,
  CarFront,
  ChevronRight,
  Coffee,
  Delete,
  Film,
  Headphones,
  House,
  ReceiptText,
  Search,
  ShoppingBag,
  ShoppingCart,
  Utensils,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CategoryOption, SpendingView } from "@/lib/spending-views";
import { Input } from "@/components/ui/input";
import {
  countdown,
  dateKey,
  paceAt,
  type Interval,
  type Expense,
} from "@/lib/pace";

export type Money = (amount: number) => string;

function categoryIcon(name: string) {
  if (/coffee|café/i.test(name))
    return [Coffee, "bg-amber-100/75 text-amber-800"] as const;
  if (/grocer|supermarket/i.test(name))
    return [ShoppingCart, "bg-emerald-100/70 text-emerald-700"] as const;
  if (/transit|bus/i.test(name))
    return [BusFront, "bg-sky-100 text-sky-700"] as const;
  if (/transpor|car|gas|taxi/i.test(name))
    return [CarFront, "bg-blue-100/75 text-blue-700"] as const;
  if (/subscription|music/i.test(name))
    return [Headphones, "bg-violet-100 text-violet-700"] as const;
  if (/shopping|clothing/i.test(name))
    return [ShoppingBag, "bg-pink-100 text-pink-700"] as const;
  if (/food|dining|restaurant/i.test(name))
    return [Utensils, "bg-orange-100 text-orange-700"] as const;
  if (/entertainment/i.test(name))
    return [Film, "bg-purple-100 text-purple-700"] as const;
  if (/rent|home|utilities/i.test(name))
    return [House, "bg-yellow-100 text-yellow-800"] as const;
  if (/fitness|sport/i.test(name))
    return [Bike, "bg-lime-100 text-lime-800"] as const;
  return [ReceiptText, "bg-slate-100 text-slate-600"] as const;
}

export const Expenses = memo(function Expenses({
  rows,
  today,
  money,
  onSelect,
  header,
}: {
  rows: Expense[];
  today: string;
  money: Money;
  onSelect: (row: Expense) => void;
  header?: ReactNode;
}) {
  const yesterday = new Date(today + "T12:00");
  yesterday.setDate(yesterday.getDate() - 1);
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState(false);
  const [query, setQuery] = useState("");
  const filtered = rows.filter((r) =>
    (r.payee + " " + r.category)
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <section className="panel expenses">
      {header ?? (
        <div className="expense-title">
          {search ? (
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Search size={16} />
              <input
                autoFocus
                className="w-full py-2 text-sm outline-none"
                type="search"
                aria-label="Search expenses"
                placeholder="Search merchant or category"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label="Close search"
                onClick={() => {
                  setSearch(false);
                  setQuery("");
                }}
              >
                <X />
              </Button>
            </div>
          ) : (
            <>
              <h2>{expanded ? "All expenses" : "Recent expenses"}</h2>
              <div className="flex items-center gap-3">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Search expenses"
                  onClick={() => setSearch(true)}
                >
                  <Search />
                </Button>
                {rows.length > 5 && (
                  <button
                    className="flex items-center gap-1.5 text-sm font-medium"
                    onClick={() => setExpanded(!expanded)}
                  >
                    {expanded ? "Show less" : "View all"}
                    <ArrowRight
                      className={expanded ? "-rotate-90" : ""}
                      size={15}
                    />
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {!filtered.length && (
        <p className="py-7 text-center text-sm text-muted-foreground">
          {query
            ? "No matching expenses."
            : header
              ? "No expenses this day."
              : "No expenses for this period."}
        </p>
      )}
      {(expanded || header || search ? filtered : filtered.slice(0, 5)).map(
        (row) => {
          const [Icon, tone] = categoryIcon(row.category);
          const date =
            row.date === today
              ? "Today"
              : row.date === dateKey(yesterday)
                ? "Yesterday"
                : new Date(row.date + "T12:00").toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  });
          return (
            <button
              key={row.id}
              className="expense-row"
              onClick={() => onSelect(row)}
            >
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-full ${tone}`}
              >
                <Icon size={18} strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{row.payee}</span>
                <span className="mobile-meta">
                  {row.category} · {date}
                </span>
              </span>
              {row.pending && (
                <span className="text-xs text-muted-foreground">Pending</span>
              )}
              <span className="category">{row.category}</span>
              <span className="when">{date}</span>
              <span
                className={
                  "amount " + (row.amount < 0 ? "text-emerald-700" : "")
                }
              >
                {row.amount < 0 && "+"}
                {money(Math.abs(row.amount))}
              </span>
              <ChevronRight size={15} className="text-slate-400" />
            </button>
          );
        },
      )}
    </section>
  );
});

export function Keypad({
  now,
  goal,
  spent,
  bonus,
  interval,
  money,
  unit,
  scope,
  choices,
  onSave,
}: {
  scope?: SpendingView;
  choices: { categories: CategoryOption[]; accounts: Map<string, string> };
  now: Date;
  goal: number;
  spent: number;
  bonus: number;
  interval: Interval;
  money: Money;
  unit: number;
  onSave: (row: Expense) => void;
}) {
  const categories = scope?.categories.map(
    (key) =>
      choices.categories.find((c) => c.key === key) ?? {
        key,
        name: key.startsWith("name:") ? key.slice(5) : "Category " + key,
      },
  );
  const [digits, setDigits] = useState("");
  const [refund, setRefund] = useState(false);
  const [note, setNote] = useState("");
  const cost = Number(digits) * (refund ? -1 : 1);
  const next = paceAt(now, goal, spent + cost, interval, bonus);
  const duration = Math.ceil((Math.abs(cost) * next.duration) / goal / 1000);
  const press = (key: string) => {
    if (key === "±") setRefund(!refund);
    else if (key === "⌫") setDigits(digits.slice(0, -1));
    else if (
      /^\d+$/.test(key) &&
      digits.length + key.length <= 8 + Math.log10(unit)
    )
      setDigits((digits + key).replace(/^0+/, ""));
  };
  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!cost) return;
        const data = new FormData(e.currentTarget);
        const category = categories?.find(
          (c) => c.key === data.get("category"),
        );
        const account = data.get("account")?.toString();
        onSave({
          id: crypto.randomUUID(),
          date: dateKey(now),
          local: true,
          amount: cost,
          category: category?.name ?? "Local entry",
          categoryId:
            category && !category.key.startsWith("name:")
              ? Number(category.key)
              : undefined,
          accountKey: account,
          accountName: account ? choices.accounts.get(account) : undefined,
          payee: note.trim() || (refund ? "Refund" : "Expense"),
        });
      }}
    >
      <div className="text-center">
        <div className="text-xs font-medium text-muted-foreground">
          {refund ? "Refund" : "Expense"} · {countdown(duration)} of allowance
        </div>
        <input
          aria-label="Amount"
          autoFocus
          inputMode="none"
          className="w-full bg-transparent py-2 text-center text-3xl font-semibold tabular-nums outline-none"
          value={money(cost)}
          readOnly
          onKeyDown={(e) => {
            if (e.key === "Backspace") press("⌫");
            else if (e.key === "-") press("±");
            else if (e.key === "Enter") e.currentTarget.form?.requestSubmit();
            else press(e.key);
          }}
        />
        <p
          className={`text-sm ${next.over ? "text-red-700" : "text-emerald-700"}`}
        >
          {next.over
            ? (next.resets
                ? (interval === "week" ? "Week" : "Month") + " resets in "
                : "Back on track in ") + countdown(next.seconds)
            : money(next.available) + " left to spend"}
        </p>
      </div>
      <Input
        aria-label="Note"
        placeholder="Merchant or note (optional)"
        value={note}
        maxLength={90}
        onChange={(e) => setNote(e.target.value)}
      />
      {scope && (
        <div className="flex gap-2">
          <select
            aria-label="Expense category"
            name="category"
            className="min-w-0 flex-1 rounded-lg border bg-white p-2 text-sm"
          >
            {categories?.map((c) => (
              <option key={c.key} value={c.key}>
                {c.name}
              </option>
            ))}
          </select>
          {scope.accounts.length > 0 && (
            <select
              aria-label="Expense account"
              name="account"
              className="min-w-0 flex-1 rounded-lg border bg-white p-2 text-sm"
            >
              {scope.accounts.map((key) => (
                <option value={key} key={key}>
                  {choices.accounts.get(key) ?? key}
                </option>
              ))}
            </select>
          )}
        </div>
      )}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          {unit === 100
            ? "Enter amount in cents"
            : "Last digit adds " + money(1)}
        </span>
        <button
          type="button"
          aria-pressed={refund}
          onClick={() => press("±")}
          className="rounded-md border px-2 py-1 text-foreground"
        >
          ± {refund ? "Switch to expense" : "Switch to refund"}
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["7", "8", "9", "4", "5", "6", "1", "2", "3", "00", "0", "⌫"].map(
          (k) => (
            <button
              key={k}
              type="button"
              className="grid h-12 place-items-center rounded-lg bg-muted text-lg font-medium hover:bg-slate-200 active:scale-95"
              onClick={() => press(k)}
              aria-label={k === "⌫" ? "Backspace" : k}
            >
              {k === "⌫" ? <Delete size={20} /> : k}
            </button>
          ),
        )}
      </div>
      <Button className="h-11" disabled={!cost}>
        Log {refund ? "refund" : "expense"}
      </Button>
    </form>
  );
}
