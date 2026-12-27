"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider, useAuth } from "@/hooks/use-auth";
import { Toaster } from "sonner";

function Cache({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30 * 1000, // 30 seconds
            refetchOnWindowFocus: false,
          },
        },
      }),
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function PerAccount({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return <Cache key={user?.id ?? "public"}>{children}</Cache>;
}
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <PerAccount>{children}</PerAccount>
      <Toaster
        position="bottom-right"
        theme="light"
        toastOptions={{ className: "notice" }}
        closeButton
      />
    </AuthProvider>
  );
}
