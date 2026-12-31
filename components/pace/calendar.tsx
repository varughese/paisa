import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  type calendarDays,
  dateKey,
  monthKey,
  monthStart,
  shiftMonth,
  spendingLevel,
} from "@/lib/pace";
import { Button } from "@/components/ui/button";
import type { Money } from "./expenses";

export const monthLabel = (month: string) =>
  monthStart(month).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

export function Calendar({
  now,
  month,
  setMonth,
  first,
  hasGoal,
  days,
  selected,
  onDay,
  money,
  loading,
}: {
  now: Date;
  month: string;
  setMonth: (key: string) => void;
  first: string;
  hasGoal: boolean;
  days: ReturnType<typeof calendarDays>;
  selected: string;
  onDay: (date: string) => void;
  money: Money;
  loading: boolean;
}) {
  const [mode, setMode] = useState<"Spend" | "Pace">("Spend");
  const showPace = hasGoal && mode === "Pace";
  const peak = Math.max(0, ...days.map((d) => (d.future ? 0 : d.amount)));
  const current = monthKey(now);
  const picked = days.find((d) => d.date === selected);
  return (
    <section className="panel calendar">
      <div className="flex items-center justify-between">
        <h2>{monthLabel(month)}</h2>
        <div className="flex items-center gap-1">
          {month !== current && (
            <button
              className="mr-2 text-xs font-medium text-emerald-800 hover:underline"
              onClick={() => setMonth(current)}
            >
              Today
            </button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous month"
            disabled={month <= first}
            onClick={() => setMonth(shiftMonth(month, -1))}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next month"
            disabled={month >= current}
            onClick={() => setMonth(shiftMonth(month, 1))}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>
      <div className="days">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
          <span key={d}>{d}</span>
        ))}
        {days.map(({ day, date, amount, balance, future, added }) => {
          const today = date === dateKey(now);
          const state =
            future || loading
              ? ""
              : !showPace
                ? "spend-" + spendingLevel(amount, peak)
                : balance < 0
                  ? "behind"
                  : "ahead";
          const label =
            future || loading
              ? date
              : date +
                " · " +
                money(amount) +
                " spent" +
                (added ? " · " + money(added) + " bonus" : "") +
                (hasGoal ? (balance < 0 ? " · Over pace" : " · On track") : "");
          return (
            <button
              key={date}
              title={label}
              aria-label={label}
              aria-pressed={date === selected}
              aria-current={today ? "date" : undefined}
              disabled={future || loading}
              style={
                day === 1
                  ? {
                      gridColumnStart:
                        ((monthStart(month).getDay() + 6) % 7) + 1,
                    }
                  : undefined
              }
              onClick={() => onDay(date)}
              className={state}
            >
              {day}
            </button>
          );
        })}
      </div>
      <div className="legend">
        {hasGoal ? (
          <div
            className="calendar-mode"
            role="group"
            aria-label="Calendar colors"
          >
            {(["Spend", "Pace"] as const).map((name) => (
              <button
                key={name}
                aria-pressed={mode === name}
                onClick={() => setMode(name)}
              >
                {name}
              </button>
            ))}
          </div>
        ) : (
          <strong className="font-medium">Daily spend</strong>
        )}
        {picked ? (
          <span className="font-medium tabular-nums text-foreground">
            {new Date(picked.date + "T12:00").toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })}
            {" · "}
            {money(picked.amount)} spent
          </span>
        ) : showPace ? (
          <div className="flex gap-3">
            <span>
              <i className="ahead" />
              On track
            </span>
            <span>
              <i className="behind" />
              Over pace
            </span>
          </div>
        ) : (
          <span
            className="heat-scale"
            title="Daily net spending relative to the highest day in this month and view"
          >
            Less
            {[0, 1, 2, 3, 4, 5].map((level) => (
              <i key={level} className={"spend-" + level} aria-hidden="true" />
            ))}
            More
          </span>
        )}
      </div>
    </section>
  );
}
