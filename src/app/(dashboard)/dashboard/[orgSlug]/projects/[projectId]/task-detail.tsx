"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";

import { request } from "@/lib/request";
import { Thread } from "./feeds";
import { useAuth } from "@/hooks/use-auth";
import { Skeleton } from "@/app/ui";
import { Dialog } from "@/app/dialog";
import { TaskMetadata } from "./task-metadata";
import type { Task, Member, Column, BoardWrite } from "./types";

type Detail = Task & { description: string | null };
type Props = {
  task: Task;
  base: string;
  columns: Column[];
  members: Member[];
  role: string;
  projectId: string;
  close: () => void;
  write: BoardWrite;
  saving: boolean;
  writeError: string;
  refreshError: boolean;
  retry: () => void;
};

export function Editor(props: Props) {
  const { accessToken } = useAuth();
  const { task, base, projectId, close } = props;
  const { data, error, refetch } = useQuery({
    queryKey: ["board", projectId, "detail", task.id],
    // Reopening a task must not initialize a new draft from an old detail cache.
    gcTime: 0,
    staleTime: 0,
    queryFn: ({ signal }) =>
      request<Detail>(
        base + "/tasks?taskId=" + task.id,
        accessToken,
        "GET",
        undefined,
        signal,
      ),
  });
  const lastVersion = useRef(task.updatedAt);
  useEffect(() => {
    if (lastVersion.current !== task.updatedAt) {
      lastVersion.current = task.updatedAt;
      void refetch();
    }
  }, [task.updatedAt, refetch]);
  if (!data)
    return (
      <Dialog close={close} title="Task details">
        {error ? (
          <p className="p-6" role="alert">
            {error.message}{" "}
            <button className="text-link" onClick={() => void refetch()}>
              Retry
            </button>
          </p>
        ) : (
          <Skeleton />
        )}
      </Dialog>
    );
  return (
    <TaskForm
      {...props}
      detail={data}
      refreshError={!!error || props.refreshError}
      retry={() => {
        props.retry();
        void refetch();
      }}
    />
  );
}

function TaskForm({
  detail,
  task,
  base,
  projectId,
  members,
  role,
  columns,
  write,
  writeError,
  refreshError,
  retry,
  saving,
  close,
}: Props & { detail: Detail }) {
  // Keep an entire server snapshot together. Summary and detail requests can finish out of order.
  const [original, setOriginal] = useState(detail);
  const [dirty, setDirty] = useState(false);
  const [hasComment, setHasComment] = useState(false);
  const [validation, setValidation] = useState("");
  const [labels, setLabels] = useState(original.labels);
  const [label, setLabel] = useState("");
  const hasDraft = dirty || !!label.trim() || hasComment;
  const dismiss = () => {
    if (!saving && (!hasDraft || confirm("Discard unsaved changes?"))) close();
  };
  const canEdit = role === "ADMIN" || role === "MEMBER";
  const stale =
    original.updatedAt !== task.updatedAt ||
    detail.updatedAt !== task.updatedAt;

  async function saveTask(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canEdit || stale || label.trim() || saving) return;
    const fields = new FormData(e.currentTarget);
    if (!String(fields.get("title") ?? "").trim()) {
      setValidation("Enter a task title.");
      return;
    }
    setValidation("");
    const date = fields.get("dueDate");
    const data = {
      taskId: task.id,
      expectedUpdatedAt: original.updatedAt,
      title: fields.get("title"),
      description: fields.get("description") || null,
      assigneeId: fields.get("assigneeId") || null,
      priority: fields.get("priority"),
      labels,
      dueDate: date ? new Date(String(date)).toISOString() : null,
      ...(fields.get("columnId") !== task.columnId
        ? { columnId: fields.get("columnId") }
        : {}),
    };
    const saved = await write<Detail>("/tasks", "PATCH", data);
    if (!saved) return;
    setDirty(false);
    if (!hasComment) return close();
    // The comment draft keeps the editor open. Compare future edits against
    // this save, even if a collaborator has already made a newer change.
    setOriginal(saved);
    setLabels(saved.labels);
  }

  async function deleteTask() {
    if (
      confirm("Delete this task and all its comments?") &&
      (await write(
        "/tasks?taskId=" +
          task.id +
          "&expectedUpdatedAt=" +
          encodeURIComponent(original.updatedAt),
        "DELETE",
      ))
    )
      close();
  }

  return (
    <Dialog
      title="Task details"
      close={dismiss}
      variant="editor"
      actions={
        canEdit && (
          <button
            className="icon-button destructive"
            aria-label="Delete task"
            disabled={saving || stale}
            onClick={deleteTask}
          >
            <Trash2 size={17} />
          </button>
        )
      }
    >
      {refreshError && (
        <p role="alert">
          Couldn’t refresh. Your draft is still here.{" "}
          <button className="text-link" onClick={retry}>
            Retry
          </button>
        </p>
      )}
      {(validation || writeError) && (
        <p role="alert">{validation || writeError}</p>
      )}
      <div className="editor-grid" inert={saving}>
        <div className="editor-main">
          <form
            id="update-task"
            onChange={() => setDirty(true)}
            key={original.updatedAt}
            className="form"
            onSubmit={saveTask}
          >
            <label>
              Title
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={original.title}
                readOnly={!canEdit}
              />
            </label>
            <label>
              Description
              <textarea
                name="description"
                rows={4}
                maxLength={2000}
                defaultValue={original.description || ""}
                placeholder={
                  canEdit ? "What needs to happen?" : "No description"
                }
                readOnly={!canEdit}
              />
            </label>
          </form>
        </div>
        <TaskMetadata
          key={original.updatedAt}
          original={original}
          columns={columns}
          members={members}
          canEdit={canEdit}
          label={label}
          labels={labels}
          setLabel={setLabel}
          setLabels={setLabels}
          markDirty={() => setDirty(true)}
        />
        <Thread
          onDraft={setHasComment}
          base={base + "/tasks/" + task.id + "/comments"}
          projectId={projectId}
          admin={role === "ADMIN"}
        />
      </div>
      <footer className="form-actions">
        {stale && !saving && (
          <p role="status">
            Task changed.{" "}
            <button
              className="text-link"
              disabled={detail.updatedAt !== task.updatedAt}
              onClick={() => {
                if (
                  (dirty || label.trim()) &&
                  !confirm("Replace your draft with the latest version?")
                )
                  return;
                setOriginal(detail);
                setValidation("");
                setDirty(false);
                setLabels(detail.labels);
                setLabel("");
              }}
            >
              Load latest
            </button>
          </p>
        )}
        <button className="btn" disabled={saving} onClick={dismiss}>
          {canEdit ? "Cancel" : "Close"}
        </button>
        {canEdit && (
          <button
            className="btn primary"
            form="update-task"
            disabled={saving || stale || !!label.trim()}
          >
            {saving ? "Saving…" : "Save changes"}
          </button>
        )}
      </footer>
    </Dialog>
  );
}
