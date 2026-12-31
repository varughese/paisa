"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import useSWR from "swr";
import { useLunchMoneyKey } from "@/hooks/use-lunch-money-key";
import {
  ChevronRight,
  ChevronDown,
  Gift,
  CircleHelp,
  Clock3,
  Loader2,
  Pencil,
  PiggyBank,
  Plus,
  RefreshCw,
  Settings2,
  Target,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Connection, PlanSettings } from "./settings";
import {
  fetchTransactions,
  fetchCategories,
  fetchUser,
  type LunchMoneyUser,
} from "@/lib/lunch-money-client";
import {
  calendarDays,
  cycleKey,
  cycleStart,
  goalsFor,
  countdown,
  dateKey,
  emptyPlan,
  fromLunchMoney,
  goalFor,
  monthKey,
  monthStart,
  paceAt,
  period,
  savings,
  shiftMonth,
  total,
  visibleExpenses,
  type Bonus,
  type Expense,
  type Plan,
} from "@/lib/pace";
import { demoExpenses } from "@/lib/pace-demo";
import { Calendar, monthLabel } from "./calendar";
import { Expenses, Keypad } from "./expenses";
import { Bonuses, BonusList } from "./bonuses";
import {
  accountKey,
  categoryOptions,
  starterView,
  viewPlan,
  viewRows,
  type ViewPreferences,
} from "@/lib/spending-views";
import { ViewControls, type Editor } from "@/components/views/view-controls";
import { SpendingViews } from "@/components/views/spending-views";
import { Landscape } from "./landscape";
import "./pace.css";

type View =
  | "settings"
  | "bank"
  | "bonus"
  | "log"
  | "expense"
  | "about"
  | "connect"
  | null;
const noCategories: never[] = [];
const options = { revalidateOnFocus: false, shouldRetryOnError: false };
const dateLabel = (date: Date) =>
  date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

function transactionDate(day?: string) {
  return day
    ? new Date(day + "T12:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "Not provided";
}

function cycleLabel(key: string) {
  if (key.length === 7) return monthLabel(key);
  const { start, end } = period(key);
  end.setDate(end.getDate() - 1);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).formatRange(start, end);
}

function Spinner({ label = "Loading spending pace…" }: { label?: string }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" />
      {label}
    </div>
  );
}

