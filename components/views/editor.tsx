import { useState } from "react";
import { GoalFields, readGoal } from "./goal";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import type { CategoryOption, SpendingView } from "@/lib/spending-views";

function toggle(keys: string[], items: string[]) {
  const selected = new Set(keys);
  const all = items.every((item) => selected.has(item));
  for (const item of items) {
    if (all) selected.delete(item);
    else selected.add(item);
  }
  return [...selected];
}

export function ViewEditor({
  loading,
  initial,
  unit,
  currency,
  options,
  accounts,
  names,
  onSave,
  onDelete,
  onClose,
}: {
  loading: boolean;
  initial?: SpendingView;
  unit: number;
  currency: string;
  options: CategoryOption[];
  accounts: Map<string, string>;
  names: string[];
  onSave: (view: SpendingView) => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [categories, setCategories] = useState(initial?.categories ?? []);
  const [sources, setSources] = useState(initial?.accounts ?? []);
  const [query, setQuery] = useState("");
  const [deleting, setDeleting] = useState(false);
  const duplicate = ["All spending", ...names].some(
    (n) => n.toLowerCase() === name.trim().toLowerCase(),
  );
  const groups = new Map<string, CategoryOption[]>();
  const choices = [
    ...options,
    ...categories
      .filter((key) => !options.some((o) => o.key === key))
      .map((key) => ({
        key,
        name: "Unavailable category (" + key + ")",
        group: undefined,
      })),
  ];
  for (const choice of choices) {
    const group = choice.group ?? "Other categories";
    if (
      !(group + " " + choice.name)
        .toLowerCase()
        .includes(query.toLowerCase().trim())
    )
      continue;
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(choice);
  }
  const matchingKeys = [...groups.values()].flat().map((c) => c.key);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto bg-white sm:max-w-md">
        <DialogTitle>
          {deleting ? "Delete view?" : initial ? "Edit view" : "New view"}
        </DialogTitle>
        <DialogDescription>
          {deleting
            ? `Remove “${initial?.name}” from this browser? Your transactions will stay untouched.`
            : "Select the categories to track together in Overview and Views. This goal only applies to this view."}
        </DialogDescription>
        {deleting ? (
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={onDelete}>
              Delete view
            </Button>
          </div>
        ) : (
          <form
            className="grid min-w-0 gap-4 text-sm"
            onSubmit={(event) => {
              event.preventDefault();
              if (!name.trim() || duplicate || !categories.length) return;
              onSave({
                id: initial?.id ?? crypto.randomUUID(),
                name: name.trim(),
                categories,
                accounts: sources,
                goal: readGoal(event.currentTarget, unit),
              });
            }}
          >
            <label className="grid gap-2 font-medium">
              View name
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={48}
                placeholder="e.g. Food & Bars"
              />
              {duplicate && (
                <span className="text-xs text-destructive">
                  Choose a different name for this view.
                </span>
              )}
            </label>
            <GoalFields goal={initial?.goal} unit={unit} currency={currency} />
            <section className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <strong className="font-medium">
                  Categories · {categories.length} selected
                </strong>
                <div className="flex gap-2 text-xs text-muted-foreground">
                  <button
                    className="hover:underline"
                    type="button"
                    onClick={() =>
                      setCategories([
                        ...new Set([...categories, ...matchingKeys]),
                      ])
                    }
                  >
                    {query.trim() ? "Add matches" : "Select all"}
                  </button>
                  <button
                    className="hover:underline"
                    type="button"
                    onClick={() => setCategories([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <Input
                type="search"
                placeholder="Search categories or groups"
                aria-label="Search categories"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              <div className="max-h-[30dvh] divide-y overflow-y-auto rounded-lg border">
                {[...groups]
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([group, items]) => {
                    const keys = items.map((i) => i.key);
                    const checked = keys.filter((key) =>
                      categories.includes(key),
                    ).length;
                    return (
                      <div key={group} className="py-1">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted"
                          onClick={() =>
                            setCategories(toggle(categories, keys))
                          }
                        >
                          {group}
                          <span className="font-medium">
                            {checked === keys.length ? "Clear" : "Select all"}
                          </span>
                        </button>
                        {items.map(({ key, name }) => (
                          <label
                            key={key}
                            className="flex cursor-pointer items-center gap-2 px-3 py-1.5 hover:bg-muted"
                          >
                            <input
                              type="checkbox"
                              className="size-4 accent-emerald-700"
                              checked={categories.includes(key)}
                              onChange={() =>
                                setCategories(toggle(categories, [key]))
                              }
                            />
                            {name}
                          </label>
                        ))}
                      </div>
                    );
                  })}
                {!groups.size && (
                  <p className="p-3 text-muted-foreground">
                    No matching categories.
                  </p>
                )}
              </div>
            </section>
            {loading && (
              <p role="status" className="text-xs text-muted-foreground">
                Loading categories and accounts…
              </p>
            )}
            <details>
              <summary className="cursor-pointer font-medium">
                Accounts ·{" "}
                {sources.length ? sources.length + " selected" : "All accounts"}
              </summary>
              <p className="mt-2 text-xs text-muted-foreground">
                Leave blank to include all accounts. Choose from accounts with
                spending in this date range.
              </p>
              <div className="mt-2 max-h-36 overflow-auto">
                {[...new Set([...accounts.keys(), ...sources])].map((key) => (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 py-1.5"
                  >
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-emerald-700"
                      checked={sources.includes(key)}
                      onChange={() => setSources(toggle(sources, [key]))}
                    />
                    {accounts.get(key) ?? "Unavailable account (" + key + ")"}
                  </label>
                ))}
              </div>
            </details>
            <div className="flex items-center justify-end gap-2">
              {initial && (
                <Button
                  type="button"
                  variant="ghost"
                  className="mr-auto text-destructive"
                  aria-label="Delete view"
                  onClick={() => setDeleting(true)}
                >
                  <Trash2 />
                </Button>
              )}
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!name.trim() || duplicate || !categories.length}
              >
                Save view
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
