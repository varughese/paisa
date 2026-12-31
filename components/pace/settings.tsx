import { useState } from "react";
import { ExternalLink, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchUser } from "@/lib/lunch-money-client";
import { cycleKey, goalFor, type Expense, type Plan } from "@/lib/pace";

export function Connection({
  onConnect,
}: {
  onConnect: (key: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="grid gap-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const key = String(new FormData(e.currentTarget).get("key")).trim();
        if (!key) return;
        setBusy(true);
        setError("");
        try {
          await fetchUser(key);
          onConnect(key);
        } catch {
          setError(
            "Couldn’t connect. Check your key and network, then try again.",
          );
          setBusy(false);
        }
      }}
    >
      <label className="grid gap-2 text-sm font-medium">
        Read-only API key
        <Input
          required
          name="key"
          type="password"
          autoComplete="off"
          placeholder="Paste your Lunch Money key"
        />
      </label>
      <a
        className="flex items-center gap-1 text-sm underline underline-offset-4"
        href="https://my.lunchmoney.app/developers"
        target="_blank"
        rel="noreferrer"
      >
        Get a key from Lunch Money <ExternalLink size={13} />
      </a>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button disabled={busy}>
        {busy ? "Connecting…" : "Connect Lunch Money"}
      </Button>
    </form>
  );
}

export function PlanSettings({
  plan,
  goal,
  currency,
  now,
  unit,
  rows,
  live,
  save,
  disconnect,
}: {
  plan: Plan;
  goal: number;
  currency: string;
  now: Date;
  unit: number;
  rows: Expense[];
  live: boolean;
  save: (next: Plan) => void;
  disconnect: () => void;
}) {
  const [interval, setResetInterval] = useState(plan.interval);
  const weekly = interval === "week";
  const cycle = cycleKey(now, interval);
  const field = weekly ? "weeklyGoals" : "goals";
  const savedGoal = goalFor(cycle, plan[field]);
  const suggested =
    savedGoal ||
    (goal ? Math.max(1, Math.round(goal * (weekly ? 12 / 52 : 52 / 12))) : 0);
  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const value = Math.round(Number(data.get("goal")) * unit);
        const excluded = data.getAll("excluded").map(String);
        save({
          ...plan,
          interval,
          [field]: { ...plan[field], [cycle]: value },
          mileRate: Math.round(Number(data.get("rate")) * unit),
          pending: data.has("pending"),
          recurring: data.has("recurring"),
          excluded,
        });
      }}
    >
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-medium">Reset interval</legend>
        <div className="flex rounded-lg bg-muted p-1">
          {(["week", "month"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={interval === option}
              onClick={() => setResetInterval(option)}
              className="flex-1 rounded-md py-2 text-sm font-medium aria-pressed:bg-white aria-pressed:shadow-sm"
            >
              {option === "week" ? "Weekly" : "Monthly"}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {weekly
            ? "Resets every Monday at midnight."
            : "Resets on the first of each month."}{" "}
          Unused money and overspending stay in the piggy bank.
        </p>
      </fieldset>
      <label className="grid gap-2 text-sm font-medium">
        {weekly ? "Weekly" : "Monthly"} spending goal ({currency})
        <Input
          key={cycle}
          name="goal"
          type="number"
          required
          inputMode="decimal"
          min={1 / unit}
          max="999999999"
          step={1 / unit}
          defaultValue={suggested ? suggested / unit : ""}
          placeholder="Enter your goal"
        />
      </label>
      <label className="grid gap-2 text-sm font-medium">
        Running bonus per mile ({currency})
        <Input
          name="rate"
          type="number"
          required
          min={1 / unit}
          max={99999}
          step={1 / unit}
          inputMode="decimal"
          defaultValue={(plan.mileRate ?? 10 * unit) / unit}
        />
        <span className="text-xs font-normal text-muted-foreground">
          Applies to new runs, including Strava imports.
        </span>
      </label>
      {live && (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Includes uncategorized spending and offsets categorized refunds.
            Income, uncategorized credits and transactions excluded from budgets
            or totals are skipped.
          </p>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              name="pending"
              defaultChecked={plan.pending}
            />
            Include pending expenses
          </label>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              name="recurring"
              defaultChecked={plan.recurring}
            />
            Include recurring expenses
          </label>
          <details className="text-sm">
            <summary className="cursor-pointer font-medium">
              Exclude categories
            </summary>
            <div className="mt-2 grid max-h-40 gap-2 overflow-y-auto">
              {[...new Set([...plan.excluded, ...rows.map((r) => r.category)])]
                .sort()
                .map((c) => (
                  <label className="flex gap-2" key={c}>
                    <input
                      type="checkbox"
                      name="excluded"
                      value={c}
                      defaultChecked={plan.excluded.includes(c)}
                    />
                    {c}
                  </label>
                ))}
            </div>
          </details>
        </>
      )}
      <Button type="submit">
        {!goal ? "Start tracking" : "Save settings"}
      </Button>
      {live && (
        <Button variant="ghost" type="button" onClick={() => disconnect()}>
          <LogOut />
          Disconnect Lunch Money
        </Button>
      )}
    </form>
  );
}
