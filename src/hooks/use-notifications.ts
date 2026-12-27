"use client";

import { useCallback } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { request } from "@/lib/request";
import { toast } from "sonner";
import { useAuth } from "./use-auth";
import { useLive } from "./use-live";

export interface Notification {
  id: string;
  type: string;
  message: string;
  link: string | null;
  read: boolean;
  actorId: string | null;
  createdAt: string;
  actor: {
    id: string;
    name: string;
    avatar: string | null;
  } | null;
}

export function useNotifications() {
  const { accessToken } = useAuth();
  const {
    data,
    isLoading,
    error,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetching,
  } = useInfiniteQuery({
    queryKey: ["notifications"],
    enabled: !!accessToken,
    initialPageParam: "",
    getNextPageParam: (page: {
      notifications: Notification[];
      unreadCount: number;
    }) =>
      page.notifications.length === 30
        ? page.notifications.at(-1)?.id
        : undefined,
    queryFn: ({ signal, pageParam }) =>
      request<{ notifications: Notification[]; unreadCount: number }>(
        "/api/notifications?limit=30&cursor=" + encodeURIComponent(pageParam),
        accessToken,
        "GET",
        undefined,
        signal,
      ),
  });
  const reload = useCallback(() => {
    void refetch();
  }, [refetch]);
  useLive(!!accessToken, "/api/events", reload);
  async function mark(notificationId?: string) {
    try {
      await request(
        "/api/notifications",
        accessToken,
        "PATCH",
        notificationId ? { notificationId } : { markAllRead: true },
      );
    } catch {
      toast.error("Couldn’t update notifications. Try again.");
    } finally {
      reload();
    }
  }
  return {
    notifications: data?.pages.flatMap((p) => p.notifications) ?? [],
    unreadCount: data?.pages[0]?.unreadCount ?? 0,
    fetchNextPage,
    hasNextPage,
    isFetching,
    loading: isLoading,
    error,
    markAsRead: mark,
    markAllRead: () => mark(),
    refetch: reload,
  };
}