export function PaceDashboard({ views = false }: { views?: boolean }) {
  const [key, connect] = useLunchMoneyKey();
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => {
      const next = new Date();
      // Views have their own live readout. Refresh the query dates at midnight.
      setNow((prev) =>
        views && prev && dateKey(prev) === dateKey(next) ? prev : next,
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [views]);
  const {
    data: user,
    error,
    mutate,
  } = useSWR(
    key ? ["lm-user", key] : null,
    ([, token]) => fetchUser(token),
    options,
  );
  if (error)
    return (
      <div className="grid min-h-[70vh] place-content-center gap-4 text-center">
        <p>Couldn’t load your Lunch Money account.</p>
        <Button onClick={() => mutate()}>Retry</Button>
        <Button variant="outline" onClick={() => connect("")}>
          Disconnect
        </Button>
      </div>
    );
  if (key === null || !now || (key && !user)) return <Spinner />;
  return (
    <Tracker
      key={user?.account_id ?? "demo"}
      views={views}
      token={key}
      now={now}
      user={user}
      connect={connect}
    />
  );
}

function Tracker({
  views,
  token,
  now,
  user,
  connect,
}: {
  views: boolean;
  token: string;
  now: Date;
  user?: LunchMoneyUser;
  connect: (key: string) => void;
}) {
  const current = monthKey(now);
  const today = dateKey(now);
  const currency = user?.primary_currency.toUpperCase() ?? "USD";
  const fmt = useMemo(
    () => new Intl.NumberFormat("en-US", { style: "currency", currency }),
    [currency],
  );
  const unit = 10 ** (fmt.resolvedOptions().maximumFractionDigits ?? 2);
  const money = useCallback(
    (value: number) => fmt.format(value / unit),
    [fmt, unit],
  );
  const store = "paisa:pace:" + (user?.account_id ?? "demo") + ":" + currency;
  const viewStore = store + ":views";
  const [savedViews, setSavedViews] = useState<ViewPreferences | null>(() =>
    JSON.parse(localStorage.getItem(viewStore) ?? "null"),
  );
  const [editor, setEditor] = useState<Editor>(null);
  const editing = editor === "new" || editor === "edit";
  const scope = savedViews?.views.find(
    (item) => item.id === savedViews.selected,
  );
  const [basePlan, setPlan] = useState<Plan>(() => {
    // Keep the existing Overview budget when both screens had an all-spending goal.
    const saved = localStorage.getItem(store);
    if (saved) return { ...emptyPlan, ...JSON.parse(saved) };
    const legacy = savedViews?.allGoal;
    if (legacy)
      return {
        ...emptyPlan,
        interval: legacy.interval,
        [legacy.interval === "week" ? "weeklyGoals" : "goals"]: {
          [cycleKey(now, legacy.interval)]: legacy.amount,
        },
      };
    return user
      ? emptyPlan
      : { ...emptyPlan, goals: { [shiftMonth(current, -2)]: 165000 } };
  });
  function save(next: Plan, close = true) {
    localStorage.setItem(store, JSON.stringify(next));
    setPlan(next);
    if (close) setModal(null);
  }
  const [modal, setModal] = useState<View>(null);
  const [selected, setSelected] = useState<Expense>();
  const [date, setDate] = useState("");
  const [past, setPast] = useState("");
  const interval = scope
    ? (scope.goal?.interval ?? "month")
    : basePlan.interval;
  const weekly = interval === "week";
  const cycle = cycleKey(now, interval);
  const plan = useMemo(
    () => viewPlan(basePlan, scope, cycle),
    [basePlan, scope, cycle],
  );
  const start = dateKey(cycleStart(cycle));
  const goals = goalsFor(plan);
  const firstGoal = Object.keys(goals).sort()[0]?.slice(0, 7);
  const january = current.slice(0, 4) + "-01";
  const first = user
    ? firstGoal && firstGoal < january
      ? firstGoal
      : january
    : shiftMonth(current, -2);
  const month = past >= first && past < current ? past : current;
  // Acquire the whole week touching the first of the month for the calendar.
  const firstCycle = cycleKey(monthStart(first), interval);
  const liveStart = dateKey(cycleStart(cycleKey(monthStart(current), "week")));
  const [showHistory, setShowHistory] = useState(false);
  const [lastMonth, setLastMonth] = useState("");
  const last = lastMonth || current;
  const setLast = useCallback(
    (month: string) => setLastMonth(month === current ? "" : month),
    [current],
  );
  const rangeStart = shiftMonth(last, -11) + "-01";
  const rangeEnd =
    last === current
      ? today
      : dateKey(new Date(monthStart(shiftMonth(last, 1)).getTime() - 1));
  const catalog = useSWR(
    token ? ["categories", token] : null,
    ([, key]) => fetchCategories(key),
    options,
  );
  const demo = useMemo(
    () =>
      user ? [] : demoExpenses(new Date(today + "T12:00"), views ? 12 : 3),
    [today, user, views],
  );
  const load = async ([, key, start, end]: string[]) =>
    fromLunchMoney(await fetchTransactions(key, start, end), currency, unit);
  const live = useSWR(token ? ["pace", token, liveStart, today] : null, load, {
    ...options,
    refreshInterval: 300000,
  });
  const reports = useSWR(
    (views || editing) && token
      ? [
          "pace",
          token,
          rangeStart,
          last === current
            ? dateKey(new Date(cycleStart(liveStart).getTime() - 1))
            : rangeEnd,
        ]
      : null,
    load,
    options,
  );
  const reportRows = useMemo(() => {
    if (!views && !editing) return [];
    const source = user
      ? [
          ...(reports.data ?? []),
          ...(last === current ? (live.data ?? []) : []),
        ]
      : demo;
    return [...basePlan.entries, ...source]
      .filter((row) => row.date >= rangeStart && row.date <= rangeEnd)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    views,
    editing,
    user,
    reports.data,
    live.data,
    last,
    current,
    demo,
    basePlan.entries,
    rangeStart,
    rangeEnd,
  ]);
  const history = useSWR(
    token && showHistory && first < current
      ? [
          "pace",
          token,
          dateKey(cycleStart(firstCycle)),
          dateKey(new Date(cycleStart(liveStart).getTime() - 1)),
        ]
      : null,
    load,
    options,
  );
  const rows = useMemo(
    () => [...(live.data ?? demo), ...(history.data ?? [])],
    [live.data, demo, history.data],
  );
  const choices = useMemo(() => {
    const source = reportRows.length
      ? reportRows
      : [...basePlan.entries, ...rows];
    const categories = categoryOptions(source, catalog.data ?? noCategories);
    const accounts = new Map(
      source.map((row) => [
        accountKey(row),
        row.accountName ?? accountKey(row),
      ]),
    );
    return { categories, accounts, starter: starterView(categories) };
  }, [reportRows, rows, basePlan.entries, catalog.data]);
  const prefs = savedViews ?? {
    views: choices.starter ? [choices.starter] : [],
    selected: "",
  };
  function updateViews(next: ViewPreferences) {
    localStorage.setItem(viewStore, JSON.stringify(next));
    setSavedViews(next);
  }
  function persist(next: ViewPreferences) {
    updateViews(next);
    setEditor(null);
    if (next.selected !== prefs.selected) {
      setLast(current);
      setDate("");
      setPast("");
    }
  }
  function editGoal() {
    if (scope) {
      setModal(null);
      setEditor("goal");
    } else setModal("settings");
  }
  const goal = goalFor(cycle, goals);
  const controls = (
    <ViewControls
      {...{ prefs, persist, editor, setEditor, editGoal, unit, currency }}
      selected={scope}
      hasGoal={!!goal}
      options={choices.categories}
      accounts={choices.accounts}
      loading={catalog.isLoading || reports.isLoading}
    />
  );
  const expenses = useMemo(
    () => visibleExpenses(viewRows(rows, scope), plan, today),
    [rows, plan, today, scope],
  );
  const chartRows = useMemo(() => {
    if (!views) return [];
    // Report rows already include local entries.
    return visibleExpenses(
      viewRows(reportRows, scope),
      { ...plan, entries: [] },
      today,
    );
  }, [views, reportRows, scope, plan, today]);
  const active = useMemo(
    () => expenses.filter((t) => t.date >= start),
    [expenses, start],
  );
  const spent = total(active);
  const bonuses = plan.bonuses.filter(
    (b) => b.date >= start && b.date <= today,
  );
  const bonus = total(bonuses);
  function saveBonuses(next: Bonus[]) {
    if (scope) {
      updateViews({
        ...prefs,
        views: prefs.views.map((item) =>
          item === scope ? { ...item, bonuses: next } : item,
        ),
      });
    } else save({ ...basePlan, bonuses: next }, false);
  }
  const removeBonus = (id: string) =>
    saveBonuses(plan.bonuses.filter((b) => b.id !== id));
  const pace = paceAt(now, goal || 1, spent, interval, bonus);
  const { over, seconds, available } = pace;
  const bank = useMemo(
    () => savings(cycle, expenses, goals, firstCycle, plan.bonuses),
    [cycle, expenses, goals, firstCycle, plan.bonuses],
  );
  const busy =
    live.isValidating ||
    history.isValidating ||
    reports.isValidating ||
    catalog.isValidating;
  const refresh = () => {
    live.mutate();
    history.mutate();
    reports.mutate();
    catalog.mutate();
  };
  const select = useCallback((row: Expense) => {
    setSelected(row);
    setModal("expense");
  }, []);
  const days = views ? [] : calendarDays(month, now, plan, expenses);
  const selectedDay = days.find((day) => day.date === date);
  const dayRows = useMemo(
    () => (date ? expenses.filter((row) => row.date === date) : []),
    [expenses, date],
  );
  const dayBonuses = selectedDay
    ? plan.bonuses.filter((b) => b.date === date)
    : [];
  const symbolParts = fmt.formatToParts(available / unit);
  const entries = active.filter((row) => row.local);
  const isMatch = (entry: Expense) =>
    active.some(
      (row) =>
        !row.local && row.amount === entry.amount && row.date === entry.date,
    );
  const match = user && entries.find(isMatch);
  const storageNote =
    "Stored on this device only. Remove it when the matching Lunch Money charge appears.";
  const messages = {
    settings: [
      scope
        ? "All spending settings"
        : goal
          ? "Pace settings"
          : "Set your spending goal",
      scope
        ? "The goal and filters here apply to All spending. Set a separate goal in Edit view. The running bonus rate applies to every view."
        : "Choose how often to start fresh. Your allowance grows continuously between resets.",
    ],
    bank: [
      "Piggy bank",
      `Each completed ${interval} adds its goal and bonuses minus spending. Past periods use your first ${weekly ? "weekly" : "monthly"} goal until you change it. History starts in ${monthLabel(first)} or your first active ${interval}, whichever is later.`,
    ],
    bonus: [
      "Bonuses",
      `${cycleLabel(cycle)} · ${money(bonus)} earned. Bonuses are available immediately and stay on this device.`,
    ],
    log: [
      "Log an expense",
      user ? storageNote : "Try a purchase or refund with the sample budget.",
    ],
    expense: [
      selected?.payee,
      selected?.local
        ? storageNote
        : user
          ? "Read-only transaction from Lunch Money"
          : "Sample transaction",
    ],
    about: [
      "How pace works",
      "Your spending goal is released a little at a time, every second. This is a spending guide, not an account balance.",
    ],
    connect: [
      "Connect Lunch Money",
      "Paisa remembers your key in this browser until you disconnect in Settings. Only connect on a trusted device.",
    ],
  };
  if (live.isLoading) return <Spinner />;
  if (live.error && !live.data)
    return (
      <div className="grid min-h-[70vh] place-content-center gap-4 text-center">
        <p>Couldn’t fetch your transactions.</p>
        <Button onClick={refresh}>Retry</Button>
        <Button variant="outline" onClick={() => connect("")}>
          Disconnect
        </Button>
      </div>
    );
  return (
    <div className="pace">
      <header className="topbar">
        <div className="wrap">
          <Link className="brand" href="/">
            <Image src="/icon.png" alt="" width={37} height={37} />
            Paisa
          </Link>
          <nav>
            <Link href="/" aria-current={views ? undefined : "page"}>
              Overview
            </Link>
            <Link href="/views" aria-current={views ? "page" : undefined}>
              Views
            </Link>
            <Link href="/compare">Compare</Link>
          </nav>
          <div className="tools">
            {user ? (
              <>
                <span className="source">
                  <i />
                  {user.budget_name}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Sync Lunch Money"
                  title="Sync Lunch Money"
                  onClick={refresh}
                  disabled={busy}
                >
                  <RefreshCw className={busy ? "animate-spin" : ""} />
                </Button>
              </>
            ) : (
              <>
                <span className="source demo">
                  <i />
                  Demo data
                </span>
                <Button
                  variant="outline"
                  className="connect"
                  onClick={() => setModal("connect")}
                >
                  Connect Lunch Money
                </Button>
              </>
            )}
            <Button
              aria-label="Settings"
              title="Settings"
              variant="ghost"
              size="icon"
              onClick={() => setModal("settings")}
            >
              <Settings2 />
            </Button>
          </div>
        </div>
      </header>

      {views ? (
        <>
          {catalog.error && (
            <p className="wrap pt-4 text-sm text-amber-800">
              Category list unavailable. Showing categories from transactions.{" "}
              <button className="underline" onClick={refresh}>
                Retry
              </button>
            </p>
          )}
          {reports.error || live.error ? (
            <div className="wrap py-16 text-center">
              <p className="mb-3">Couldn’t load spending history.</p>
              <Button onClick={refresh}>Retry</Button>
            </div>
          ) : (
            <>
              {(reports.isLoading || catalog.isLoading) && (
                <Spinner label="Loading spending history…" />
              )}
              <div hidden={reports.isLoading || catalog.isLoading}>
                {!catalog.isLoading && (catalog.data || !reports.isLoading) && (
                  <SpendingViews
                    key={JSON.stringify([scope?.id, interval, goal])}
                    {...{
                      today,
                      money,
                      currency,
                      unit,
                      last,
                      setLast,
                      controls,
                      editGoal,
                      bonus,
                    }}
                    goal={goal ? { amount: goal, interval } : undefined}
                    options={choices.categories}
                    rows={chartRows}
                    goalRows={expenses}
                    onSelect={select}
                    demo={!user}
                  />
                )}
              </div>
            </>
          )}
        </>
      ) : (
        <main className="wrap">
          <div className="intro">
            <div className="flex items-baseline gap-3">
              <h1>
                <button className="flex items-center gap-1" onClick={editGoal}>
                  This {interval}
                  <ChevronDown size={17} />
                </button>
              </h1>
              <span>{cycleLabel(cycle)}</span>
            </div>
            <section className="flex items-center gap-2">
              <button
                className="bank bonus"
                aria-label="Bonuses"
                onClick={() => setModal("bonus")}
              >
                <Gift size={17} />
                {bonus ? "+" + money(bonus) : "Add bonus"}
              </button>
              <button
                aria-label="Piggy bank"
                disabled={!goal}
                title={goal ? undefined : "Set a goal to track savings"}
                className="bank disabled:opacity-50"
                onClick={() => {
                  setShowHistory(true);
                  setModal("bank");
                }}
              >
                <PiggyBank size={18} />{" "}
                <span className="hidden sm:inline">Piggy bank</span>{" "}
                <ChevronRight className="hidden sm:inline" size={14} />
              </button>
            </section>
          </div>
          {controls}
          {live.error && (
            <p role="alert" className="pb-4 text-sm text-destructive">
              Sync failed. Showing the last successful sync.{" "}
              <button onClick={refresh}>Retry</button>
            </p>
          )}
          <div className="overview">
            <section
              className={"panel summary " + (goal && over ? "over" : "")}
            >
              <div className="hero">
                <Landscape />
                <div className="readout">
                  {!goal ? (
                    <>
                      <span className="status">Spent this {interval}</span>
                      <div
                        className={
                          "value " + (money(spent).length > 9 ? "timer" : "")
                        }
                      >
                        {money(spent)}
                      </div>
                      <div className="tick">Set a goal to track your pace</div>
                      <Button className="log" onClick={editGoal}>
                        <Target /> Set spending goal
                      </Button>
                    </>
                  ) : (
                    <>
                      <button
                        className="status"
                        onClick={() => setModal("about")}
                      >
                        <i />
                        {pace.resets
                          ? (weekly ? "Week" : "Month") + " resets in"
                          : over
                            ? "Back on track in"
                            : "Available to spend"}
                        <CircleHelp size={14} />
                      </button>
                      <div
                        className={
                          "value " +
                          (over || money(available).length > 9 ? "timer" : "")
                        }
                      >
                        {over
                          ? countdown(seconds)
                          : symbolParts.map(({ type, value }, i) =>
                              type === "fraction" || type === "decimal" ? (
                                <small key={i}>{value}</small>
                              ) : (
                                value
                              ),
                            )}
                      </div>
                      <div className="tick">
                        <Clock3 size={14} />
                        {over
                          ? money(-available) + " over pace"
                          : "Next " +
                            (currency === "USD" ? "cent" : money(1)) +
                            " in " +
                            (seconds < 60 ? seconds + "s" : countdown(seconds))}
                      </div>
                      <Button className="log" onClick={() => setModal("log")}>
                        <Plus /> Log expense
                      </Button>
                    </>
                  )}
                </div>
              </div>
              <div className="stats">
                <button onClick={editGoal}>
                  <span>
                    <Target />
                    Daily goal <Pencil className="edit" />
                  </span>
                  <strong>{goal ? money(pace.daily) : "Set goal"}</strong>
                </button>
                <div>
                  <span>
                    <TrendingUp />
                    Daily average
                  </span>
                  <strong>{money(pace.average)}</strong>
                </div>
                <button
                  onClick={() => {
                    setPast("");
                    setDate(date === today ? "" : today);
                  }}
                >
                  <span>
                    <Wallet />
                    Spent today
                  </span>
                  <strong>
                    {money(total(active.filter((t) => t.date === today)))}
                  </strong>
                </button>
              </div>
            </section>
            <Calendar
              now={now}
              month={month}
              first={first}
              hasGoal={!!goal}
              days={days}
              selected={date}
              money={money}
              setMonth={(key) => {
                setDate("");
                setPast(key === current ? "" : key);
                setShowHistory(true);
              }}
              onDay={(key) => setDate(date === key ? "" : key)}
              loading={
                month !== current && (history.isLoading || !!history.error)
              }
            />
          </div>
          {past && (history.error || history.isLoading) && (
            <div className="mt-3 text-sm">
              {history.error ? (
                <button onClick={refresh}>History unavailable. Retry</button>
              ) : (
                "Loading history…"
              )}
            </div>
          )}
          {match && (
            <button
              className="mt-4 text-left text-sm text-amber-800 underline"
              onClick={() => select(match)}
            >
              A synced charge matches a local expense. Review possible duplicate
              →
            </button>
          )}
          <Expenses
            key={JSON.stringify([scope?.id, selectedDay ? "date" : cycle])}
            rows={selectedDay ? dayRows : active}
            header={
              selectedDay && (
                <>
                  <div className="expense-title gap-2">
                    <div aria-live="polite" aria-atomic="true">
                      <h2>{dateLabel(new Date(date + "T12:00"))}</h2>
                      <div className="mt-1 flex flex-wrap gap-x-3 text-sm tabular-nums">
                        <span className="font-medium">
                          {money(selectedDay.amount)} spent
                        </span>
                        {!!goal && (
                          <span
                            className={
                              selectedDay.balance < 0
                                ? "text-red-700"
                                : "text-emerald-700"
                            }
                          >
                            {money(Math.abs(selectedDay.balance))}{" "}
                            {selectedDay.balance < 0
                              ? "over pace"
                              : "available"}{" "}
                            {date === today ? "now" : "at day’s end"}
                          </span>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label="Clear date filter"
                      onClick={() => setDate("")}
                    >
                      <X /> Clear
                    </Button>
                  </div>
                  {dayBonuses.length > 0 && (
                    <div className="px-4 pb-3 sm:px-6">
                      <BonusList
                        entries={dayBonuses}
                        money={money}
                        remove={removeBonus}
                      />
                    </div>
                  )}
                </>
              )
            }
            today={today}
            money={money}
            onSelect={select}
          />
        </main>
      )}

      <Dialog
        open={!!modal}
        onOpenChange={(open) => {
          if (!open) setModal(null);
        }}
      >
        {modal && (
          <DialogContent className="max-h-[92dvh] overflow-y-auto bg-white sm:max-w-md">
            <DialogTitle className="break-words pr-5">
              {messages[modal][0]}
            </DialogTitle>
            <DialogDescription>{messages[modal][1]}</DialogDescription>
            {modal === "connect" && <Connection onConnect={connect} />}
            {modal === "settings" && (
              <PlanSettings
                {...{ now, currency, unit, rows, save }}
                plan={basePlan}
                goal={goalFor(
                  cycleKey(now, basePlan.interval),
                  goalsFor(basePlan),
                )}
                live={!!user}
                disconnect={() => connect("")}
              />
            )}
            {modal === "bonus" && (
              <Bonuses
                key={cycle}
                {...{ today, start, money, unit }}
                rate={plan.mileRate ?? 10 * unit}
                entries={bonuses}
                add={(items) => saveBonuses([...items, ...plan.bonuses])}
                remove={removeBonus}
              />
            )}
            {modal === "log" && (
              <Keypad
                {...{ now, goal, spent, money, unit, interval, bonus }}
                scope={scope}
                choices={choices}
                onSave={(entry) =>
                  save({ ...basePlan, entries: [entry, ...basePlan.entries] })
                }
              />
            )}
            {modal === "expense" && selected && (
              <>
                <div className="text-2xl font-semibold">
                  {money(selected.amount)}
                </div>
                <p className="text-sm">
                  {!(selected.authorizedDate || selected.postedDate) &&
                    dateLabel(new Date(selected.date + "T12:00")) + " · "}
                  {selected.category}
                  {selected.pending && " · Pending"}
                </p>
                {(selected.authorizedDate || selected.postedDate) && (
                  <div className="grid gap-3 rounded-xl bg-muted/60 p-4 text-sm">
                    <dl className="grid grid-cols-[1fr_auto] gap-2">
                      <dt className="font-medium">Counted on</dt>
                      <dd className="text-right font-medium">
                        {transactionDate(selected.date)}
                      </dd>
                      <dt>Authorized</dt>
                      <dd className="text-right">
                        {transactionDate(selected.authorizedDate)}
                      </dd>
                      <dt>Posted</dt>
                      <dd className="text-right">
                        {selected.pending
                          ? "Pending"
                          : transactionDate(selected.postedDate)}
                      </dd>
                    </dl>
                    <p className="border-t pt-3 text-xs leading-relaxed text-muted-foreground">
                      Paisa uses the date in Lunch Money.{" "}
                      {!selected.authorizedDate
                        ? "The bank didn’t supply an authorization date. The purchase may have happened earlier."
                        : "The authorization date is usually closer to the purchase."}
                    </p>
                  </div>
                )}
                {selected.local && (
                  <Button
                    variant="destructive"
                    onClick={() =>
                      save({
                        ...basePlan,
                        entries: basePlan.entries.filter(
                          (r) => r.id !== selected.id,
                        ),
                      })
                    }
                  >
                    Remove local entry
                  </Button>
                )}
              </>
            )}
            {modal === "bank" &&
              (history.isLoading ? (
                <p>Loading history…</p>
              ) : history.error ? (
                <Button onClick={refresh}>Retry loading history</Button>
              ) : (
                <>
                  <strong className="text-3xl tabular-nums">
                    {money(bank.reduce((s, r) => s + r.amount, 0))}
                  </strong>
                  {!bank.length && (
                    <p className="text-sm text-muted-foreground">
                      Your first {interval} is still in progress.
                    </p>
                  )}
                  {bank.map((b) => (
                    <div
                      key={b.key}
                      className="flex justify-between border-t pt-3 text-sm"
                    >
                      <span>{cycleLabel(b.key)}</span>
                      <span
                        className={
                          b.amount < 0 ? "text-red-700" : "text-emerald-700"
                        }
                      >
                        {money(b.amount)}
                      </span>
                    </div>
                  ))}
                </>
              ))}
            {modal === "about" && (
              <div className="grid gap-3 text-sm leading-relaxed">
                <div className="flex justify-between">
                  {weekly ? "Weekly" : "Monthly"} goal{" "}
                  <strong>{money(goal)}</strong>
                </div>
                <div className="flex justify-between">
                  Released so far <strong>{money(pace.accrued)}</strong>
                </div>
                <div className="flex justify-between">
                  Bonuses <strong>+{money(bonus)}</strong>
                </div>
                <div className="flex justify-between">
                  Spent this {interval} <strong>{money(spent)}</strong>
                </div>
                <p>
                  When you spend ahead of pace, the timer shows how long it
                  takes to catch up without more purchases. On the calendar,
                  Spend shows daily spending after refunds. Darker days mean
                  more spending for this view and month. Pace shows where you
                  stood at day’s end. Today updates live.
                </p>
                <p>
                  Your daily goal is this {interval}’s goal divided by{" "}
                  {pace.days} days. Your daily average includes today.
                </p>
                <Button onClick={editGoal}>Edit goal</Button>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
