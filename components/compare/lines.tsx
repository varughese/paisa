import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { dates, dayLabel } from "@/lib/comparison";

type Props = {
  lines: Record<number, number[]>;
  years: number[];
  colors: string[];
  active: number[];
  money: (v: number) => string;
  day: number;
  maxDay: number;
  pin: (d: number | null) => void;
  hover?: (d: number | null) => void;
};
export function Lines({
  lines,
  years,
  colors,
  active,
  money,
  day,
  maxDay,
  pin,
  hover,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const resize = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    resize.observe(ref.current!);
    return () => resize.disconnect();
  }, []);
  const chart = useMemo(() => {
    const small = width < 520,
      height = small ? 225 : 280,
      left = small ? 44 : 60,
      right = width - 10;
    const values = active.flatMap((y) => lines[y]);
    const lo = Math.min(0, ...values),
      hi = Math.max(0, ...values);
    const rough = (hi - lo || 5) / 5,
      unit = 10 ** Math.floor(Math.log10(rough));
    const step =
      [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
        .map((x) => x * unit)
        .find((v) => v >= rough) ?? unit * 10;
    const low = Math.floor(lo / step) * step,
      high = Math.ceil(hi / step) * step || (lo < 0 ? 0 : 5 * step);
    const X = (i: number) => left + ((i + 1) / 366) * (right - left);
    const Y = (v: number) =>
      height - 28 - ((v - low) / (high - low)) * (height - 43);
    const ticks = Array.from(
      { length: Math.round((high - low) / step) + 1 },
      (_, i) => low + i * step,
    );
    const series = active.map((year) => {
      let last = 0,
        path = "M" + left + " " + Y(0);
      const until = year === years.at(-1) ? maxDay : 365;
      lines[year].forEach((v, i) => {
        if (v !== last && i <= until) {
          path += "H" + X(i).toFixed(2) + "V" + Y(v).toFixed(2);
          last = v;
        }
      });
      return {
        year,
        path: path + "H" + X(until),
        color: colors[years.indexOf(year)],
      };
    });
    return { X, Y, ticks, height, left, right, series, small };
  }, [width, active, lines, years, maxDay, colors]);
  const { X, Y, ticks, height, left, right, series, small } = chart;
  const clamp = (n: number) => Math.max(0, Math.min(maxDay, n));
  const pick = (e: PointerEvent<HTMLDivElement>) =>
    clamp(
      Math.round(
        ((e.clientX - e.currentTarget.getBoundingClientRect().left - left) /
          (right - left)) *
          366,
      ) - 1,
    );
  return (
    <div
      className="ct-chart"
      ref={ref}
      role="slider"
      aria-label="Compare spending through date"
      tabIndex={0}
      aria-valuemin={1}
      aria-valuemax={maxDay + 1}
      aria-valuenow={day + 1}
      aria-valuetext={
        dayLabel(day) +
        " " +
        active.map((y) => y + " " + money(lines[y][day])).join(", ")
      }
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pin(pick(e));
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) pin(pick(e));
        else if (e.pointerType === "mouse") hover?.(pick(e));
      }}
      onPointerLeave={() => hover?.(null)}
      onKeyDown={(e) => {
        const move: Record<string, number> = {
          ArrowLeft: day - 1,
          ArrowRight: day + 1,
          ArrowUp: day + 7,
          ArrowDown: day - 7,
          Home: 0,
          End: maxDay,
        };
        if (e.key === "Escape") pin(null);
        else if (e.key in move) {
          e.preventDefault();
          pin(clamp(move[e.key]));
        }
      }}
    >
      <svg width="100%" height={height} aria-hidden="true">
        {ticks.map((v) => (
          <g key={v}>
            <line x1={left} x2={right} y1={Y(v)} y2={Y(v)} stroke="#e3e7ef" />
            <text x={left - 7} y={Y(v) + 4} textAnchor="end">
              {Math.abs(v) >= 1000
                ? Number((v / 1000).toFixed(2)) + "k"
                : Number(v.toFixed(2))}
            </text>
          </g>
        ))}
        {dates.map((d, i) =>
          d.getUTCDate() === 1 && (!small || !(d.getUTCMonth() % 2)) ? (
            <text key={i} textAnchor="middle" x={X(i + 14)} y={height - 6}>
              {dayLabel(i).split(" ")[0]}
            </text>
          ) : null,
        )}
        {series.map((s) => (
          <path
            key={s.year}
            d={s.path}
            fill="none"
            stroke={s.color}
            strokeWidth={2.4}
            strokeLinejoin="round"
          />
        ))}
        <line
          x1={X(day)}
          x2={X(day)}
          y1={10}
          y2={height - 28}
          stroke="#929aa7"
          strokeDasharray="3 4"
        />
        {series.map((s) => (
          <circle
            key={s.year}
            cx={X(day)}
            cy={Y(lines[s.year][day])}
            r={4.6}
            fill={s.color}
            stroke="white"
            strokeWidth={1.4}
          />
        ))}
      </svg>
    </div>
  );
}
