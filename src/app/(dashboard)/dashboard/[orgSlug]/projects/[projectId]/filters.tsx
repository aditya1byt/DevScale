import type { Member, Task } from "./types";

export const emptyFilters = {
  priority: "",
  assignee: "",
  label: "",
  query: "",
};
type Filters = typeof emptyFilters;

export function matchesFilters(task: Task, filters: Filters) {
  return (
    (!filters.query ||
      task.title.toLowerCase().includes(filters.query.toLowerCase())) &&
    (!filters.priority || task.priority === filters.priority) &&
    (!filters.label || task.labels.includes(filters.label)) &&
    (!filters.assignee || task.assignee?.id === filters.assignee)
  );
}

export function FilterFields({
  filters,
  setFilters,
  labels,
  members,
}: {
  filters: Filters;
  setFilters: (next: Filters) => void;
  labels: string[];
  members: Member[];
}) {
  return (
    <div className="filters">
      <select
        aria-label="Priority filter"
        value={filters.priority}
        onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
      >
        <option value="">All priorities</option>
        {["Urgent", "High", "Medium", "Low"].map((p) => (
          <option key={p} value={p.toUpperCase()}>
            {p}
          </option>
        ))}
      </select>
      <select
        aria-label="Assignee filter"
        value={filters.assignee}
        onChange={(e) => setFilters({ ...filters, assignee: e.target.value })}
      >
        <option value="">All assignees</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name}
          </option>
        ))}
      </select>
      <select
        aria-label="Label filter"
        value={filters.label}
        onChange={(e) => setFilters({ ...filters, label: e.target.value })}
      >
        <option value="">All labels</option>
        {labels.map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
    </div>
  );
}
