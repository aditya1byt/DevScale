import type { Task } from "@prisma/client";

type ActivityTask = Pick<
  Task,
  "title" | "priority" | "dueDate" | "labels" | "description" | "order"
> & {
  assignee: { name: string } | null;
};

function describeChanges(previous: ActivityTask, task: ActivityTask) {
  const changes: string[] = [];

  const track = (
    name: string,
    before: string | undefined,
    after: string | undefined,
  ) => {
    if (before !== after)
      changes.push(
        name + " from " + (before || "none") + " to " + (after || "none"),
      );
  };
  track("title", previous.title, task.title);
  track("priority", previous.priority, task.priority);
  track("assignee", previous.assignee?.name, task.assignee?.name);
  track(
    "due date",
    previous.dueDate?.toISOString().slice(0, 10),
    task.dueDate?.toISOString().slice(0, 10),
  );
  track("labels", previous.labels.join(", "), task.labels.join(", "));
  // Avoid retaining sensitive free text in the activity stream.
  if (previous.description !== task.description)
    changes.push("description changed");

  return changes.length ? " (" + changes.join(", ") + ")" : "";
}

export function taskActivity({
  previous,
  task,
  removed,
  moving,
  source,
  target,
}: {
  previous: ActivityTask | null;
  task: ActivityTask;
  removed: boolean;
  moving: boolean;
  source: string | undefined;
  target: string;
}) {
  if (removed)
    return { action: "TASK_DELETED", details: "deleted " + task.title };
  if (!previous)
    return {
      action: "TASK_CREATED",
      details: "created " + task.title + " in " + target,
    };

  const changes = describeChanges(previous, task);
  if (moving) {
    return {
      action: "TASK_MOVED",
      details:
        `moved ${task.title} from ${source} #${previous.order + 1} to ${target} #${task.order + 1}` +
        changes,
    };
  }
  return { action: "TASK_UPDATED", details: "edited " + task.title + changes };
}
