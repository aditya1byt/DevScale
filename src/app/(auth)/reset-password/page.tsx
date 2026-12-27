"use client";

import { postAuth } from "@/lib/request";
import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { Loader2, CheckCircle2, Eye, EyeOff } from "lucide-react";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [resetDone, setResetDone] = useState(false);

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await postAuth("/api/auth/reset-password", { email });
      if (res.ok) setSent(true);
      else {
        const data = await res.json();
        setError(data.error || "Something went wrong");
      }
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await postAuth("/api/auth/reset-password", {
        token,
        password,
      });
      const data = await res.json();
      if (res.ok) setResetDone(true);
      else setError(data.error || "Something went wrong");
    } catch {
      setError("Network error");
    }
    setLoading(false);
  }

  if (token) {
    if (resetDone) {
      return (
        <div className="panel text-center">
          <CheckCircle2 className="w-12 h-12 text-emerald-800 mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Password Reset!</h1>
          <p className="text-secondary text-sm mb-6">
            Your password has been updated successfully.
          </p>
          <Link href="/login" className="btn primary">
            Sign in
          </Link>
        </div>
      );
    }

    return (
      <div className="panel">
        <h1 className="text-2xl font-bold mb-1">Set new password</h1>
        <p className="text-secondary text-sm mb-8">
          Enter your new password below
        </p>

        <form onSubmit={handleResetPassword} className="space-y-5">
          <div>
            <label
              htmlFor="new-password"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              New password
            </label>
            <div className="relative">
              <input
                id="new-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
                className="control pr-10"
                placeholder="8+ characters, uppercase and a number"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-ink"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || password.length < 8}
            className="btn primary w-full"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            Reset Password
          </button>
        </form>
      </div>
    );
  }

  if (sent) {
    return (
      <div className="panel text-center">
        <CheckCircle2 className="w-12 h-12 text-emerald-800 mx-auto mb-4" />
        <h1 className="text-xl font-bold mb-2">Check your email</h1>
        <p className="text-secondary text-sm">
          If an account exists for <strong className="text-ink">{email}</strong>
          , we&apos;ve sent a password reset link.
        </p>
      </div>
    );
  }

  return (
    <div className="panel">
      <h1 className="text-2xl font-bold mb-1">Reset password</h1>
      <p className="text-secondary text-sm mb-8">
        Enter your email and we&apos;ll send a reset link
      </p>

      <form onSubmit={handleRequestReset} className="space-y-5">
        <div>
          <label
            htmlFor="reset-email"
            className="block text-sm font-medium text-ink mb-1.5"
          >
            Email
          </label>
          <input
            id="reset-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="control"
            placeholder="you@company.com"
          />
        </div>

        {error && (
          <div role="alert" className="alert">
            {error}
          </div>
        )}

        <button type="submit" disabled={loading} className="btn primary w-full">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
          Send Reset Link
        </button>
      </form>

      <p className="text-center text-sm text-secondary mt-6">
        <Link href="/login" className="text-accent hover:text-accent">
          Back to login
        </Link>
      </p>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="panel text-center">
          <Loader2 className="w-12 h-12 text-accent animate-spin mx-auto" />
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
