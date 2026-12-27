"use client";

import { postAuth } from "@/lib/request";
import { toast } from "sonner";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from "react";
import type { UserProfile, OrgWithRole } from "@/types";

interface AuthState {
  unavailable?: boolean;
  user: UserProfile | null;
  orgs: OrgWithRole[];
  accessToken: string | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function signedOut(loading = false): AuthState {
  return { user: null, orgs: [], loading, accessToken: null };
}

const REFRESH_INTERVAL_MS = 14 * 60 * 1000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => signedOut(true));

  const generation = useRef(0);

  // A slower refresh must not replace a newer session or undo logout.
  const refreshSession = useCallback(async (): Promise<string | null> => {
    const version = ++generation.current;
    try {
      const res = await fetch("/api/auth/refresh", { method: "POST" });
      if (version !== generation.current) return null;
      if (res.status === 401) {
        setState(signedOut());
        return null;
      }
      if (!res.ok) throw Error("Session unavailable");

      const data = await res.json();

      const profileRes = await fetch("/api/user", {
        headers: { Authorization: `Bearer ${data.accessToken}` },
      });

      if (!profileRes.ok && profileRes.status !== 401)
        throw Error("Profile unavailable");
      if (profileRes.ok) {
        const profile = await profileRes.json();
        if (version !== generation.current) return null;
        setState({
          user: profile.user,
          orgs: profile.orgs,
          accessToken: data.accessToken,
          loading: false,
        });
      } else if (version === generation.current) {
        setState(signedOut());
      }

      return data.accessToken;
    } catch {
      if (version === generation.current)
        setState((prev) => ({ ...prev, loading: false, unavailable: true }));
      return null;
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem("accessToken");
    } catch {
      /* Storage can be disabled. */
    }
    const init = setTimeout(() => void refreshSession(), 0);
    return () => clearTimeout(init);
  }, [refreshSession]);

  useEffect(() => {
    const refresh = () => {
      void refreshSession();
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refreshSession]);

  useEffect(() => {
    if (!state.accessToken) return;
    const timer = setInterval(() => {
      void refreshSession();
    }, REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [state.accessToken, refreshSession]);

  const login = async (email: string, password: string) => {
    const res = await postAuth("/api/auth/login", { email, password });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed");

    generation.current++;
    setState({
      user: data.user,
      orgs: [],
      accessToken: data.accessToken,
      loading: false,
    });
    await refreshSession();
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await postAuth("/api/auth/register", { name, email, password });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Registration failed");
    if (data.mailDisabled)
      toast.info("Email is disabled in this local environment.");
  };

  const logout = async () => {
    const result = await fetch("/api/auth/logout", { method: "POST" });
    if (!result.ok) throw Error("Logout failed");
    generation.current++;
    setState(signedOut());
  };

  return (
    <AuthContext.Provider
      value={{ ...state, login, register, logout, refreshSession }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
