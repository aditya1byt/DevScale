"use client";

import { errorMessage, request } from "@/lib/request";
import { useWorkspace } from "@/hooks/use-workspace";
import { useState, use } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { Skeleton } from "@/app/ui";

export default function OrgSettingsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = use(params);
  const router = useRouter();
  const cache = useQueryClient();
  const { accessToken, refreshSession } = useAuth();
  const { data: org, isLoading: loading, refetch } = useWorkspace(orgSlug);
  const [saving, setSaving] = useState(false);
  const orgRole = org?.role;
  const base = "/api/orgs/" + orgSlug;
  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);

    try {
      await request(
        base,
        accessToken,
        "PATCH",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      await Promise.all([
        refetch(),
        refreshSession(),
        cache.invalidateQueries({ queryKey: ["orgs"] }),
      ]);
      toast.success("Workspace settings saved");
    } catch (err) {
      toast.error(errorMessage(err, "Could not save settings"));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (
      !confirm(
        "Are you sure you want to delete this organization? This cannot be undone.",
      )
    )
      return;
    if (!accessToken) return;

    try {
      await request(base, accessToken, "DELETE");
      await refreshSession();
      void cache.invalidateQueries({ queryKey: ["orgs"] });
      cache.removeQueries({ queryKey: ["org", orgSlug] });
      router.push("/dashboard");
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete workspace"));
    }
  }
  if (loading)
    return (
      <div className="page">
        <Skeleton />
      </div>
    );
  if (!orgRole)
    return (
      <div className="page" role="alert">
        Couldn’t load settings.{" "}
        <button className="text-link" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  const isAdmin = orgRole === "ADMIN";
  return (
    <div className="page narrow">
      <header className="page-title">
        <h1>Workspace settings</h1>
      </header>
      <form onSubmit={handleSave} className="panel form">
        <label>
          Workspace name
          <input
            required
            minLength={2}
            maxLength={60}
            disabled={!isAdmin}
            name="name"
            defaultValue={org?.name}
          />
        </label>
        <label>
          Description
          <textarea
            rows={4}
            maxLength={200}
            disabled={!isAdmin}
            name="description"
            defaultValue={org?.description ?? ""}
          />
        </label>
        {isAdmin ? (
          <button className="btn primary" disabled={saving}>
            {saving ? "Saving…" : "Save changes"}
          </button>
        ) : (
          <p>Only admins can change these settings.</p>
        )}
      </form>
      {isAdmin && (
        <section className="panel mt-6">
          <h2>Delete workspace</h2>
          <p className="mb-4 mt-2">
            All projects, tasks and comments will be permanently removed.
          </p>
          <button className="btn danger" onClick={handleDelete}>
            <Trash2 size={16} />
            Delete workspace
          </button>
        </section>
      )}
    </div>
  );
}
