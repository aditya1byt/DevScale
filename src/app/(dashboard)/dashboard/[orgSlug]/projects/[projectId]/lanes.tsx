import { Draggable, Droppable } from "@hello-pangea/dnd";
import { Plus, Trash2, GripVertical } from "lucide-react";
import { TaskSummary } from "@/app/ui";
import type { Task, Column } from "./types";

type Props = {
  columns: Column[];
  canEdit: boolean;
  admin: boolean;
  saving: boolean;
  filtered: boolean;
  visible: (task: Task) => boolean;
  open: (task: Task) => void;
  setAdding: (id: string) => void;
  remove: (id: string) => void;
};
export function Lanes({
  columns,
  canEdit,
  admin,
  saving,
  filtered,
  visible,
  open,
  setAdding,
  remove,
}: Props) {
  return (
    <>
      {columns.map((col) => {
        const tasks = col.tasks.filter(visible);
        return (
          <section className="lane" key={col.id} aria-label={col.name}>
            <div className="lane-heading">
              <i style={{ backgroundColor: col.color }} />
              <h2 title={col.name}>{col.name}</h2>
              <span className="count">
                {filtered ? tasks.length : col.total}
              </span>
              {admin && !col.tasks.length && (
                <button
                  className="icon-button destructive"
                  aria-label={"Delete " + col.name + " column"}
                  disabled={saving}
                  onClick={() => {
                    if (
                      confirm(
                        "Delete " +
                          col.name +
                          "? This empty column will be removed.",
                      )
                    )
                      remove(col.id);
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}
              {canEdit && (
                <button
                  className="icon-button"
                  aria-label={"Add task to " + col.name}
                  onClick={() => setAdding(col.id)}
                >
                  <Plus size={17} />
                </button>
              )}
            </div>
            <Droppable
              droppableId={col.id}
              isDropDisabled={!canEdit || filtered || saving}
            >
              {(drop, ds) => (
                <div
                  ref={drop.innerRef}
                  {...drop.droppableProps}
                  className="lane-body"
                  data-over={ds.isDraggingOver}
                >
                  {tasks.map((task, index) => (
                    <Draggable
                      key={task.id}
                      draggableId={task.id}
                      index={index}
                      isDragDisabled={!canEdit || filtered || saving}
                    >
                      {(drag, snapshot) => (
                        <article
                          ref={drag.innerRef}
                          {...drag.draggableProps}
                          data-dragging={snapshot.isDragging}
                          className="task-card"
                        >
                          <button
                            className="summary"
                            onClick={() => open(task)}
                          >
                            <TaskSummary task={task} />
                          </button>
                          {drag.dragHandleProps && (
                            <span
                              {...drag.dragHandleProps}
                              className="drag-handle"
                              aria-label={"Move " + task.title}
                            >
                              <GripVertical size={16} />
                            </span>
                          )}
                        </article>
                      )}
                    </Draggable>
                  ))}
                  {drop.placeholder}
                  {!tasks.length && !ds.isDraggingOver && (
                    <p className="lane-empty">
                      {filtered ? "No matches" : "No tasks yet"}
                    </p>
                  )}
                  {canEdit && (
                    <button
                      className="add-item"
                      onClick={() => setAdding(col.id)}
                    >
                      <Plus size={16} />
                      Add task
                    </button>
                  )}
                </div>
              )}
            </Droppable>
          </section>
        );
      })}
    </>
  );
}
