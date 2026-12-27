"use client";
import { request } from "@/lib/request";
import { CreateDialog } from "@/app/(dashboard)/create-dialog";
import { Plus, FolderKanban } from "lucide-react";
import { Empty, Skeleton } from "@/app/ui";
import Link from "next/link";
import { ChevronRight, Building2 } from "lucide-react";

import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";

interface Org {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: string;
  memberCount: number;
  projectCount: number;
}

export default function DashboardHome() {
  const { accessToken } = useAuth();

  const [showCreate, setShowCreate] = useState(false);
  const {
    data = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["orgs"],
    queryFn: ({ signal }) =>
      request<Org[]>("/api/orgs", accessToken, "GET", undefined, signal),
  });
  return (
    <section className="page">
      <header className="page-title">
        <div>
          <h1>Workspaces</h1>
          <p>Choose a workspace to open its projects.</p>
        </div>
        <button className="btn primary" onClick={() => setShowCreate(true)}>
          <Plus size={17} />
          New workspace
        </button>
      </header>
      {isLoading ? (
        <Skeleton />
      ) : error ? (
        <p role="alert">
          {error.message}{" "}
          <button className="text-link" onClick={() => refetch()}>
            Retry
          </button>
        </p>
      ) : data.length ? (
        <div className="records">
          {data.map((o) => (
            <Link key={o.id} className="record" href={"/dashboard/" + o.slug}>
              <span className="symbol">
                <Building2 size={20} />
              </span>
              <span className="record-name">
                <strong>{o.name}</strong>
                {o.description && <span>{o.description}</span>}
                <small>
                  {o.memberCount} {o.memberCount === 1 ? "member" : "members"} ·{" "}
                  {o.projectCount}{" "}
                  {o.projectCount === 1 ? "project" : "projects"}
                </small>
              </span>
              <span className="tag capitalize">{o.role.toLowerCase()}</span>
              <ChevronRight size={16} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty icon={FolderKanban} title="Create your first workspace">
          <p>
            Start with a workspace for your team, then add projects and invite
            people.
          </p>
        </Empty>
      )}
      {showCreate && <CreateDialog close={() => setShowCreate(false)} />}
    </section>
  );
}
