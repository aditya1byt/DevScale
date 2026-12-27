"use client";
import { useProjects } from "@/hooks/use-workspace";
import { CreateDialog } from "@/app/(dashboard)/create-dialog";
import { Plus, FolderKanban } from "lucide-react";
import { Empty, Skeleton } from "@/app/ui";
import { ProjectRow } from "@/app/ui";
import { Search } from "lucide-react";

import { useState, use } from "react";
import { useAuth } from "@/hooks/use-auth";
export default function ProjectsPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = use(params);

  const { orgs: teams } = useAuth();

  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const { data = [], isLoading, error, refetch } = useProjects(orgSlug);

  const visible = data.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase()),
  );
  const create = teams.some((t) => t.slug === orgSlug && t.role !== "GUEST");
  return (
    <section className="page">
      <header className="page-title">
        <h1>Projects</h1>
        {create && (
          <button className="btn primary" onClick={() => setShowCreate(true)}>
            <Plus size={17} />
            New project
          </button>
        )}
      </header>
      {data.length > 0 && (
        <label className="search mb-4">
          <Search size={16} />
          <input
            aria-label="Search projects"
            type="search"
            placeholder="Search projects"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
      )}
      {isLoading ? (
        <Skeleton />
      ) : error ? (
        <p role="alert">
          {error.message}{" "}
          <button className="text-link" onClick={() => refetch()}>
            Retry
          </button>
        </p>
      ) : visible.length ? (
        <div className="records">
          {visible.map((p) => (
            <ProjectRow key={p.id} slug={orgSlug} project={p} />
          ))}
        </div>
      ) : (
        <Empty
          icon={FolderKanban}
          title={search ? "No projects found" : "No projects yet"}
        >
          <p>
            {search
              ? "Try another name."
              : create
                ? "Create your first project to open a board."
                : "Projects will appear here when the team creates one."}
          </p>
        </Empty>
      )}
      {showCreate && (
        <CreateDialog slug={orgSlug} close={() => setShowCreate(false)} />
      )}
    </section>
  );
}
