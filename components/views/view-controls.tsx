import { Pencil, Plus, Target } from "lucide-react";
import type {
  ViewPreferences,
  SpendingView,
  CategoryOption,
} from "@/lib/spending-views";
import { ViewEditor } from "./editor";
import { GoalEditor } from "./goal";
import "./views.css";

export type Editor = "new" | "edit" | "goal" | null;

export function ViewControls({
  prefs,
  selected,
  hasGoal,
  persist,
  editor,
  setEditor,
  editGoal,
  options,
  accounts,
  unit,
  currency,
  loading,
}: {
  prefs: ViewPreferences;
  selected?: SpendingView;
  hasGoal: boolean;
  persist: (next: ViewPreferences) => void;
  editor: Editor;
  setEditor: (value: Editor) => void;
  editGoal: () => void;
  options: CategoryOption[];
  accounts: Map<string, string>;
  unit: number;
  currency: string;
  loading: boolean;
}) {
  const edit = editor === "edit" ? selected : undefined;
  function save(view: SpendingView) {
    persist({
      ...prefs,
      views: prefs.views.some((v) => v.id === view.id)
        ? prefs.views.map((v) => (v.id === view.id ? view : v))
        : [...prefs.views, view],
      selected: view.id,
    });
  }
  return (
    <div className="view-switcher" role="group" aria-label="Spending views">
      {[{ id: "", name: "All spending" }, ...prefs.views].map((v) => (
        <button
          key={v.id}
          aria-pressed={v.id === (selected?.id ?? "")}
          onClick={() => persist({ ...prefs, selected: v.id })}
        >
          {v.name}
        </button>
      ))}
      <div className="view-actions">
        {!hasGoal && (
          <button onClick={editGoal}>
            <Target size={15} />
            Set goal
          </button>
        )}
        {selected && (
          <button className="edit-view" onClick={() => setEditor("edit")}>
            <Pencil size={13} />
            Edit view
          </button>
        )}
        <button className="new-view" onClick={() => setEditor("new")}>
          <Plus size={15} />
          New view
        </button>
      </div>
      {editor === "goal" && selected && (
        <GoalEditor
          {...{ unit, currency }}
          goal={selected.goal}
          name={selected.name}
          onClose={() => setEditor(null)}
          onSave={(goal) => save({ ...selected, goal })}
        />
      )}
      {(editor === "edit" || editor === "new") && (
        <ViewEditor
          {...{ unit, currency, options, accounts, loading }}
          initial={edit}
          names={prefs.views.filter((v) => v !== edit).map((v) => v.name)}
          onClose={() => setEditor(null)}
          onDelete={() =>
            persist({
              ...prefs,
              views: prefs.views.filter((v) => v !== edit),
              selected: "",
            })
          }
          onSave={(view) => save({ ...edit, ...view })}
        />
      )}
    </div>
  );
}
