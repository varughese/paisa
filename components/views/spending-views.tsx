import { memo, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Target,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Expenses, type Money } from "@/components/pace/expenses";
import { monthLabel } from "@/components/pace/calendar";
import {
  cycleKey,
  cycleStart,
  shiftCycle,
  dateKey,
  monthStart,
  period,
  shiftMonth,
  total,
  pad,
  type Expense,
} from "@/lib/pace";
import {
  accountKey,
  categoryKey,
  categoryOptions,
  groupTotals,
  starterView,
  viewRows,
  type SpendingView,
  type ViewGoal,
} from "@/lib/spending-views";
import type { LunchMoneyCategory } from "@/lib/lunch-money-client";
import { SpendingChart } from "./chart";
import { GoalStatus, GoalEditor } from "./goal";
import { ViewEditor } from "./editor";
import "./views.css";

type Preferences = {
  views: SpendingView[];
  selected: string;
  allGoal?: ViewGoal;
};
type Mode = "month" | "week" | "day";
type Props = {
  demo: boolean;
  rows: Expense[];
  goalRows: Expense[];
  catalog: LunchMoneyCategory[];
  store: string;
  money: Money;
  unit: number;
  currency: string;
  today: string;
  last: string;
  setLast: (month: string) => void;
  onSelect: (row: Expense) => void;
};

function shortMonth(key: string) {
  return monthStart(key).toLocaleDateString("en-US", { month: "short" });
}

const shortDate = (date: Date) =>
  date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
function weekEnd(key: string) {
  const end = cycleStart(key);
  end.setDate(end.getDate() + 6);
  return end;
}
function weekLabel(key: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatRange(cycleStart(key), weekEnd(key));
}

