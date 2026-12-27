import type { CardData } from "@/app/ui";

export type BoardWrite = <T = unknown>(
  path: string,
  method: string,
  body?: unknown,
) => Promise<T | null>;

export type Task = CardData & {
  id: string;
  columnId: string;
  updatedAt: string;
  assignee: { id: string; name: string } | null;
};

export type Column = {
  total: number;
  isBacklog: boolean;
  id: string;
  name: string;
  color: string;
  tasks: Task[];
};

export type Member = { id: string; name: string };

export type Project = {
  version: number;
  id: string;
  name: string;
  description: string | null;
  role: string;
  columns: Column[];
};
