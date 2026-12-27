import { Dialog } from "@/app/dialog";
import type { Column, BoardWrite } from "./types";

type Props = {
  adding: string;
  columns: Column[];
  saving: boolean;
  write: BoardWrite;
  writeError: string;
  close: () => void;
  onCreated: () => void;
};

export function AddDialog({
  adding,
  columns,
  saving,
  write,
  writeError,
  close,
  onCreated,
}: Props) {
  const newColumn = adding === "column";
  return (
    <Dialog
      title={newColumn ? "Add column" : "Add task"}
      close={() => !saving && close()}
    >
      <form
        className="form"
        inert={saving}
        onSubmit={async (e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          if (
            await write(
              newColumn ? "/columns" : "/tasks",
              "POST",
              Object.fromEntries(fields),
            )
          )
            onCreated();
        }}
      >
        <label>
          {newColumn ? "Column name" : "Task title"}
          <input
            required
            maxLength={newColumn ? 60 : 200}
            name={newColumn ? "name" : "title"}
            placeholder={newColumn ? "e.g. In review" : "What needs doing?"}
          />
        </label>
        {writeError && <p role="alert">{writeError}</p>}
        {!newColumn && (
          <label>
            Column
            <select name="columnId" defaultValue={adding}>
              {columns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="form-actions">
          <button type="button" className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" disabled={saving}>
            {newColumn ? "Add column" : "Add task"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
