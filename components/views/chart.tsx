import { useState } from "react";
import type { Money } from "@/components/pace/expenses";

export type Bar = {
  id: string;
  label: string;
  title: string;
  value: number;
  future: boolean;
};

export function SpendingChart({
  bars,
  active,
  select,
  money,
  unit,
  mode,
  goal,
  currency,
}: {
  bars: Bar[];
  active: string;
  select: (id: string) => void;
  money: Money;
  unit: number;
  currency: string;
  mode: "day" | "month" | "week";
  goal?: number;
}) {
  const [hover, setHover] = useState("");
  const values = bars.map((b) => b.value);
  const high = Math.max(goal ?? 0, ...values);
  const low = Math.min(0, ...values);
  const scale = Math.pow(10, Math.floor(Math.log10((high - low || unit) / 4)));
  const step = Math.max(
    1,
    Math.ceil((high - low || unit) / (4 * scale)) * scale,
  );
  const top = Math.max(Math.ceil(high / step), low === 0 ? 1 : 0);
  const bottom = Math.floor(low / step);
  const ticks = Array.from({ length: top - bottom + 1 }, (_, i) => top - i);
  const zero = (100 * top) / (top - bottom);
  const compact = new Intl.NumberFormat("en-US", {
    currency,
    style: "currency",
    notation: "compact",
    maximumFractionDigits: 2,
  });
  return (
    <div className="spend-plot" role="group" aria-label={"Spending by " + mode}>
      {ticks.map((tick) => (
        <div
          key={tick}
          aria-hidden
          className={"plot-rule " + (tick === 0 ? "baseline" : "")}
          style={{ top: (100 * (top - tick)) / (top - bottom) + "%" }}
        >
          <span>{compact.format((tick * step) / unit)}</span>
        </div>
      ))}
      {goal && (
        <div
          aria-label={"Goal " + money(goal)}
          className="plot-goal"
          style={{ top: zero - (100 * goal) / (step * (top - bottom)) + "%" }}
        >
          <span>Goal {money(goal)}</span>
        </div>
      )}
      {bars.map(({ id, label, title, value, future }, i) => {
        const height = (100 * Math.abs(value)) / (step * (top - bottom));
        const selected = active === id;
        return (
          <button
            key={id}
            disabled={future}
            className="plot-column"
            aria-label={title + ", " + money(value)}
            aria-pressed={selected}
            onMouseEnter={() => setHover(id)}
            onMouseLeave={() => setHover("")}
            onFocus={() => setHover(id)}
            onBlur={() => setHover("")}
            onClick={() => select(id)}
          >
            <span
              className={"plot-bar " + (value < 0 ? "refund" : "")}
              style={{
                top: (value >= 0 ? zero - height : zero) + "%",
                height: height + "%",
                minHeight: value ? 2 : 0,
              }}
            />
            <span className="plot-label">{label}</span>
            {hover === id && !future && !selected && (
              <span
                className="plot-tooltip"
                aria-hidden
                style={{
                  left: i < bars.length * 0.2 ? "0" : undefined,
                  right: i >= bars.length * 0.8 ? "0" : undefined,
                }}
              >
                {title}
                <strong>{money(value)}</strong>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
