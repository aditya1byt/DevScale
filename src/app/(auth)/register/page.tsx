"use client";

import { errorMessage } from "@/lib/request";
import { destination } from "@/lib/destination";
import { useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff, Loader2, Check, ArrowRight } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}

function RegisterForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await register(name, email, password);
      toast.success(
        "Sign in to continue. New accounts can verify their email from Profile.",
      );

      const searchParams = new URLSearchParams(window.location.search);
      const redirect = searchParams.get("redirect");
      router.replace(
        "/login?redirect=" + encodeURIComponent(destination(redirect)),
      );
    } catch (err) {
      setError(errorMessage(err, "Registration failed"));
      setLoading(false);
    }
  }

  return (
    <>
      <div className="panel">
        <h1 className="text-2xl font-bold mb-1">Create your account</h1>
        <p className="text-secondary text-sm mb-8">
          Get started with DevScale for free
        </p>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              Full name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
              className="control"
              placeholder="Jane Smith"
            />
          </div>

          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              Work email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
              className="control"
              placeholder="jane@company.com"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-sm font-medium text-ink mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
                className="control pr-10"
                placeholder="8+ characters, uppercase and a number"
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-ink transition-colors"
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>

            {password.length > 0 && (
              <div className="mt-3 space-y-1.5">
                {[
                  { met: hasMinLength, text: "At least 8 characters" },
                  { met: hasUppercase, text: "One uppercase letter" },
                  { met: hasNumber, text: "One number" },
                ].map((req) => (
                  <div
                    key={req.text}
                    className="flex items-center gap-2 text-xs"
                  >
                    <div
                      className={`w-4 h-4 rounded-full flex items-center justify-center transition-colors ${
                        req.met
                          ? "bg-emerald-500/20 text-emerald-800"
                          : "bg-canvas text-secondary"
                      }`}
                    >
                      {req.met ? <Check size={12} /> : null}
                      <span className="sr-only">
                        {req.met ? "Met" : "Required"}
                      </span>
                    </div>
                    <span
                      className={`transition-colors ${req.met ? "text-ink" : "text-secondary"}`}
                    >
                      {req.text}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {error && (
            <div role="alert" className="alert">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !hasMinLength || !hasUppercase || !hasNumber}
            className="btn primary w-full"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>
      </div>

      <p className="text-center text-sm text-secondary mt-6 ">
        Already have an account?{" "}
        <Link
          href={
            "/login?redirect=" +
            encodeURIComponent(destination(params.get("redirect")))
          }
          className="text-accent hover:text-accent font-medium transition-colors"
        >
          Sign in
        </Link>
      </p>
    </>
  );
}
