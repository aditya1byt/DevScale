"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog } from "../dialog";
import { useAuth } from "@/hooks/use-auth";
import { errorMessage, request } from "@/lib/request";

export function CreateDialog({
  slug,
  close,
}: {
  slug?: string;
  close: () => void;
}) {
  const { accessToken, refreshSession } = useAuth();
  const cache = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const kind = slug ? "project" : "workspace";
  return (
    <Dialog title={"New " + kind} close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const data = Object.fromEntries(new FormData(e.currentTarget));
          try {
            const result = await request<{ slug: string; id: string }>(
              slug ? "/api/orgs/" + slug + "/projects" : "/api/orgs",
              accessToken,
              "POST",
              data,
            );
            if (!slug) await refreshSession();
            await cache.invalidateQueries();
            close();
            router.push(
              slug
                ? "/dashboard/" + slug + "/projects/" + result.id
                : "/dashboard/" + result.slug,
            );
          } catch (err) {
            setError(errorMessage(err, "Unable to save"));
            setBusy(false);
          }
        }}
      >
        <label>
          Name
          <input
            required
            name="name"
            minLength={slug ? 1 : 2}
            maxLength={slug ? 80 : 60}
            placeholder={slug ? "Website redesign" : "Acme Studio"}
          />
        </label>
        <label>
          Description (optional)
          <textarea name="description" maxLength={slug ? 500 : 200} rows={3} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button className="btn" type="button" onClick={close}>
            Cancel
          </button>
          <button disabled={busy} className="btn primary">
            {busy ? "Creating…" : "Create " + kind}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
