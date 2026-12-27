import { useMemo, useRef } from "react";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLive } from "@/hooks/use-live";
import { request, RequestError } from "@/lib/request";
import type { Member, Project } from "./types";

type Options = {
  id: string;
  slug: string;
  base: string;
  loadAll: boolean;
  accessToken: string | null;
};

export function useBoardData({
  id,
  slug,
  base,
  loadAll,
  accessToken,
}: Options) {
  const cache = useQueryClient();
  const dragging = useRef(false);
  const pendingRefresh = useRef(false);

  const boardKey = ["board", id, "summary", loadAll];

  const {
    data: project,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: boardKey,
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) =>
      request<Project>(
        loadAll ? base + "?all=1" : base,
        accessToken,
        "GET",
        undefined,
        signal,
      ),
    retry: 1,
  });
  const team = useQuery({
    queryKey: ["members", slug],
    queryFn: ({ signal }) =>
      request<Member[]>(
        "/api/orgs/" + slug + "/members",
        accessToken,
        "GET",
        undefined,
        signal,
      ),
  });
  const all = useMemo(
    () => project?.columns.flatMap((col) => col.tasks) ?? [],
    [project],
  );
  const labels = useMemo(
    () => [...new Set(all.flatMap((t) => t.labels))].sort(),
    [all],
  );
  const inaccessible =
    error instanceof RequestError && [401, 403, 404].includes(error.status);
  function refresh(kind: string) {
    if (dragging.current) {
      pendingRefresh.current = true;
      return;
    }
    const reconnect = kind === "reload:connected";
    if (reconnect || kind === "members")
      void cache.invalidateQueries({ queryKey: ["members", slug] });
    if (kind !== "comments")
      void cache.invalidateQueries({ queryKey: ["board", id, "summary"] });
    if (kind === "comments" || reconnect)
      void cache.invalidateQueries({ queryKey: ["board", id, "feed"] });
    else
      void cache.invalidateQueries({
        queryKey: ["board", id, "feed", base + "/activity"],
      });
  }
  useLive(
    !!accessToken && !!project && !inaccessible,
    "/api/events?project=" + encodeURIComponent(id),
    refresh,
  );

  // Applying incoming changes mid-drag would shift the drop indices.
  function startDrag() {
    void cache.cancelQueries({
      queryKey: boardKey,
      exact: true,
    });
    dragging.current = true;
  }
  function endDrag() {
    dragging.current = false;
    if (pendingRefresh.current) {
      pendingRefresh.current = false;
      refresh("reload:connected");
    }
  }
  return {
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
  };
}
