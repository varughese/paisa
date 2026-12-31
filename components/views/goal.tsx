import { useEffect, useState } from "react";
import { Pencil, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  countdown,
  goalProgress,
  type Expense,
  type Interval,
} from "@/lib/pace";
import type { ViewGoal } from "@/lib/spending-views";
import type { Money } from "@/components/pace/expenses";

type Fields = {
  required?: boolean;
  goal?: ViewGoal;
  unit: number;
  currency: string;
};

export function readGoal(
  form: HTMLFormElement,
  unit: number,
): ViewGoal | undefined {
  const data = new FormData(form);
  const amount = Math.round(Number(data.get("viewGoal")) * unit);
  if (amount > 0)
    return {
      interval: data.get("reset") === "week" ? "week" : "month",
      amount,
    };
}

export function GoalFields({ goal, unit, currency, required }: Fields) {
  const [interval, setIntervalChoice] = useState<Interval>(
    goal?.interval ?? "month",
  );
  return (
    <fieldset className="grid gap-2 text-sm">
      <label className="flex items-center justify-between gap-3 font-medium">
        Spending goal ({currency})
        <Input
          className="w-28 shrink-0"
          name="viewGoal"
          type="number"
          required={required}
          placeholder={required ? "0.00" : "Optional"}
          inputMode="decimal"
          min={1 / unit}
          step={1 / unit}
          max={999999999}
          defaultValue={goal ? goal.amount / unit : ""}
        />
      </label>
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">Reset interval</span>
        <div className="view-mode" role="group" aria-label="Reset interval">
          <input type="hidden" name="reset" value={interval} />
          {(["week", "month"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={interval === option}
              onClick={() => setIntervalChoice(option)}
            >
              {option === "week" ? "Weekly" : "Monthly"}
            </button>
          ))}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {interval === "week"
          ? "Resets every Monday"
          : "Resets on the first of each month"}{" "}
        at midnight. No balance carries over.
      </p>
    </fieldset>
  );
}

export function GoalEditor({
  name,
  onClose,
  onSave,
  ...fields
}: Fields & {
  name: string;
  onClose: () => void;
  onSave: (goal?: ViewGoal) => void;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="bg-white sm:max-w-md">
        <DialogTitle>{fields.goal ? "Edit goal" : "Set goal"}</DialogTitle>
        <DialogDescription className="break-words">
          This goal applies only to {name}. It includes spending since the start
          of the current period.
        </DialogDescription>
        <form
          className="grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            const next = readGoal(e.currentTarget, fields.unit);
            if (next) onSave(next);
          }}
        >
          <GoalFields {...fields} required />
          <div className="flex flex-wrap items-center justify-end gap-2">
            {fields.goal && (
              <Button
                className="mr-auto px-1 text-destructive"
                type="button"
                variant="ghost"
                onClick={() => onSave()}
              >
                Remove goal
              </Button>
            )}
            <Button variant="outline" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">Save goal</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function GoalStatus({
  goal,
  rows,
  money,
  edit,
  bonus,
}: {
  goal: ViewGoal;
  rows: Expense[];
  money: Money;
  edit: () => void;
  bonus: number;
}) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const { spent, remaining, reset, pace } = goalProgress(
    now,
    goal,
    rows,
    bonus,
  );
  const budget = goal.amount + bonus;
  const resetDate = reset.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const percent = Math.min(100, Math.max(0, (spent / budget) * 100));
  return (
    <section className="panel goal-status" aria-label="Current view goal">
      <div className="goal-progress">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <button
            className="flex items-center gap-2 font-medium"
            onClick={edit}
            aria-label="Edit goal"
          >
            <Target size={16} />
            {goal.interval === "week" ? "Weekly" : "Monthly"} goal{" "}
            <Pencil size={12} />
          </button>
          <span className="text-xs text-muted-foreground">
            {bonus > 0 && "+" + money(bonus) + " bonus · "}Resets {resetDate}
          </span>
        </div>
        <div
          className="goal-track"
          role="progressbar"
          aria-label="Goal used"
          aria-valuenow={Math.round(percent)}
          aria-valuetext={money(spent) + " spent of " + money(budget)}
        >
          <div
            style={{ width: percent + "%" }}
            className={remaining < 0 ? "bg-red-500" : "bg-emerald-600"}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
          <span>
            {money(spent)} of {money(budget)} spent
          </span>
          <strong
            className={remaining < 0 ? "text-red-700" : "text-emerald-700"}
          >
            {money(Math.abs(remaining))} {remaining < 0 ? "over goal" : "left"}
          </strong>
        </div>
      </div>
      <div className={"goal-pace " + (pace.over ? "behind" : "ahead")}>
        <span>
          {pace.resets
            ? "Resets in"
            : pace.over
              ? "Back on track in"
              : "Available now"}
        </span>
        <strong>
          {pace.over ? countdown(pace.seconds) : money(pace.available)}
        </strong>
      </div>
    </section>
  );
}
