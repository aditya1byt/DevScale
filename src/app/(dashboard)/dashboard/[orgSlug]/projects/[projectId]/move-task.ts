import type { DraggableLocation } from "@hello-pangea/dnd";
import type { Project, Task } from "./types";

export function moveTask(
  project: Project,
  task: Task,
  source: DraggableLocation,
  destination: DraggableLocation,
): Project {
  return {
    ...project,
    columns: project.columns.map((col) => {
      if (col.id !== source.droppableId && col.id !== destination.droppableId)
        return col;
      const tasks = col.tasks.filter((item) => item.id !== task.id);
      if (col.id === destination.droppableId)
        tasks.splice(destination.index, 0, { ...task, columnId: col.id });
      return {
        ...col,
        tasks,
        total: col.total + tasks.length - col.tasks.length,
      };
    }),
  };
}
