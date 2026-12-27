import { Inbox } from "lucide-react";
import { TaskSummary, Empty } from "@/app/ui";
import type { Task } from "./types";

export function Backlog({
  tasks,
  filtered,
  open,
}: {
  tasks: Task[];
  filtered: boolean;
  open: (task: Task) => void;
}) {
  return (
    <section className="backlog" aria-label="Backlog tasks">
      <div className="backlog-header">
        <span>Task</span>
        <span>Labels</span>
        <span>Priority</span>
        <span>Due date</span>
        <span>Owner</span>
      </div>
      {tasks.map((task) => (
        <button key={task.id} className="summary" onClick={() => open(task)}>
          <TaskSummary task={task} />
        </button>
      ))}
      {!tasks.length && (
        <Empty
          title={filtered ? "No matching tasks" : "Your backlog is empty"}
          icon={Inbox}
        >
          <p>
            {filtered
              ? "Change a filter or search for another title."
              : "Tasks in the Backlog column will appear here."}
          </p>
        </Empty>
      )}
    </section>
  );
}
