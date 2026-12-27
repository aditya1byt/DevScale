"use client";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  Mail,
  Shield,
  Lock,
  Save,
  Loader2,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { toast } from "sonner";

import Link from "next/link";
import type { UserProfile, OrgWithRole } from "@/types";
import { Avatar } from "@/app/ui";

function updateProfile(
  accessToken: string | null,
  changes: { name: string } | { currentPassword: string; newPassword: string },
) {
  return fetch("/api/user", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(changes),
  });
}

export default function ProfilePage() {
  const { user, orgs, accessToken, refreshSession } = useAuth();

  const [name, setName] = useState(user?.name || "");
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Name must be at least 2 characters");
      return;
    }

    setSaving(true);
    try {
      const res = await updateProfile(accessToken, { name: name.trim() });

      const data = await res.json();
      if (res.ok) {
        toast.success("Name updated!");
        // refresh the session so the sidebar shows the new name
        refreshSession();
      } else {
        toast.error(data.error || "Failed to update");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();

    if (newPassword !== confirmPassword) {
      toast.error("Passwords don't match");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Password must be at least 8 characters");
      return;
    }

    setChangingPassword(true);
    try {
      const res = await updateProfile(accessToken, {
        currentPassword,
        newPassword,
      });

      const data = await res.json();
      if (res.ok) {
        toast.success("Password changed successfully");
        setCurrentPassword("");
        setNewPassword("");
        setConfirmPassword("");
        window.location.replace("/login");
      } else {
        toast.error(data.error || "Failed to change password");
      }
    } catch {
      toast.error("Something went wrong");
    } finally {
      setChangingPassword(false);
    }
  }

  if (!user) return null;

  return (
    <div className="page narrow">
      <h1 className="text-2xl font-bold mb-1">Profile</h1>
      <p className="text-sm text-secondary mb-8">
        Manage your account settings
      </p>

      <div className="panel mb-6 wrap-anywhere">
        <AccountDetails user={user} accessToken={accessToken} />

        <form onSubmit={saveName} className="space-y-3">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-secondary mb-1.5"
            >
              Display name
            </label>
            <div className="flex gap-2">
              <input
                id="name"
                autoComplete="name"
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="control"
                placeholder="Your name"
              />
              <button
                type="submit"
                disabled={saving || name.trim() === user.name}
                className="btn primary"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                Save
              </button>
            </div>
          </div>
        </form>
      </div>

      <div className="panel mb-6 wrap-anywhere">
        <div className="flex items-center gap-2 mb-4">
          <Lock className="w-4 h-4 text-secondary" />
          <h3 className="text-sm font-semibold">Change Password</h3>
        </div>

        <form onSubmit={changePassword} className="space-y-3">
          <PasswordField
            id="currentPw"
            label="Current password"
            value={currentPassword}
            onChange={setCurrentPassword}
          />
          <div className="grid sm:grid-cols-2 gap-3">
            <PasswordField
              id="newPw"
              label="New password"
              value={newPassword}
              onChange={setNewPassword}
            />
            <PasswordField
              id="confirmPw"
              label="Confirm new password"
              value={confirmPassword}
              onChange={setConfirmPassword}
            />
          </div>
          <button
            type="submit"
            disabled={
              changingPassword ||
              !currentPassword ||
              !newPassword ||
              !confirmPassword
            }
            className="btn"
          >
            {changingPassword ? "Changing..." : "Update Password"}
          </button>
        </form>
      </div>

      <Memberships orgs={orgs} />
    </div>
  );
}

function AccountDetails({
  user,
  accessToken,
}: {
  user: UserProfile;
  accessToken: string | null;
}) {
  async function resendVerification() {
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken },
      });
      const data = await res.json();
      if (res.ok) toast.success(data.message);
      else toast.error(data.error);
    } catch {
      toast.error("Could not send verification link");
    }
  }
  return (
    <div className="flex items-center gap-4 mb-6">
      <Avatar name={user.name} />
      <div>
        <h2 className="text-lg font-semibold">{user.name}</h2>
        <div className="flex items-center gap-1.5 text-sm text-secondary">
          <Mail className="w-3.5 h-3.5" />
          {user.email}
        </div>
        <div className="flex items-center gap-1.5 text-xs text-secondary mt-1">
          {user.emailVerified ? (
            <>
              <CheckCircle2 className="w-3 h-3 text-emerald-800" />
              Email verified
            </>
          ) : (
            <>
              <Shield className="w-3 h-3 text-amber-800" />
              Email not verified
              <button
                type="button"
                className="underline"
                onClick={resendVerification}
              >
                Resend link
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PasswordField({
  id,
  label,
  value,
  onChange,
}: {
  id: "currentPw" | "newPw" | "confirmPw";
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const current = id === "currentPw";
  return (
    <div>
      <label htmlFor={id} className="block text-xs text-secondary mb-1">
        {label}
      </label>
      <input
        type="password"
        id={id}
        autoComplete={current ? "current-password" : "new-password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="control"
        required
        minLength={current ? undefined : 8}
      />
    </div>
  );
}

function Memberships({ orgs }: { orgs: OrgWithRole[] }) {
  return (
    <div className="panel">
      <div className="flex items-center gap-2 mb-4">
        <Building2 className="w-4 h-4 text-secondary" />
        <h3 className="text-sm font-semibold">Your Organizations</h3>
        <span className="text-xs text-secondary ml-auto">
          {orgs.length} total
        </span>
      </div>

      {orgs.length === 0 ? (
        <p className="text-sm text-secondary">
          You haven&apos;t joined any organizations yet.
        </p>
      ) : (
        <div className="space-y-2">
          {orgs.map((org) => (
            <Link
              key={org.id}
              href={`/dashboard/${org.slug}`}
              className="flex items-center gap-3 px-3 py-2.5 rounded-lg hover:bg-canvas transition-colors group"
            >
              <div className="w-8 h-8 rounded-lg bg-canvas flex items-center justify-center text-xs font-semibold text-ink">
                {org.name[0].toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-ink group-hover:text-ink truncate">
                  {org.name}
                </div>
                <div className="text-xs text-secondary">
                  {org.role.toLowerCase()} · {org.memberCount} member
                  {org.memberCount !== 1 ? "s" : ""}
                </div>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  org.role === "ADMIN"
                    ? "bg-indigo-500/10 text-accent"
                    : org.role === "MEMBER"
                      ? "bg-emerald-500/10 text-emerald-800"
                      : "bg-canvas text-secondary"
                }`}
              >
                {org.role}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
