"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { DragDropContext, type DropResult } from "@hello-pangea/dnd";
import {
  Columns3,
  List,
  History,
  Search,
  SlidersHorizontal,
  Plus,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useBoardData } from "./use-board-data";
import { errorMessage, request } from "@/lib/request";
import { Avatar, Skeleton, Empty } from "@/app/ui";
import { Dialog } from "@/app/dialog";
import { Editor } from "./task-detail";
import type { Task, Project } from "./types";
import { Lanes } from "./lanes";
import { Activity } from "./feeds";
import { Backlog } from "./backlog";
import { AddDialog } from "./add-dialog";
import { FilterFields, emptyFilters, matchesFilters } from "./filters";
import { moveTask } from "./move-task";

export default function BoardPage({
  params,
}: {
  params: Promise<{ orgSlug: string; projectId: string }>;
}) {
  const { orgSlug, projectId } = use(params);
  return <Board key={projectId} slug={orgSlug} id={projectId} />;
}

function Board({ slug, id }: { slug: string; id: string }) {
  const { accessToken } = useAuth();
  const router = useRouter();
  const taskId = useSearchParams().get("task");
  const path = "/dashboard/" + slug + "/projects/" + id;
  const base = "/api/orgs/" + slug + "/projects/" + id;
  const cache = useQueryClient();
  const [showBacklog, setShowBacklog] = useState(false);
  const [activity, setActivity] = useState(false);
  const [filters, setFilters] = useState(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState("");
  const [expanded, setExpanded] = useState(false);
  // Direct links may point beyond the first 50 cards. Opening a visible
  // card on the board can keep using the current summary response.
  const [openedHere, setOpenedHere] = useState<string | null>(null);
  const loadAll = expanded || (!!taskId && taskId !== openedHere);
  const {
    boardKey,
    project,
    isLoading,
    error,
    refetch,
    team,
    all,
    labels,
    inaccessible,
    startDrag,
    endDrag,
  } = useBoardData({ id, slug, base, loadAll, accessToken });

  if (isLoading)
    return (
      <div className="page">
        <Skeleton label="Loading board" grid />
      </div>
    );
  if (!project || inaccessible)
    return (
      <Empty title="Couldn’t open this board" icon={Columns3}>
        <p>{error?.message || "Check your access to this project."}</p>
        <button className="btn" onClick={() => refetch()}>
          Retry
        </button>
      </Empty>
    );
  const canEdit = project.role === "MEMBER" || project.role === "ADMIN";
  const members = team.data || [];
  const columns = project.columns;
  const backlog = columns.find((c) => c.isBacklog);
  const hasMoreTasks = columns.some((col) => col.total > col.tasks.length);
  const filtered = Object.values(filters).some(Boolean);
  const visible = (task: Task) => matchesFilters(task, filters);
  const selected = all.find((t) => t.id === taskId);
  const open = (task: Task) => {
    setOpenedHere(task.id);
    if (hasMoreTasks) setExpanded(true);
    setWriteError("");
    router.push(path + "?task=" + task.id, { scroll: false });
  };
  const close = () => {
    setWriteError("");
    router.replace(path, { scroll: false });
  };
  async function write<T = unknown>(
    resource: string,
    method: string,
    body?: unknown,
  ): Promise<T | null> {
    if (saving) return null;
    setSaving(true);
    setWriteError("");
    try {
      const result = await request<T>(
        base + resource,
        accessToken,
        method,
        body,
      );
      if (
        method === "POST" &&
        resource === "/tasks" &&
        columns.some((c) => c.total >= 50)
      )
        setExpanded(true);
      if (resource.startsWith("/tasks") && method !== "PATCH")
        void cache.invalidateQueries({ queryKey: ["projects", slug] });
      return result;
    } catch (err) {
      const message = errorMessage(err, "Couldn’t save your change.");
      if (adding || selected) setWriteError(message);
      else toast.error(message);
      return null;
    } finally {
      await cache.invalidateQueries({ queryKey: ["board", id, "summary"] });
      setSaving(false);
    }
  }
  function move({ destination, source, draggableId }: DropResult) {
    endDrag();
    if (!destination || filtered || !canEdit || saving) return;
    if (
      source.droppableId === destination.droppableId &&
      source.index === destination.index
    )
      return;
    const task = all.find((t) => t.id === draggableId);
    if (!task) return;
    // The drag library expects the next render to reflect the drop.
    // The write reloads the server order on both success and conflict.
    if (!project) return;
    const previous = project;
    void cache.cancelQueries({ queryKey: boardKey, exact: true });
    cache.setQueryData<Project>(
      boardKey,
      (current) => current && moveTask(current, task, source, destination),
    );
    void write("/tasks", "PATCH", {
      taskId: task.id,
      expectedUpdatedAt: task.updatedAt,
      expectedVersion: previous.version,
      columnId: destination.droppableId,
      order: destination.index,
    }).then((result) => {
      if (!result && cache.getQueryState(boardKey)?.status === "error")
        cache.setQueryData(boardKey, previous);
    });
  }
  const visibleBacklog = backlog?.tasks.filter(visible) ?? [];
  return (
    <div className="board">
      <header className="board-head">
        {error && (
          <p role="alert">
            Couldn’t refresh. Showing the last saved board.{" "}
            <button className="text-link" onClick={() => void refetch()}>
              Retry
            </button>
          </p>
        )}
        {hasMoreTasks && (
          <p role="status">
            Showing up to 50 tasks per column.{" "}
            <button className="text-link" onClick={() => setExpanded(true)}>
              Load all tasks
            </button>
          </p>
        )}
        <div className="path">
          <Link href={"/dashboard/" + slug + "/projects"}>Projects</Link>
          <ChevronRight size={14} />
          <span>{project.name}</span>
        </div>
        <div className="page-title">
          <div>
            <h1>{project.name}</h1>
            {project.description && <p>{project.description}</p>}
          </div>
          <div className="actions">
            <div className="avatar-stack">
              {members.slice(0, 4).map((m) => (
                <Avatar key={m.id} name={m.name} />
              ))}
              {members.length > 4 && (
                <span className="avatar">+{members.length - 4}</span>
              )}
            </div>
            {canEdit && columns.length > 0 && !(showBacklog && backlog) && (
              <button
                className="btn"
                aria-haspopup="dialog"
                onClick={() => setAdding("column")}
              >
                Add column
              </button>
            )}
            {canEdit && (
              <button
                className="btn primary"
                aria-haspopup="dialog"
                onClick={() =>
                  setAdding(
                    showBacklog && backlog
                      ? backlog.id
                      : (columns[0]?.id ?? "column"),
                  )
                }
              >
                <Plus size={17} />
                {columns.length ? "Add task" : "Add column"}
              </button>
            )}
          </div>
        </div>
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Project view">
            <button
              aria-pressed={!showBacklog}
              onClick={() => setShowBacklog(false)}
            >
              <Columns3 size={16} />
              Board
            </button>
            {backlog && (
              <button
                aria-pressed={showBacklog}
                onClick={() => setShowBacklog(true)}
              >
                <List size={17} />
                Backlog
              </button>
            )}
          </div>
          <div className="tools">
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                aria-label="Search task titles"
                placeholder="Search tasks"
                value={filters.query}
                onChange={(e) => {
                  if (hasMoreTasks) setExpanded(true);
                  setFilters({ ...filters, query: e.target.value });
                }}
              />
            </label>
            <button
              className="btn"
              aria-expanded={showFilters}
              onClick={() => {
                if (hasMoreTasks) setExpanded(true);
                setShowFilters(!showFilters);
              }}
            >
              <SlidersHorizontal size={16} />
              Filters
            </button>
            <button className="btn" onClick={() => setActivity(true)}>
              <History size={16} />
              Activity
            </button>
          </div>
        </div>
        {showFilters && (
          <FilterFields
            filters={filters}
            setFilters={setFilters}
            members={members}
            labels={labels}
          />
        )}
        {filtered && (
          <div className="filter-note">
            <span role="status">
              {showBacklog ? visibleBacklog.length : all.filter(visible).length}{" "}
              matching tasks
              {!showBacklog && canEdit ? " · Clear filters to drag cards" : ""}
            </span>
            <button
              className="text-link"
              onClick={() => setFilters(emptyFilters)}
            >
              Clear filters
            </button>
          </div>
        )}
        {team.error && (
          <p role="alert">
            Couldn’t load members.{" "}
            <button className="text-link" onClick={() => team.refetch()}>
              Retry
            </button>
          </p>
        )}
      </header>
      {showBacklog && backlog ? (
        <Backlog tasks={visibleBacklog} filtered={filtered} open={open} />
      ) : (
        <div
          className="board-scroll"
          tabIndex={0}
          role="region"
          aria-label="Task columns"
        >
          <DragDropContext onDragStart={startDrag} onDragEnd={move}>
            <Lanes
              columns={columns}
              admin={project.role === "ADMIN"}
              canEdit={canEdit}
              saving={saving}
              filtered={filtered}
              visible={visible}
              open={open}
              setAdding={setAdding}
              remove={(columnId) =>
                void write("/columns?columnId=" + columnId, "DELETE")
              }
            />
          </DragDropContext>
        </div>
      )}
      {adding && (
        <AddDialog
          adding={adding}
          columns={columns}
          saving={saving}
          write={write}
          writeError={writeError}
          close={() => {
            setAdding(null);
            setWriteError("");
          }}
          onCreated={() => setAdding(null)}
        />
      )}
      {activity && (
        <Activity base={base} id={id} close={() => setActivity(false)} />
      )}
      {selected && (
        <Editor
          key={selected.id}
          task={selected}
          base={base}
          columns={columns}
          members={members}
          role={project.role}
          projectId={id}
          close={close}
          write={write}
          writeError={writeError}
          refreshError={!!error}
          retry={() => void refetch()}
          saving={saving}
        />
      )}
      {taskId && !selected && (
        <Dialog title="Task unavailable" close={close}>
          <p className="p-6">This task is no longer on the board.</p>
        </Dialog>
      )}
    </div>
  );
}
