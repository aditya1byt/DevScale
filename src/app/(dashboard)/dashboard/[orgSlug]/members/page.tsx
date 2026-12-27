"use client";

import { errorMessage, request } from "@/lib/request";
import { useWorkspace } from "@/hooks/use-workspace";
import { useQueryClient } from "@tanstack/react-query";
import { useState, use } from "react";
import { Users, UserPlus, Trash2 } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { Avatar, Skeleton, Empty } from "@/app/ui";
import { Dialog } from "@/app/dialog";

export default function MembersPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = use(params);
  const { accessToken, user } = useAuth();
  const cache = useQueryClient();
  const {
    data,
    isLoading: loading,
    error: failed,
    refetch,
  } = useWorkspace(orgSlug);
  const members = data?.members ?? [];
  const orgRole = data?.role;
  const [inviteError, setInviteError] = useState("");
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("MEMBER");
  const [inviting, setInviting] = useState(false);

  const base = "/api/orgs/" + orgSlug;
  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setInviting(true);
    setInviteError("");
    try {
      await request(base + "/invites", accessToken, "POST", {
        email: inviteEmail,
        role: inviteRole,
      });
      toast.success("Invite sent to " + inviteEmail);
      setInviteEmail("");
      setShowInvite(false);
    } catch (err) {
      setInviteError(errorMessage(err, "Could not send invitation"));
    } finally {
      setInviting(false);
    }
  }
  async function manage(memberId: string, role?: string) {
    if (!role && !confirm("Remove this member?")) return;
    try {
      if (role)
        await request(base + "/members", accessToken, "PATCH", {
          memberId,
          role,
        });
      else
        await request(
          base + "/members?memberId=" + encodeURIComponent(memberId),
          accessToken,
          "DELETE",
        );
      await Promise.all([
        refetch(),
        cache.invalidateQueries({ queryKey: ["members", orgSlug] }),
        cache.invalidateQueries({ queryKey: ["orgs"] }),
      ]);
      toast.success(role ? "Role updated" : "Member removed");
    } catch (err) {
      toast.error(errorMessage(err, "Could not update membership"));
    }
  }
  const isAdmin = orgRole === "ADMIN";

  if (loading)
    return (
      <div className="page">
        <Skeleton />
      </div>
    );
  if (failed)
    return (
      <Empty title="Couldn’t load members" icon={Users}>
        <button className="btn" onClick={() => refetch()}>
          Retry
        </button>
      </Empty>
    );
  return (
    <div className="page">
      <header className="page-title">
        <div>
          <h1>Members</h1>
          <p>
            {members.length} {members.length === 1 ? "person" : "people"} in
            this workspace
          </p>
        </div>
        {isAdmin && (
          <button
            className="btn primary"
            onClick={() => {
              setInviteError("");
              setShowInvite(true);
            }}
          >
            <UserPlus size={16} />
            Invite member
          </button>
        )}
      </header>
      <div className="records">
        {members.map((m) => (
          <div className="record member" key={m.id}>
            <Avatar name={m.name} />
            <div className="record-name">
              <strong>
                {m.name}
                {m.id === user?.id ? " (you)" : ""}
              </strong>
              <span>{m.email}</span>
            </div>
            {isAdmin && user?.id !== m.id ? (
              <div className="actions">
                <select
                  aria-label={"Role for " + m.name}
                  value={m.role}
                  onChange={(e) => manage(m.id, e.target.value)}
                >
                  <option value="ADMIN">Admin</option>
                  <option value="MEMBER">Member</option>
                  <option value="GUEST">Guest</option>
                </select>
                <button
                  className="icon-button destructive"
                  aria-label={"Remove " + m.name}
                  onClick={() => manage(m.id)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ) : (
              <span className="tag capitalize">{m.role.toLowerCase()}</span>
            )}
          </div>
        ))}
      </div>
      {showInvite && (
        <Dialog title="Invite member" close={() => setShowInvite(false)}>
          <form className="form" onSubmit={handleInvite}>
            {inviteError && <p role="alert">{inviteError}</p>}
            <label>
              Email
              <input
                type="email"
                value={inviteEmail}
                required
                placeholder="teammate@company.com"
                onChange={(e) => setInviteEmail(e.target.value)}
              />
            </label>
            <label>
              Role
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
              >
                <option value="MEMBER">
                  Member · Manage tasks and projects
                </option>
                <option value="ADMIN">Admin · Full access</option>
                <option value="GUEST">Guest · View and comment</option>
              </select>
            </label>
            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => setShowInvite(false)}
              >
                Cancel
              </button>
              <button className="btn primary" disabled={inviting}>
                {inviting ? "Sending…" : "Send invitation"}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </div>
  );
}
