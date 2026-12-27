"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter, usePathname } from "next/navigation";
import Link from "next/link";
import {
  LogOut,
  Plus,
  ChevronsUpDown,
  Bell,
  Check,
  Search,
  User,
  Building2,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useNotifications } from "@/hooks/use-notifications";
import { formatRelative } from "@/lib/utils";
import { destination } from "@/lib/destination";
import { toast } from "sonner";
import { Avatar, Brand, Skeleton } from "../ui";
import { Dialog } from "../dialog";
import { profileLink, workspaceLinks } from "./navigation";
import CommandPalette from "./command-palette";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const { user, orgs, loading, unavailable, refreshSession, logout } =
    useAuth();
  const [panel, setPanel] = useState<"account" | "inbox" | "teams" | null>(
    null,
  );
  const {
    notifications,
    unreadCount,
    markAsRead,
    markAllRead,
    loading: inboxLoading,
    fetchNextPage,
    hasNextPage,
    isFetching,
    error,
    refetch,
  } = useNotifications();
  const part = path.split("/")[2];
  const slug = part && part !== "profile" ? part : null;
  const org = orgs.find((o) => o.slug === slug);
  const close = () => setPanel(null);
  useEffect(() => {
    if (!loading && !user && !unavailable) router.replace("/login");
  }, [loading, user, router, unavailable]);
  if (loading)
    return (
      <div className="page">
        <Skeleton label="Loading workspace" />
      </div>
    );
  const retrySession = (
    <p role="alert">
      Couldn’t refresh your account.{" "}
      <button className="text-link" onClick={() => void refreshSession()}>
        Retry
      </button>
    </p>
  );
  if (!user) return unavailable ? retrySession : null;
  const links = slug
    ? workspaceLinks(slug)
    : [
        { label: "Workspaces", href: "/dashboard", icon: Building2 },
        profileLink,
      ];
  return (
    <div className="app-shell">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <aside className="sidebar">
        <Brand />
        <button
          className="workspace-picker"
          onClick={() => setPanel("teams")}
          aria-label="Switch workspace"
        >
          <span className="symbol">
            {org ? org.name.charAt(0).toUpperCase() : <Building2 size={18} />}
          </span>
          <span className="record-name">
            <strong>{org?.name || slug || "Workspaces"}</strong>
            {org && (
              <span className="capitalize">{org.role.toLowerCase()}</span>
            )}
          </span>
          <ChevronsUpDown size={16} />
        </button>
        <button
          className="side-link side-search"
          aria-label="Search workspaces and projects"
          onClick={() =>
            window.dispatchEvent(
              new KeyboardEvent("keydown", { key: "k", ctrlKey: true }),
            )
          }
        >
          <Search size={17} />
          <span>Search</span>
          <kbd>Ctrl K</kbd>
        </button>
        <nav aria-label="Workspace">
          {links.map(({ label, href, icon: Icon }) => (
            <Link
              className="side-link"
              key={href}
              href={href}
              aria-current={
                path === href ||
                (href.endsWith("/projects") && path.startsWith(href + "/"))
                  ? "page"
                  : undefined
              }
            >
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
        <button
          className="side-link side-inbox"
          onClick={() => setPanel("inbox")}
          aria-label={`Notifications, ${unreadCount} unread`}
        >
          <Bell size={18} />
          <span>Notifications</span>
          {unreadCount > 0 && <b>{unreadCount}</b>}
        </button>
        <button
          className="side-account"
          aria-label="Account menu"
          onClick={() => setPanel("account")}
        >
          <Avatar name={user.name} />
          <span className="record-name">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </span>
          <ChevronsUpDown size={16} />
        </button>
      </aside>
      {unavailable && <div className="session-alert">{retrySession}</div>}
      <main id="content" tabIndex={-1}>
        {children}
      </main>
      {panel === "teams" && (
        <Dialog title="Workspaces" close={close}>
          <div className="choices">
            {orgs.map((o) => (
              <Link key={o.id} href={"/dashboard/" + o.slug} onClick={close}>
                <Building2 size={17} />
                {o.name}
                {o.slug === slug && <Check className="ml-auto" size={16} />}
              </Link>
            ))}
            <Link href="/dashboard" onClick={close}>
              <Plus size={17} />
              Manage workspaces
            </Link>
          </div>
        </Dialog>
      )}
      {panel === "account" && (
        <Dialog title={user.name} close={close}>
          <div className="choices">
            <Link href="/dashboard/profile" onClick={close}>
              <User size={17} />
              Profile
            </Link>
            <button
              onClick={async () => {
                try {
                  await logout();
                  router.push("/login");
                } catch {
                  toast.error("Couldn’t sign out. Please try again.");
                }
              }}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        </Dialog>
      )}
      {panel === "inbox" && (
        <Dialog
          title="Notifications"
          close={close}
          actions={
            unreadCount > 0 && (
              <button className="text-link" onClick={markAllRead}>
                Mark all read
              </button>
            )
          }
        >
          <div className="choices">
            {inboxLoading ? (
              <Skeleton />
            ) : error ? (
              <button onClick={refetch}>
                Couldn’t load notifications. Retry
              </button>
            ) : !notifications.length ? (
              <p>You’re all caught up.</p>
            ) : (
              notifications.map((n) => (
                <button
                  key={n.id}
                  data-unread={!n.read}
                  onClick={() => {
                    if (!n.read) void markAsRead(n.id);
                    if (n.link) router.push(destination(n.link));
                    close();
                  }}
                >
                  {n.actor && <Avatar name={n.actor.name} />}
                  <span>
                    {n.message}
                    <small className="block">
                      {formatRelative(n.createdAt)}
                    </small>
                  </span>
                </button>
              ))
            )}
            {hasNextPage && (
              <button
                disabled={isFetching}
                onClick={() => void fetchNextPage()}
              >
                Older notifications
              </button>
            )}
          </div>
        </Dialog>
      )}
      <CommandPalette orgSlug={slug} />
    </div>
  );
}
