import Link from "next/link";
import {
  CalendarDays,
  Flag,
  FolderKanban,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
import { getInitials } from "@/lib/utils";
import type { ReactNode } from "react";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="DevScale home">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        aria-hidden="true"
        fill="currentColor"
      >
        <path d="M2 21a2 2 0 0 1 2-2h5v10H4a2 2 0 0 1-2-2Z" />
        <path d="M12 13a2 2 0 0 1 2-2h5v18h-7Z" />
        <path d="M22 5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v22a2 2 0 0 1-2 2h-5Z" />
      </svg>
      DevScale
    </Link>
  );
}

function tone(text: string) {
  return (
    Array.from(text).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6
  );
}

export function Avatar({ name }: { name: string }) {
  return (
    <span
      className="avatar"
      data-tone={tone(name)}
      title={name}
      aria-label={name}
      role="img"
    >
      {getInitials(name)}
    </span>
  );
}

export function Label({
  children,
  name,
}: {
  children?: ReactNode;
  name: string;
}) {
  return (
    <span className="tag" data-tone={tone(name)}>
      {name}
      {children}
    </span>
  );
}

export function Priority({ value }: { value: string }) {
  return (
    <span className="priority" data-level={value}>
      <Flag size={13} fill="currentColor" aria-hidden />
      {value.toLowerCase()}
    </span>
  );
}

export type CardData = {
  title: string;
  labels: string[];
  priority: string;
  dueDate: string | null;
  assignee: { name: string } | null;
};

export function TaskSummary({ task }: { task: CardData }) {
  return (
    <>
      <span className="task-name">{task.title}</span>
      {task.labels.length > 0 && (
        <span className="tags">
          {task.labels.map((label) => (
            <Label key={label} name={label} />
          ))}
        </span>
      )}
      <span className="task-meta">
        <Priority value={task.priority} />
        {task.dueDate && (
          <time dateTime={task.dueDate}>
            <CalendarDays size={14} aria-hidden />
            {new Date(task.dueDate).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </time>
        )}
        {task.assignee && <Avatar name={task.assignee.name} />}
      </span>
    </>
  );
}

export function ProjectRow({
  slug,
  project,
}: {
  slug: string;
  project: {
    id: string;
    name: string;
    description: string | null;
    taskCount: number;
  };
}) {
  return (
    <Link href={`/dashboard/${slug}/projects/${project.id}`} className="record">
      <span className="symbol">
        <FolderKanban size={20} />
      </span>
      <span className="record-name">
        <strong>{project.name}</strong>
        {project.description && <span>{project.description}</span>}
      </span>
      <span className="meta">
        {project.taskCount} {project.taskCount === 1 ? "task" : "tasks"}
      </span>
      <ChevronRight size={16} aria-hidden />
    </Link>
  );
}

export function Empty({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="empty">
      <span className="symbol">
        <Icon size={22} />
      </span>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Skeleton({
  label = "Loading",
  grid = false,
}: {
  label?: string;
  grid?: boolean;
}) {
  return (
    <div role="status" className={grid ? "skeleton grid-view" : "skeleton"}>
      <span className="sr-only">{label}</span>
      {[1, 2, 3, 4].map((n) => (
        <div key={n} aria-hidden>
          <i />
          <i />
          <i />
        </div>
      ))}
    </div>
  );
}
