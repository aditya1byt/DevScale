"use client";

import { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { XCircle, Loader2, UserPlus, LogIn } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

interface InviteDetails {
  id: string;
  email: string;
  role: string;
  orgName: string;
  orgId: string;
  expiresAt: string;
}

function InviteContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const token = searchParams.get("token");
  const {
    accessToken,
    user,
    loading: authLoading,
    refreshSession,
    logout,
  } = useAuth();

  const [loading, setLoading] = useState(!!token);
  const [details, setDetails] = useState<InviteDetails | null>(null);
  const [error, setError] = useState(
    token ? "" : "No invitation token provided.",
  );
  const [accepting, setAccepting] = useState(false);
  const isLoggedIn = !!accessToken;
  const currentUserEmail = user?.email;

  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch(`/api/invite?token=${encodeURIComponent(token ?? "")}`)
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data.error) {
          setError(data.error);
        } else {
          setDetails(data);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError("Network error. Please try again.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  async function handleAccept() {
    if (!token || !accessToken) return;
    setAccepting(true);

    try {
      const res = await fetch("/api/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({ token }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Failed to accept invitation");
        setAccepting(false);
        return;
      }

      toast.success(`Successfully joined ${details?.orgName || "workspace"}!`);
      await refreshSession();
      router.replace(`/dashboard/${data.slug}`);
    } catch {
      setError("Something went wrong. Please try again.");
      setAccepting(false);
    }
  }

  if (loading || authLoading) {
    return (
      <div className="panel text-center">
        <Loader2 className="w-12 h-12 text-accent animate-spin mx-auto mb-4" />
        <h1 className="text-xl font-bold mb-2">Verifying invitation...</h1>
        <p className="text-secondary text-sm">
          Validating workspace credentials.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="panel text-center">
        <XCircle className="w-12 h-12 text-red-700 mx-auto mb-4" />
        <h1 className="text-xl font-bold mb-2">Invitation Error</h1>
        <p className="text-secondary text-sm mb-6">{error}</p>
        <Link
          href="/login"
          className="inline-flex text-accent hover:text-accent font-medium text-sm"
        >
          Back to login
        </Link>
      </div>
    );
  }

  if (!details) return null;

  return (
    <div className="panel">
      <div className="text-center mb-6">
        <div className="symbol mx-auto mb-4">
          <UserPlus className="w-6 h-6 text-accent" />
        </div>
        <h1 className="text-2xl font-bold">Workspace Invitation</h1>
        <p className="text-secondary text-sm mt-1">
          You have been invited to join{" "}
          <strong className="text-ink">{details.orgName}</strong>
        </p>
      </div>

      <div className="bg-canvas border border-line rounded-lg p-4 mb-6 space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-secondary">Workspace</span>
          <span className="font-medium text-ink">{details.orgName}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-secondary">Role</span>
          <span className="font-medium text-accent capitalize">
            {details.role.toLowerCase()}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-secondary">Invited Email</span>
          <span className="font-medium text-ink">{details.email}</span>
        </div>
      </div>

      {isLoggedIn ? (
        <div className="space-y-4">
          {currentUserEmail &&
            currentUserEmail.toLowerCase() !== details.email.toLowerCase() && (
              <div className="text-xs text-amber-800 bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
                Warning: You are currently logged in as{" "}
                <strong className="text-ink">{currentUserEmail}</strong>, but
                this invitation was sent to{" "}
                <strong className="text-ink">{details.email}</strong>.
              </div>
            )}

          {!user?.emailVerified && (
            <p>
              Verify your address before joining.{" "}
              <Link className="text-accent" href="/dashboard/profile">
                Send a new link from Profile
              </Link>
              , then reopen this invitation.
            </p>
          )}
          <button
            onClick={handleAccept}
            disabled={
              accepting ||
              !user?.emailVerified ||
              currentUserEmail?.toLowerCase() !== details.email.toLowerCase()
            }
            className="btn primary w-full"
          >
            {accepting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Joining Workspace...
              </>
            ) : (
              "Accept Invitation & Join"
            )}
          </button>

          <p className="text-center text-xs text-secondary">
            Logged in as {currentUserEmail}. Not you?{" "}
            <button
              onClick={async () => {
                try {
                  await logout();
                  toast.success("Signed out successfully");
                } catch {
                  toast.error("Could not sign out. Try again.");
                }
              }}
              className="text-accent hover:underline"
            >
              Sign Out
            </button>
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-sm text-secondary text-center mb-4">
            Please log in or sign up to accept this invitation.
          </div>
          <Link
            href={`/login?redirect=/invite?token=${encodeURIComponent(token ?? "")}`}
            className="btn primary w-full"
          >
            <LogIn className="w-4 h-4" />
            Log In to Accept
          </Link>
          <Link
            href={`/register?redirect=/invite?token=${encodeURIComponent(token ?? "")}`}
            className="btn w-full"
          >
            Create an Account
          </Link>
        </div>
      )}
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense
      fallback={
        <div className="panel text-center">
          <Loader2 className="w-12 h-12 text-accent animate-spin mx-auto" />
        </div>
      }
    >
      <InviteContent />
    </Suspense>
  );
}
