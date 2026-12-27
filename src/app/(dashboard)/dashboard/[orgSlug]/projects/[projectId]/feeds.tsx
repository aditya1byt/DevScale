"use client";

import { useEffect, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { MessageSquare, Send, Trash2, Pencil, History } from "lucide-react";
import { errorMessage, request } from "@/lib/request";
import { formatRelative } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, Skeleton, Empty } from "@/app/ui";
import { Dialog } from "@/app/dialog";
import type { Member } from "./types";
type Log = {
  id: string;
  user: Member;
  details: string | null;
  action: string;
  createdAt: string;
};
type Comment = Pick<Log, "id" | "user" | "createdAt"> & {
  updatedAt: string;
  content: string;
};
function useFeed<T extends { id: string }>(path: string, id: string) {
  const { accessToken } = useAuth();
  return useInfiniteQuery({
    queryKey: ["board", id, "feed", path],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      request<T[]>(
        path + "?limit=30&cursor=" + encodeURIComponent(pageParam),
        accessToken,
        "GET",
        undefined,
        signal,
      ),
    getNextPageParam: (page) =>
      page.length === 30 ? page.at(-1)?.id : undefined,
  });
}
export function Thread({
  base,
  projectId,
  admin,
  onDraft,
}: {
  onDraft: (dirty: boolean) => void;
  base: string;
  projectId: string;
  admin: boolean;
}) {
  const { user, accessToken } = useAuth();
  const feed = useFeed<Comment>(base, projectId);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    onDraft(!!draft.trim());
  }, [draft, onDraft]);
  const [editing, setEditing] = useState<Comment | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(method: string, item?: Comment) {
    if (busy || (!draft.trim() && method !== "DELETE")) return;
    setBusy(true);
    setMessage("");
    try {
      await request(
        base +
          (item ? "/" + item.id : "") +
          (method === "DELETE" && item
            ? "?expectedUpdatedAt=" + encodeURIComponent(item.updatedAt)
            : ""),
        accessToken,
        method,
        method === "DELETE"
          ? undefined
          : { content: draft, expectedUpdatedAt: item?.updatedAt },
      );
      if (method !== "DELETE" || editing?.id === item?.id) {
        setDraft("");
        setEditing(null);
      }
      await feed.refetch();
    } catch (err) {
      setMessage(errorMessage(err, "Couldn’t save comment"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="thread">
      {message && <p role="alert">{message}</p>}
      <h3>
        <MessageSquare size={16} />
        Comments
      </h3>
      <div className="flex items-start gap-2">
        <textarea
          rows={2}
          placeholder={editing ? "Edit your comment" : "Write a comment…"}
          aria-label={editing ? "Edit comment" : "Add comment"}
          maxLength={5000}
          value={draft}
          disabled={busy}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send(editing ? "PATCH" : "POST", editing ?? undefined);
            }
          }}
        />
        <button
          className="btn primary"
          disabled={busy || !draft.trim()}
          aria-label={editing ? "Save comment" : "Send comment"}
          onClick={() => send(editing ? "PATCH" : "POST", editing ?? undefined)}
        >
          <Send size={16} />
        </button>
      </div>
      {editing && (
        <button
          className="text-link"
          disabled={busy}
          onClick={() => {
            if (draft !== editing.content && !confirm("Discard your changes?"))
              return;
            setEditing(null);
            setDraft("");
          }}
        >
          Cancel edit
        </button>
      )}
      {feed.isLoading ? (
        <Skeleton />
      ) : feed.error ? (
        <button className="text-link" onClick={() => feed.refetch()}>
          Couldn’t load comments. Retry
        </button>
      ) : !feed.data?.pages[0].length ? (
        <p>No comments yet.</p>
      ) : (
        feed.data.pages.flat().map((c) => (
          <article className="entry" key={c.id}>
            <Avatar name={c.user.name} />
            <div className="flex-1">
              <strong>{c.user.name}</strong>{" "}
              <small>
                {formatRelative(c.createdAt)}
                {c.createdAt !== c.updatedAt ? " · edited" : ""}
              </small>
              <p>{c.content}</p>
            </div>
            {user?.id === c.user.id && (
              <button
                className="icon-button"
                aria-label="Edit comment"
                disabled={busy}
                onClick={() => {
                  if (
                    busy ||
                    (draft.trim() && !confirm("Replace your current draft?"))
                  )
                    return;
                  setEditing(c);
                  setDraft(c.content);
                }}
              >
                <Pencil size={14} />
              </button>
            )}
            {(user?.id === c.user.id || admin) && (
              <button
                className="icon-button destructive"
                aria-label="Delete comment"
                disabled={busy}
                onClick={() => {
                  if (confirm("Delete comment?")) void send("DELETE", c);
                }}
              >
                <Trash2 size={14} />
              </button>
            )}
          </article>
        ))
      )}
      {feed.hasNextPage && (
        <button
          className="text-link"
          disabled={feed.isFetching}
          onClick={() => feed.fetchNextPage()}
        >
          Older comments
        </button>
      )}
    </section>
  );
}
export function Activity({
  base,
  id,
  close,
}: {
  base: string;
  id: string;
  close: () => void;
}) {
  const feed = useFeed<Log>(base + "/activity", id);
  return (
    <Dialog title="Project activity" close={close}>
      <div className="activity">
        {feed.isLoading ? (
          <Skeleton />
        ) : feed.error ? (
          <button className="text-link" onClick={() => feed.refetch()}>
            Couldn’t load activity. Retry
          </button>
        ) : !feed.data?.pages[0].length ? (
          <Empty icon={History} title="No activity yet">
            <p>New task updates will appear here.</p>
          </Empty>
        ) : (
          feed.data.pages.flat().map((log) => (
            <article key={log.id} className="entry">
              <Avatar name={log.user.name} />
              <div>
                <strong>{log.user.name}</strong> {log.details || log.action}
                <small className="block">{formatRelative(log.createdAt)}</small>
              </div>
            </article>
          ))
        )}
        {feed.hasNextPage && (
          <button
            className="text-link"
            disabled={feed.isFetching}
            onClick={() => feed.fetchNextPage()}
          >
            Older activity
          </button>
        )}
      </div>
    </Dialog>
  );
}