export const SpendingViews = memo(function SpendingViews({
  demo,
  rows,
  goalRows,
  catalog,
  store,
  money,
  unit,
  currency,
  today,
  last,
  setLast,
  onSelect,
}: Props) {
  const options = useMemo(
    () => categoryOptions(rows, catalog),
    [rows, catalog],
  );
  const accounts = useMemo(
    () =>
      new Map(
        rows.map((row) => [
          accountKey(row),
          row.accountName ?? accountKey(row),
        ]),
      ),
    [rows],
  );
  const [prefs, setPrefs] = useState<Preferences>(() => {
    const saved = localStorage.getItem(store);
    if (saved) return JSON.parse(saved);
    const initial = starterView(options);
    return { views: initial ? [initial] : [], selected: initial?.id ?? "" };
  });
  const current = today.slice(0, 7);
  const currentWeek = cycleKey(cycleStart(today), "week");
  const selected = prefs.views.find((v) => v.id === prefs.selected);
  const goal = selected ? selected.goal : prefs.allGoal;
  const [editor, setEditor] = useState<"new" | "edit" | "goal" | null>(null);
  const [month, setMonth] = useState(last);
  const [mode, setMode] = useState<Mode>(goal?.interval ?? "month");
  const [weekOffset, setWeekOffset] = useState(0);
  const [week, setWeek] = useState("");
  const [day, setDay] = useState("");
  const [focus, setFocus] = useState("");
  const daily = mode === "day";
  const weekly = mode === "week";
  const lastWeek = shiftCycle(currentWeek, weekOffset);
  const firstWeek = shiftCycle(lastWeek, -11);
  const activeWeek = week || lastWeek;
  const edit = editor === "edit" ? selected : undefined;
  function changeMode(next: Mode) {
    if (next === "week" || weekly) {
      setWeekOffset(0);
      setWeek("");
      setLast(current);
      setMonth(current);
    }
    setMode(next);
    setDay("");
  }
  function persist(next: Preferences) {
    localStorage.setItem(store, JSON.stringify(next));
    setPrefs(next);
    const nextGoal = next.selected
      ? next.views.find((v) => v.id === next.selected)?.goal
      : next.allGoal;
    changeMode(nextGoal?.interval ?? "month");
    setLast(current);
    setMonth(current);
    setFocus("");
    setEditor(null);
  }
  function saveGoal(next?: ViewGoal) {
    if (selected)
      persist({
        ...prefs,
        views: prefs.views.map((v) =>
          v === selected ? { ...v, goal: next } : v,
        ),
      });
    else persist({ ...prefs, allGoal: next });
  }
  const currentExpenses = useMemo(
    () => viewRows(goalRows, selected),
    [goalRows, selected],
  );
  const included = useMemo(() => viewRows(rows, selected), [rows, selected]);
  const focused = focus
    ? included.filter((r) => categoryKey(r) === focus)
    : included;
  function bucket(row: Expense) {
    if (weekly) return cycleKey(cycleStart(row.date), "week");
    return daily ? row.date : row.date.slice(0, 7);
  }
  const amounts = groupTotals(focused, bucket);
  const days = period(month).days;
  const bars = Array.from({ length: daily ? days : 12 }, (_, i) => {
    const id = weekly
      ? shiftCycle(firstWeek, i)
      : daily
        ? month + "-" + pad(i + 1)
        : shiftMonth(last, i - 11);
    const label = weekly
      ? i % 2 === 0
        ? shortDate(cycleStart(id))
        : ""
      : daily
        ? i === 0 || (i + 1) % 5 === 0
          ? String(i + 1)
          : ""
        : shortMonth(id);
    const title = weekly
      ? weekLabel(id)
      : daily
        ? shortMonth(month) + " " + (i + 1)
        : monthLabel(id);
    return {
      id,
      label,
      title,
      value: amounts.get(id) ?? 0,
      future: daily && id > today,
    };
  });
  const timeframe = weekly ? activeWeek : day || month;
  const periodRows = included.filter((r) =>
    weekly ? bucket(r) === activeWeek : r.date.startsWith(timeframe),
  );
  const shown = focus
    ? periodRows.filter((r) => categoryKey(r) === focus)
    : periodRows;
  const totals = groupTotals(periodRows, categoryKey);
  const names = new Map(options.map((c) => [c.key, c.name]));
  const breakdown = [...totals].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  const max = Math.max(1, ...breakdown.map(([, sum]) => Math.abs(sum)));
  const first = shiftMonth(last, -11);
  const rangeLabel = weekly
    ? shortDate(cycleStart(firstWeek)) + " – " + shortDate(weekEnd(lastWeek))
    : daily
      ? monthLabel(month)
      : shortMonth(first) +
        " " +
        first.slice(0, 4) +
        " – " +
        shortMonth(last) +
        " " +
        last.slice(0, 4);
  const stepLabel = weekly ? "12 weeks" : daily ? "month" : "year";
  const previousWeekStart = shiftCycle(firstWeek, -12);
  function move(diff: number) {
    setDay("");
    setFocus("");
    if (weekly) {
      const offset = weekOffset + diff * 12;
      const endWeek = shiftCycle(currentWeek, offset);
      const endMonth = dateKey(weekEnd(endWeek)).slice(0, 7);
      // A chart always contains complete Monday–Sunday buckets, even across year boundaries.
      const nextStart = shiftCycle(endWeek, -11);
      if (nextStart < first + "-01" || endMonth > last)
        setLast(
          nextStart >= shiftMonth(current, -11) + "-01" ? current : endMonth,
        );
      setWeekOffset(offset);
      setWeek("");
      return;
    }
    const next = shiftMonth(daily ? month : last, daily ? diff : diff * 12);
    if (next > current) return;
    if (!daily || next < first || next > last) {
      setLast(daily && next > last ? shiftMonth(last, 12) : next);
    }
    setMonth(next);
  }
  const periodLabel = weekly
    ? weekLabel(activeWeek)
    : day
      ? new Date(day + "T12:00").toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : monthLabel(month);
  return (
    <main className="wrap views">
      <div className="intro">
        <h1>Spending views</h1>
        <Button onClick={() => setEditor("new")}>
          <Plus />
          New view
        </Button>
      </div>
      <div className="view-switcher">
        {[{ id: "", name: "All spending" }, ...prefs.views].map((v) => (
          <button
            key={v.id}
            aria-pressed={v.id === (selected?.id ?? "")}
            onClick={() => persist({ ...prefs, selected: v.id })}
          >
            {v.name}
          </button>
        ))}
        <div className="view-actions">
          {!goal && (
            <button onClick={() => setEditor("goal")}>
              <Target size={15} />
              Set goal
            </button>
          )}
          {selected && (
            <button className="edit-view" onClick={() => setEditor("edit")}>
              <Pencil size={13} />
              Edit view
            </button>
          )}
        </div>
      </div>
      {goal && (
        <GoalStatus
          goal={goal}
          rows={currentExpenses}
          money={money}
          edit={() => setEditor("goal")}
        />
      )}
      <div className="reports">
        <section className="panel view-chart">
          <div className="view-toolbar">
            <div className="view-mode" role="group" aria-label="Chart interval">
              {(["month", "week", "day"] as const).map((option) => (
                <button
                  key={option}
                  aria-pressed={mode === option}
                  onClick={() => {
                    if (mode !== option) changeMode(option);
                  }}
                >
                  {option === "week"
                    ? "Weekly"
                    : option === "day"
                      ? "Daily"
                      : "Monthly"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={
                  weekly
                    ? previousWeekStart <
                      (demo ? shiftMonth(current, -11) + "-01" : "2000-01-01")
                    : daily
                      ? (demo || first < "2001-01") && month === first
                      : demo || first < "2001-01"
                }
                aria-label={"Previous " + stepLabel}
                onClick={() => move(-1)}
              >
                <ChevronLeft />
              </Button>
              <span className="text-xs font-medium">{rangeLabel}</span>
              <Button
                size="icon-sm"
                variant="ghost"
                disabled={
                  weekly ? weekOffset === 0 : (daily ? month : last) >= current
                }
                aria-label={"Next " + stepLabel}
                onClick={() => move(1)}
              >
                <ChevronRight />
              </Button>
            </div>
          </div>
          <div className="view-readout">
            <div>
              <p className="text-sm text-muted-foreground">{periodLabel}</p>
              <strong>{money(total(shown))}</strong>
            </div>
            {focus && (
              <button className="focus-label" onClick={() => setFocus("")}>
                {names.get(focus)}
                <X size={14} />
              </button>
            )}
            {day && (
              <button className="text-xs underline" onClick={() => setDay("")}>
                Full month
              </button>
            )}
          </div>
          <SpendingChart
            {...{ bars, money, unit, currency }}
            mode={mode}
            goal={!focus && mode === goal?.interval ? goal.amount : undefined}
            active={weekly ? activeWeek : daily ? day : month}
            select={(key) => {
              if (weekly) setWeek(key);
              else if (daily) setDay(day === key ? "" : key);
              else setMonth(key);
            }}
          />
        </section>
        <section className="panel view-breakdown">
          <div className="flex items-center justify-between gap-2">
            <h2>By category</h2>
            <span className="text-xs text-muted-foreground">{periodLabel}</span>
          </div>
          {breakdown.length === 0 && (
            <p className="my-8 text-center text-sm text-muted-foreground">
              No spending for this period.
            </p>
          )}
          <div className="breakdown-items">
            {breakdown.map(([key, amount]) => (
              <button
                key={key}
                aria-pressed={key === focus}
                onClick={() => setFocus(key === focus ? "" : key)}
              >
                <span className="flex justify-between gap-2">
                  <span className="truncate">{names.get(key)}</span>
                  <strong>{money(amount)}</strong>
                </span>
                <span className="category-track">
                  <span
                    style={{ width: (100 * Math.abs(amount)) / max + "%" }}
                  />
                </span>
              </button>
            ))}
          </div>
          <div className="mt-auto flex justify-between border-t pt-4 font-medium">
            <span>Total</span>
            <span>{money(total(periodRows))}</span>
          </div>
        </section>
      </div>
      <Expenses
        key={JSON.stringify([prefs.selected, timeframe, focus])}
        rows={shown}
        {...{ today, money, onSelect }}
      />
      {editor === "goal" && (
        <GoalEditor
          {...{ goal, unit, currency }}
          name={selected?.name ?? "All spending"}
          onClose={() => setEditor(null)}
          onSave={saveGoal}
        />
      )}
      {(editor === "edit" || editor === "new") && (
        <ViewEditor
          {...{ unit, currency }}
          initial={edit}
          options={options}
          accounts={accounts}
          names={prefs.views.filter((v) => v !== edit).map((v) => v.name)}
          onClose={() => setEditor(null)}
          onDelete={() =>
            persist({
              ...prefs,
              views: prefs.views.filter((v) => v !== edit),
              selected: "",
            })
          }
          onSave={(v) =>
            persist({
              ...prefs,
              views: edit
                ? prefs.views.map((old) => (old === edit ? v : old))
                : [...prefs.views, v],
              selected: v.id,
            })
          }
        />
      )}
    </main>
  );
});
