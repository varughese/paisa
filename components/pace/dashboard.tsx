"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import useSWR from "swr";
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
  type Expense,
  type Plan,
} from "@/lib/pace";
import { demoExpenses } from "@/lib/pace-demo";
import { Calendar, monthLabel } from "./calendar";
import { Expenses, Keypad } from "./expenses";
import { Bonuses, BonusList } from "./bonuses";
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
  const [key, setKey] = useState<string | null>(null);
  const [now, setNow] = useState<Date>();
  useEffect(() => {
    setKey(
      sessionStorage.getItem("lm_api_key") ??
        localStorage.getItem("lm_api_key") ??
        "",
    );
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
  function connect(token: string) {
    localStorage.removeItem("lm_api_key");
    if (token) sessionStorage.setItem("lm_api_key", token);
    else sessionStorage.removeItem("lm_api_key");
    setKey(token);
  }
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
  const [plan, setPlan] = useState<Plan>(() => {
    const saved = localStorage.getItem(store);
    if (saved) return { ...emptyPlan, ...JSON.parse(saved) };
    return user
      ? emptyPlan
      : { ...emptyPlan, goals: { [shiftMonth(current, -2)]: 165000 } };
  });
  function save(next: Plan, close = true) {
    localStorage.setItem(store, JSON.stringify(next));
    setPlan(next);
    if (close) setView(null);
  }
  const [view, setView] = useState<View>(null);
  const [selected, setSelected] = useState<Expense>();
  const [date, setDate] = useState("");
  const [past, setPast] = useState("");
  const { interval } = plan;
  const weekly = interval === "week";
  const cycle = cycleKey(now, interval);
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
  const liveStart = dateKey(
    cycleStart(cycleKey(monthStart(current), views ? "week" : interval)),
  );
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
    views && token ? ["categories", token] : null,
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
    views && token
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
    if (!views) return [];
    const source = user
      ? [
          ...(reports.data ?? []),
          ...(last === current ? (live.data ?? []) : []),
        ]
      : demo;
    return [...plan.entries, ...source]
      .filter((row) => row.date >= rangeStart && row.date <= rangeEnd)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [
    views,
    user,
    reports.data,
    live.data,
    last,
    current,
    demo,
    plan.entries,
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
  // Keep the current week and month available even while browsing older charts.
  const goalRows = useMemo(
    () => (views ? [...plan.entries, ...rows] : []),
    [views, plan.entries, rows],
  );
  const expenses = useMemo(
    () => visibleExpenses(rows, plan, today),
    [rows, plan, today],
  );
  const active = useMemo(
    () => expenses.filter((t) => t.date >= start),
    [expenses, start],
  );
  const spent = total(active);
  const goal = goalFor(cycle, goals);
  const bonuses = plan.bonuses.filter(
    (b) => b.date >= start && b.date <= today,
  );
  const bonus = total(bonuses);
  const removeBonus = (id: string) =>
    save({ ...plan, bonuses: plan.bonuses.filter((b) => b.id !== id) }, false);
  const needsGoal = !goal && !views;
  const modal = needsGoal ? "settings" : view;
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
    setView("expense");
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
      needsGoal ? "Set your spending goal" : "Pace settings",
      "Choose how often to start fresh. Your allowance grows continuously between resets.",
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
      "Paisa reads transactions directly from Lunch Money. Your key stays in this browser tab for the session.",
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
                  onClick={() => setView("connect")}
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
              onClick={() => setView("settings")}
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
                    {...{ today, money, currency, unit, last }}
                    setLast={setLast}
                    store={store + ":views"}
                    catalog={catalog.data ?? noCategories}
                    rows={reportRows}
                    goalRows={goalRows}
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
                <button
                  className="flex items-center gap-1"
                  onClick={() => setView("settings")}
                >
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
                onClick={() => setView("bonus")}
              >
                <Gift size={17} />
                {bonus ? "+" + money(bonus) : "Add bonus"}
              </button>
              <button
                aria-label="Piggy bank"
                className="bank"
                onClick={() => {
                  setShowHistory(true);
                  setView("bank");
                }}
              >
                <PiggyBank size={18} />{" "}
                <span className="hidden sm:inline">Piggy bank</span>{" "}
                <ChevronRight className="hidden sm:inline" size={14} />
              </button>
            </section>
          </div>
          {live.error && (
            <p role="alert" className="pb-4 text-sm text-destructive">
              Sync failed. Showing the last successful sync.{" "}
              <button onClick={refresh}>Retry</button>
            </p>
          )}
          <div className="overview">
            <section className={"panel summary " + (over ? "over" : "")}>
              <div className="hero">
                <Landscape />
                <div className="readout">
                  <button className="status" onClick={() => setView("about")}>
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
                  <Button className="log" onClick={() => setView("log")}>
                    <Plus /> Log expense
                  </Button>
                </div>
              </div>
              <div className="stats">
                <button onClick={() => setView("settings")}>
                  <span>
                    <Target />
                    Daily goal <Pencil className="edit" />
                  </span>
                  <strong>{money(pace.daily)}</strong>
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
            key={selectedDay ? "date" : cycle}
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
                        <span
                          className={
                            selectedDay.balance < 0
                              ? "text-red-700"
                              : "text-emerald-700"
                          }
                        >
                          {money(Math.abs(selectedDay.balance))}{" "}
                          {selectedDay.balance < 0 ? "over pace" : "available"}{" "}
                          {date === today ? "now" : "at day’s end"}
                        </span>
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
          if (!open && !needsGoal) setView(null);
        }}
      >
        {modal && (
          <DialogContent
            showCloseButton={!needsGoal}
            className="max-h-[92dvh] overflow-y-auto bg-white sm:max-w-md"
          >
            <DialogTitle className="break-words pr-5">
              {messages[modal][0]}
            </DialogTitle>
            <DialogDescription>{messages[modal][1]}</DialogDescription>
            {modal === "connect" && <Connection onConnect={connect} />}
            {modal === "settings" && (
              <PlanSettings
                {...{ plan, now, goal, currency, unit, rows, save }}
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
                add={(items) =>
                  save({ ...plan, bonuses: [...items, ...plan.bonuses] }, false)
                }
                remove={removeBonus}
              />
            )}
            {modal === "log" && (
              <Keypad
                {...{ now, goal, spent, money, unit, interval, bonus }}
                onSave={(entry) =>
                  save({ ...plan, entries: [entry, ...plan.entries] })
                }
              />
            )}
            {modal === "expense" && selected && (
              <>
                <div className="text-2xl font-semibold">
                  {money(selected.amount)}
                </div>
                <p className="text-sm">
                  {dateLabel(new Date(selected.date + "T12:00"))} ·{" "}
                  {selected.category}
                  {selected.pending && " · Pending"}
                </p>
                {selected.local && (
                  <Button
                    variant="destructive"
                    onClick={() =>
                      save({
                        ...plan,
                        entries: plan.entries.filter(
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
                  takes to catch up without more purchases. Each calendar day
                  shows where you stood at day’s end. Today updates live.
                </p>
                <p>
                  Your daily goal is this {interval}’s goal divided by{" "}
                  {pace.days} days. Your daily average includes today.
                </p>
                <Button onClick={() => setView("settings")}>Edit goal</Button>
              </div>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
