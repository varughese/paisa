import { useState } from "react";
import { ChevronDown, ChevronRight, ChartLine } from "lucide-react";
import { dayLabel, type Part, type Inspection } from "@/lib/comparison";

type Props = {
  parts: Part[];
  active: number[];
  money: (n: number) => string;
  day: number;
  inspect: (s: Inspection) => void;
  isolate: (names: string[]) => void;
  undo?: () => void;
};

export function Composition({
  parts,
  active,
  money,
  day,
  inspect,
  isolate,
  undo,
}: Props) {
  const pairs = active
    .flatMap((y) => active.filter((x) => x < y).map((x) => [y, x]))
    .reverse();
  const [pair, setPair] = useState(0);
  const [year, base] = pairs[pair] ?? [active[0], 0];
  const [highlight, setHighlight] = useState("");
  const [detail, setDetail] = useState(false);
  const [sort, setSort] = useState("change");
  const [expanded, expand] = useState<string[]>([]);
  const solo = !base;
  const leaves = parts.flatMap((p) => (p.children.length ? p.children : [p]));
  const grouped = parts.length !== leaves.length;
  const entries = detail ? leaves : parts;
  const diff = (p: Part) => p.totals[year] - (p.totals[base] ?? 0);
  const change = (v: number) => (v >= 0.5 ? "+" : "") + money(v);
  const order = (p: Part) =>
    solo || sort === "size"
      ? -p.totals[year]
      : sort === "up"
        ? -diff(p)
        : sort === "down"
          ? diff(p)
          : -Math.abs(diff(p));
  const sorted = (data: Part[]) =>
    [...data].sort(
      (a, b) => order(a) - order(b) || a.name.localeCompare(b.name),
    );
  const sum = (y: number) => parts.reduce((s, p) => s + p.totals[y], 0);
  const net = sum(year) - (base ? sum(base) : 0);
  const scale = Math.max(
    1,
    ...[...entries, ...leaves].map((p) => Math.abs(diff(p))),
  );
  const up = entries.reduce((s, p) => s + Math.max(diff(p), 0), 0);
  const neg = Math.min(
    0,
    ...active.map((y) =>
      parts.reduce((s, p) => s + Math.min(p.totals[y], 0), 0),
    ),
  );
  const pos = Math.max(
    0,
    ...active.map((y) =>
      parts.reduce((s, p) => s + Math.max(p.totals[y], 0), 0),
    ),
  );
  const span = pos - neg || 1;
  const segments = parts.filter((p) => active.some((y) => p.totals[y] !== 0));
  const focused = segments.find((p) => p.name === highlight);
  const open = (p: Part, y: number) =>
    inspect({ name: p.name, categories: p.categories, year: y, through: day });
  function reveal(p: Part) {
    setHighlight(p.name);
    setDetail(false);
    expand([p.name]);
    requestAnimationFrame(() =>
      document
        .getElementById("group-" + parts.indexOf(p))
        ?.scrollIntoView({ block: "nearest" }),
    );
  }
  function renderRow(p: Part, child = false) {
    const isOpen = expanded.includes(p.name);
    const v = diff(p);
    return (
      <tr
        key={(child ? "leaf:" : "group:") + p.name}
        id={child ? undefined : "group-" + parts.indexOf(p)}
        className={child ? "ct-child" : focused === p ? "ct-highlight" : ""}
      >
        <th scope="row">
          <div>
            <button
              className="ct-label"
              onClick={() =>
                p.children.length
                  ? expand(
                      isOpen
                        ? expanded.filter((n) => n !== p.name)
                        : [...expanded, p.name],
                    )
                  : open(p, year)
              }
              aria-expanded={p.children.length ? isOpen : undefined}
            >
              <i style={{ background: p.color }} />
              {p.name}
              {p.children.length > 0 &&
                (isOpen ? (
                  <ChevronDown size={13} />
                ) : (
                  <ChevronRight size={13} />
                ))}
            </button>
            {p.categories.length < leaves.length && (
              <button
                className="ct-isolate"
                title={"Chart only " + p.name}
                aria-label={"Chart only " + p.name}
                onClick={() => isolate(p.categories)}
              >
                <ChartLine size={15} />
              </button>
            )}
          </div>
        </th>
        {active.map((y) => (
          <td key={y}>
            <button
              className="ct-amount"
              aria-label={"View " + p.name + " transactions for " + y}
              onClick={() => open(p, y)}
            >
              {money(p.totals[y])}
            </button>
          </td>
        ))}
        <td>
          {solo ? (
            net > 0 ? (
              ((v / net) * 100).toFixed(1) + "%"
            ) : (
              "—"
            )
          ) : (
            <div
              className={
                "ct-change " + (v >= 0.5 ? "ct-up" : v <= -0.5 ? "ct-down" : "")
              }
            >
              <span>
                <i
                  style={{
                    width: (Math.abs(v) / scale) * 50 + "%",
                    [v < 0 ? "right" : "left"]: "50%",
                  }}
                />
              </span>
              {change(v)}
            </div>
          )}
        </td>
      </tr>
    );
  }
  return (
    <>
      <section
        className="panel compare-panel"
        onMouseLeave={() => setHighlight("")}
      >
        <div className="ct-heading">
          <h2>What made up each year</h2>
          <span>Jan 1 – {dayLabel(day)}</span>
        </div>
        {active.map((y) => {
          let left = -neg,
            right = -neg;
          return (
            <div className="ct-band" key={y}>
              <strong>{y}</strong>
              <div className="ct-rail">
                {segments.map((p) => {
                  const value = p.totals[y];
                  if (!value) return null;
                  const start = value < 0 ? (left += value) : right;
                  if (value > 0) right += value;
                  const label = p.name + " · " + y + " · " + money(value);
                  return (
                    <button
                      key={p.name}
                      className="ct-block"
                      style={{
                        background: p.color,
                        width: (Math.abs(value) / span) * 100 + "%",
                        left: (start / span) * 100 + "%",
                        opacity: focused && focused !== p ? 0.32 : 1,
                      }}
                      title={label}
                      aria-label={label}
                      onFocus={() => setHighlight(p.name)}
                      onMouseEnter={() => setHighlight(p.name)}
                      onClick={() => open(p, y)}
                    >
                      <span>{money(value)}</span>
                    </button>
                  );
                })}
                {neg < 0 && <i style={{ left: (-neg / span) * 100 + "%" }} />}
              </div>
              <strong>{money(sum(y))}</strong>
            </div>
          );
        })}
        <div className="ct-legend">
          {segments.map((p) => (
            <button
              key={p.name}
              style={{ opacity: focused && focused !== p ? 0.45 : 1 }}
              onMouseEnter={() => setHighlight(p.name)}
              onFocus={() => setHighlight(p.name)}
              onClick={() => reveal(p)}
            >
              <i style={{ background: p.color }} />
              {p.name}
            </button>
          ))}
        </div>
        <p className="ct-caption">
          {focused
            ? [
                focused.name,
                ...active.map((y) => y + " " + money(focused.totals[y])),
              ].join("   ·   ")
            : "Select a segment for transactions or a legend label for its breakdown."}
        </p>
      </section>
      <section className="panel compare-panel">
        <div className="ct-heading">
          <h2>{solo ? "Spending by category" : "What changed"}</h2>
          {!solo && (
            <div className="ct-pair">
              <select
                aria-label="Years to compare"
                value={pair}
                onChange={(e) => setPair(Number(e.target.value))}
              >
                {pairs.map(([a, b], i) => (
                  <option key={i} value={i}>
                    {a} vs {b}
                  </option>
                ))}
              </select>
              <strong>{change(net)}</strong>
              {sum(base) > 0 && (
                <span>
                  ({net > 0 ? "+" : ""}
                  {((net / sum(base)) * 100).toFixed(1)}%)
                </span>
              )}
            </div>
          )}
        </div>
        {!solo && (
          <div className="ct-summary">
            <span>
              Increases <b className="ct-up">{change(up)}</b>
            </span>
            <span>
              Decreases <b className="ct-down">{change(net - up)}</b>
            </span>
            <span>Through {dayLabel(day)}</span>
          </div>
        )}
        <div className="ct-heading my-3">
          <div className="ct-filters">
            {grouped && (
              <>
                <button
                  className="ct-pill"
                  aria-pressed={!detail}
                  onClick={() => setDetail(false)}
                >
                  Groups
                </button>
                <button
                  className="ct-pill"
                  aria-pressed={detail}
                  onClick={() => setDetail(true)}
                >
                  Categories
                </button>
              </>
            )}
            {undo && (
              <button className="ct-pill" onClick={undo}>
                Undo filter
              </button>
            )}
          </div>
          {!solo && (
            <select
              value={sort}
              aria-label="Sort breakdown"
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="change">Biggest changes</option>
              <option value="up">Increases first</option>
              <option value="down">Decreases first</option>
              <option value="size">Highest spending</option>
            </select>
          )}
        </div>
        <div className="ct-scroll">
          <table>
            <thead>
              <tr>
                <th>{detail || !grouped ? "Category" : "Group"}</th>
                {active.map((y) => (
                  <th key={y}>{y}</th>
                ))}
                <th>{solo ? "Share" : "Change"}</th>
              </tr>
            </thead>
            <tbody>
              {sorted(entries).flatMap((p) => [
                renderRow(p),
                ...(!detail && expanded.includes(p.name)
                  ? sorted(p.children).map((child) => renderRow(child, true))
                  : []),
              ])}
            </tbody>
          </table>
        </div>
        <p className="ct-caption">
          Select an amount to review transactions. Use the line icon to isolate
          a category.
        </p>
      </section>
    </>
  );
}
