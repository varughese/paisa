import { useMemo, useState } from "react";
import { SlidersHorizontal, Undo2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import type { ComparisonEntry } from "@/lib/lunch-money-client";
import {
  canAdjust,
  dayIndex,
  dayLabel,
  priceEntries,
  cumulative,
  breakdown,
  presets,
  type Inspection,
} from "@/lib/comparison";
import { Lines } from "./lines";
import { Composition } from "./composition";
import { Transactions } from "./transactions";

const monthEnds = Array.from({ length: 12 }, (_, i) =>
  dayIndex(new Date(Date.UTC(2024, i + 1, 0)).toISOString().slice(0, 10)),
);
const colors = ["#d55782", "#676bce", "#008869"];
type Props = {
  rows: ComparisonEntry[];
  years: number[];
  currency: string;
  end: string;
};

export function Report({ rows, years, currency, end }: Props) {
  const categories = useMemo(
    () => Array.from(new Set(rows.map((t) => t.category))).sort(),
    [rows],
  );
  const [history, setHistory] = useState<string[][]>([]);
  const selected = history.at(-1) ?? categories;
  const [active, setActive] = useState(years);
  const [inspection, inspect] = useState<Inspection | null>(null);
  const available = canAdjust(years, currency);
  const [adjust, setAdjust] = useState(available);
  const [pinned, setPinned] = useState<number | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [picker, setPicker] = useState(false);

  const maxDay = dayIndex(end);
  const day = pinned ?? hover ?? maxDay;
  const fmt = useMemo(
    () =>
      new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }),
    [currency],
  );
  const money = (value: number) =>
    fmt.format(Math.abs(value) < 0.5 ? 0 : value);
  const priced = useMemo(() => priceEntries(rows, adjust), [rows, adjust]);
  const filtered = useMemo(
    () => priced.filter((t) => selected.includes(t.category)),
    [priced, selected],
  );
  const lines = useMemo(() => cumulative(filtered, years), [filtered, years]);
  const parts = useMemo(
    () => breakdown(filtered, years, day),
    [filtered, years, day],
  );
  const choices = presets(categories);
  const match = choices.find(
    (p) =>
      p.names.length === selected.length &&
      p.names.every((n) => selected.includes(n)),
  );
  const scope =
    match?.label ??
    (selected.length < 3
      ? selected.join(", ")
      : selected.length + " categories");
  function pin(d: number | null) {
    setHover(null);
    setPinned(d);
  }
  function undo() {
    setHistory(history.slice(0, -1));
  }
  function choose(names: string[]) {
    setHistory([names]);
  }
  function isolate(names: string[]) {
    setHistory(history.length ? [...history, names] : [selected, names]);
    document.getElementById("cumulative")?.scrollIntoView({ block: "start" });
  }
  function toggle(y: number) {
    if (active.length === 1 && active.includes(y)) return;
    setActive(
      years.filter((a) => (a === y ? !active.includes(y) : active.includes(a))),
    );
  }
  if (!categories.length)
    return (
      <p className="panel p-8">
        No spending in this period. Try another three-year period.
      </p>
    );
  return (
    <>
      <section id="cumulative" className="panel compare-panel">
        <div className="ct-heading">
          <h2>Cumulative spending</h2>
          <div className="flex gap-2">
            {history.length > 1 && (
              <button className="ct-pill" onClick={undo}>
                <Undo2 size={14} /> Undo
              </button>
            )}
            <Popover open={picker} onOpenChange={setPicker}>
              <PopoverTrigger asChild>
                <button className="ct-pill">
                  <SlidersHorizontal size={14} /> Categories
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-80 max-w-[94vw] p-3">
                <div className="mb-2 flex items-center gap-3 border-b pb-2 text-sm">
                  <strong className="mr-auto">
                    {selected.length} selected
                  </strong>
                  <button onClick={() => choose(categories)}>All</button>
                  <button onClick={() => choose([])}>Clear</button>
                  <button
                    className="font-medium"
                    onClick={() => setPicker(false)}
                  >
                    Done
                  </button>
                </div>
                <div className="max-h-72 overflow-auto">
                  {categories.map((n) => (
                    <div
                      key={n}
                      className="flex items-center gap-2 py-1.5 text-sm"
                    >
                      <label className="flex flex-1 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={selected.includes(n)}
                          onChange={(e) =>
                            choose(
                              e.target.checked
                                ? [...selected, n]
                                : selected.filter((c) => c !== n),
                            )
                          }
                        />
                        {n}
                      </label>
                      <button
                        className="text-xs underline"
                        aria-label={"Only " + n}
                        onClick={() => {
                          choose([n]);
                          setPicker(false);
                        }}
                      >
                        Only
                      </button>
                    </div>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
        </div>
        <div className="ct-filters">
          {choices.map((p) => (
            <button
              className="ct-pill"
              key={p.label}
              aria-pressed={match === p}
              onClick={() => choose(p.names)}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="ct-prices">
          <label>
            <Switch
              aria-label="Adjust for inflation"
              disabled={!available}
              checked={adjust}
              onCheckedChange={setAdjust}
            />
            Adjust for inflation
          </label>
          <span>
            {adjust
              ? "November 2026 dollars"
              : available
                ? "Original dollars"
                : "CPI available for USD in 2024–2026"}
          </span>
        </div>
        <div className="ct-heading ct-range">
          <span>{scope || "Choose categories"}</span>
          <select
            aria-label="Cumulative through"
            value={pinned === null ? "" : String(pinned)}
            onChange={(e) =>
              pin(e.target.value === "" ? null : Number(e.target.value))
            }
          >
            <option value="">
              Through {dayLabel(pinned === null ? day : maxDay)}
            </option>
            {pinned !== null &&
              (!monthEnds.includes(pinned) || pinned === maxDay) && (
                <option value={pinned}>Pinned · {dayLabel(pinned)}</option>
              )}
            {monthEnds
              .filter((d) => d < maxDay)
              .map((d) => (
                <option key={d} value={d}>
                  Through {dayLabel(d)}
                </option>
              ))}
          </select>
        </div>
        <div className="ct-years">
          {years.map((y, i) => (
            <div key={y}>
              <button
                className="ct-toggle"
                aria-pressed={active.includes(y)}
                aria-label={"Show " + y}
                onClick={() => toggle(y)}
              >
                <span
                  style={{
                    background: active.includes(y) ? colors[i] : "transparent",
                    borderColor: colors[i],
                  }}
                >
                  {active.includes(y) ? "✓" : ""}
                </span>
                {y}
              </button>
              <button
                className="ct-total"
                disabled={!active.includes(y) || !selected.length}
                aria-label={"View " + y + " transactions"}
                onClick={() =>
                  inspect({
                    name: scope,
                    year: y,
                    categories: selected,
                    through: day,
                  })
                }
              >
                {money(lines[y][day])}
              </button>
            </div>
          ))}
        </div>
        <Lines
          {...{ lines, years, colors, active, money, day, maxDay, pin }}
          hover={pinned === null ? setHover : undefined}
        />
        <div className="ct-help">
          <span>Drag to pin a date. Select a total to see transactions.</span>
          <button onClick={() => pin(null)}>
            {maxDay === 365 ? "Year end" : "Today"}
          </button>
        </div>
      </section>
      {selected.length ? (
        <Composition
          key={active.join()}
          {...{ parts, active, money, day, inspect, isolate }}
          undo={history.length > 1 ? undo : undefined}
        />
      ) : (
        <div className="panel p-6">
          No categories selected.{" "}
          <button className="underline" onClick={() => choose(categories)}>
            Show all spending
          </button>
        </div>
      )}
      <div className="ct-notes">
        Net spending by transaction date, including pending charges. Refunds
        lower totals. Excludes income, investments and categories excluded from
        Lunch Money totals. Amounts are rounded for display.
        {adjust && (
          <>
            {" "}
            Monthly{" "}
            <a
              href="https://data.bls.gov/timeseries/CUUR0000SA0"
              target="_blank"
              rel="noreferrer"
            >
              U.S. CPI-U
            </a>{" "}
            for all items. October 2025 uses the geometric mean of September and
            November. December 2026 uses November’s index.
          </>
        )}
      </div>
      {inspection && (
        <Transactions
          rows={priced}
          scope={inspection}
          years={active}
          currency={currency}
          adjust={adjust}
          close={() => inspect(null)}
        />
      )}
    </>
  );
}
