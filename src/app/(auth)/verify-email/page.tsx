"use client";

import { postAuth } from "@/lib/request";
import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/hooks/use-auth";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const { loading, refreshSession } = useAuth();
  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error",
  );
  const [message, setMessage] = useState(
    token ? "" : "No verification token provided",
  );
  const started = useRef<string | null>(null);

  useEffect(() => {
    if (loading || !token || started.current === token) return;
    started.current = token;
    postAuth("/api/auth/verify-email", { token })
      .then((res) => res.json())
      .then((data) => {
        if (data.error) {
          setStatus("error");
          setMessage(data.error);
        } else {
          setStatus("success");
          void refreshSession();
          setMessage(data.message);
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Something went wrong");
      });
  }, [token, loading, refreshSession]);

  return (
    <div className="panel text-center">
      {status === "loading" && (
        <>
          <Loader2 className="w-12 h-12 text-accent animate-spin mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Verifying your email...</h1>
          <p className="text-secondary text-sm">
            Hang tight, this should only take a moment.
          </p>
        </>
      )}

      {status === "success" && (
        <>
          <CheckCircle2 className="w-12 h-12 text-emerald-800 mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Email Verified!</h1>
          <p className="text-secondary text-sm mb-6">{message}</p>
          <Link href="/dashboard" className="btn primary">
            Go to Dashboard
          </Link>
        </>
      )}

      {status === "error" && (
        <>
          <XCircle className="w-12 h-12 text-red-700 mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2">Verification Failed</h1>
          <p className="text-secondary text-sm mb-6">{message}</p>
          <Link
            href="/login"
            className="inline-flex text-accent hover:text-accent font-medium text-sm"
          >
            Back to login
          </Link>
        </>
      )}
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="panel text-center">
          <Loader2 className="w-12 h-12 text-accent animate-spin mx-auto" />
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
