import { useState } from "react";
import { Footprints, Gift, Mountain, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { mileageReward, type Bonus } from "@/lib/pace";
import { fetchRuns, type Run } from "@/lib/strava";
import type { Money } from "./expenses";

const choices = [
  ["Cash", Gift],
  ["Run", Footprints],
  ["Strava", Mountain],
] as const;

export function BonusList({
  entries,
  money,
  remove,
}: {
  entries: Bonus[];
  money: Money;
  remove: (id: string) => void;
}) {
  return (
    entries.length > 0 && (
      <div className="grid gap-3 border-t pt-4">
        {entries.map((item) => (
          <div key={item.id} className="flex items-center gap-2 text-sm">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{item.label}</p>
              <p className="text-xs text-muted-foreground">
                {item.date}
                {item.miles && item.rate
                  ? ` · ${Number(item.miles.toFixed(3))} mi × ${money(item.rate)}`
                  : ""}
              </p>
            </div>
            <span className="font-medium text-emerald-700">
              +{money(item.amount)}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={"Remove bonus " + item.label}
              onClick={() => remove(item.id)}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
      </div>
    )
  );
}

export function Bonuses({
  today,
  start,
  money,
  unit,
  rate,
  entries,
  add,
  remove,
}: {
  today: string;
  start: string;
  money: Money;
  unit: number;
  rate: number;
  entries: Bonus[];
  add: (items: Bonus[]) => void;
  remove: (id: string) => void;
}) {
  const [kind, setKind] = useState<(typeof choices)[number][0]>("Cash");
  const [value, setValue] = useState("");
  const [runs, setRuns] = useState<Run[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const running = kind === "Run";
  const amount = running
    ? mileageReward(Number(value), rate)
    : Math.round(Number(value) * unit);
  const unclaimed = runs.filter(
    (run) => !entries.some((entry) => entry.id === run.id),
  );
  return (
    <>
      <div className="flex rounded-lg bg-muted p-1">
        {choices.map(([label, Icon]) => (
          <button
            type="button"
            key={label}
            aria-pressed={kind === label}
            onClick={() => {
              setKind(label);
              setValue("");
            }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium aria-pressed:bg-white aria-pressed:shadow-sm"
          >
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>
      {kind === "Strava" ? (
        <>
          <form
            className="grid gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const token = String(new FormData(form).get("token")).trim();
              if (!token) return;
              form.reset();
              setBusy(true);
              setError("");
              setRuns([]);
              try {
                const found = await fetchRuns(token, start, today);
                setRuns(found);
                if (!found.length) setError("No runs found for this period.");
              } catch (err) {
                setError(
                  err instanceof Error ? err.message : "Couldn’t load runs.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="grid gap-2 text-sm font-medium">
              Strava access token
              <Input
                required
                type="password"
                name="token"
                autoComplete="off"
                placeholder="Token with activity:read access"
              />
            </label>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Paisa reads runs from {start} through today. The token goes
              directly to Strava and isn’t saved.
            </p>
            <Button disabled={busy}>
              {busy ? "Loading runs…" : "Find runs"}
            </Button>
            {error && (
              <p role="status" className="text-sm">
                {error}
              </p>
            )}
          </form>
          {runs.length > 0 && !unclaimed.length && (
            <p className="text-sm">All runs already credited.</p>
          )}
          {unclaimed.map((run) => {
            const reward = mileageReward(run.miles, rate);
            return (
              <div
                key={run.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span>
                  {run.date} · {run.miles.toFixed(2)} mi
                </span>
                <Button
                  disabled={!reward}
                  onClick={() =>
                    add([{ ...run, label: "Strava run", rate, amount: reward }])
                  }
                >
                  Add {money(reward)}
                </Button>
              </div>
            );
          })}
        </>
      ) : (
        <form
          key={kind}
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!(amount > 0)) return;
            const fields = new FormData(e.currentTarget);
            add([
              {
                id: crypto.randomUUID(),
                date: String(fields.get("date")),
                amount,
                label: running
                  ? "Run"
                  : String(fields.get("label")).trim() || "Cash bonus",
                ...(running ? { miles: Number(value), rate } : {}),
              },
            ]);
            setValue("");
            e.currentTarget.reset();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="grid min-w-0 gap-2 text-sm font-medium">
              {running ? "Miles run" : "Amount"}
              <Input
                type="number"
                required
                autoFocus
                inputMode="decimal"
                min={running ? 0.01 : 1 / unit}
                max={running ? 1000 : 9999999}
                step={running ? 0.01 : 1 / unit}
                placeholder="0.00"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </label>
            <label className="grid min-w-0 gap-2 text-sm font-medium">
              Date
              <Input
                required
                type="date"
                className="min-w-0"
                name="date"
                defaultValue={today}
                min={start}
                max={today}
              />
            </label>
          </div>
          {!running && (
            <Input
              name="label"
              aria-label="Bonus note"
              maxLength={80}
              placeholder="What’s the bonus for? (optional)"
            />
          )}
          {running && (
            <p className="text-sm text-muted-foreground">
              {money(rate)} per mile · Change in pace settings
            </p>
          )}
          <Button disabled={!(amount > 0)}>
            Add {amount > 0 ? money(amount) + " " : ""}bonus
          </Button>
        </form>
      )}
      <BonusList {...{ entries, money, remove }} />
    </>
  );
}
