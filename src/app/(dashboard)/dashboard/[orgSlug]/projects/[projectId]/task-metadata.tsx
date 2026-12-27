import { X } from "lucide-react";
import { Label } from "@/app/ui";
import type { Task, Column, Member } from "./types";

type Props = {
  original: Task;
  columns: Column[];
  members: Member[];
  canEdit: boolean;
  label: string;
  labels: string[];
  setLabel: (value: string) => void;
  setLabels: (value: string[]) => void;
  markDirty: () => void;
};

export function TaskMetadata({
  original,
  columns,
  members,
  canEdit,
  label,
  labels,
  setLabel,
  setLabels,
  markDirty,
}: Props) {
  function addLabel() {
    const next = label.trim().toLowerCase();
    if (next && labels.length < 20 && !labels.includes(next))
      setLabels([...labels, next]);
    setLabel("");
  }

  return (
    <aside onChange={markDirty} className="form metadata">
      <label>
        Column
        <select
          name="columnId"
          form="update-task"
          defaultValue={original.columnId}
          disabled={!canEdit}
        >
          {columns.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Assignee
        <select
          name="assigneeId"
          form="update-task"
          defaultValue={original.assignee?.id || ""}
          disabled={!canEdit}
        >
          <option value="">Unassigned</option>
          {original.assignee &&
            !members.some((m) => m.id === original.assignee?.id) && (
              <option value={original.assignee.id}>
                {original.assignee.name}
              </option>
            )}
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Priority
        <select
          name="priority"
          form="update-task"
          defaultValue={original.priority}
          disabled={!canEdit}
        >
          {["Low", "Medium", "High", "Urgent"].map((p) => (
            <option key={p} value={p.toUpperCase()}>
              {p}
            </option>
          ))}
        </select>
      </label>
      <label>
        Due date
        <input
          type="date"
          name="dueDate"
          form="update-task"
          defaultValue={original.dueDate?.slice(0, 10) || ""}
          disabled={!canEdit}
        />
      </label>
      <div>
        <div className="field-label">Labels</div>
        <div className="tags">
          {labels.map((l) => (
            <Label name={l} key={l}>
              {canEdit && (
                <button
                  aria-label={"Remove " + l}
                  onClick={() => {
                    markDirty();
                    setLabels(labels.filter((v) => v !== l));
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </Label>
          ))}
          {!canEdit && !labels.length && <small>No labels</small>}
        </div>
        {canEdit && (
          <form
            className="flex gap-1 mt-2"
            onSubmit={(e) => {
              e.preventDefault();
              addLabel();
            }}
          >
            <input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              aria-label="New label"
              placeholder="Add a label"
              maxLength={40}
            />
            <button
              className="btn"
              disabled={!label.trim() || labels.length >= 20}
            >
              Add
            </button>
          </form>
        )}
        {canEdit && !labels.length && (
          <div className="suggestions">
            {["bug", "feature", "design", "docs", "devops", "improvement"].map(
              (v) => (
                <button
                  key={v}
                  onClick={() => {
                    markDirty();
                    setLabels([v]);
                  }}
                >
                  + {v}
                </button>
              ),
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
