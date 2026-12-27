"use client";

import { use } from "react";
import { useWorkspace, useProjects } from "@/hooks/use-workspace";
import { Skeleton, ProjectRow, Empty, Avatar } from "@/app/ui";
import Link from "next/link";
import { FolderKanban, Users, Activity, ArrowRight } from "lucide-react";

export default function OrgDashboard({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = use(params);

  const team = useWorkspace(orgSlug);
  const list = useProjects(orgSlug);
  const org = team.data;
  const projects = list.data;
  if (team.isLoading || list.isLoading)
    return (
      <div className="page">
        <Skeleton />
      </div>
    );
  if (!org || !projects || team.error || list.error)
    return (
      <Empty icon={FolderKanban} title="Couldn’t open workspace">
        <button
          className="btn"
          onClick={() => {
            void team.refetch();
            void list.refetch();
          }}
        >
          Retry
        </button>
      </Empty>
    );
  const path = "/dashboard/" + orgSlug;
  return (
    <section className="page">
      <header className="page-title">
        <div>
          <h1>{org.name}</h1>
          {org.description && <p>{org.description}</p>}
        </div>
      </header>
      <dl className="stats">
        <div>
          <dt>
            <FolderKanban size={17} />
            Projects
          </dt>
          <dd>{org.projectCount}</dd>
        </div>
        <div>
          <dt>
            <Users size={17} />
            Members
          </dt>
          <dd>{org.memberCount}</dd>
        </div>
        <div>
          <dt>
            <Activity size={17} />
            Tasks
          </dt>
          <dd>{projects.reduce((sum, p) => sum + p.taskCount, 0)}</dd>
        </div>
      </dl>
      <div className="section-title">
        <h2>Recent projects</h2>
        <Link className="text-link" href={path + "/projects"}>
          All projects <ArrowRight size={15} />
        </Link>
      </div>
      {projects.length ? (
        <div className="records">
          {projects.slice(0, 5).map((p) => (
            <ProjectRow project={p} slug={orgSlug} key={p.id} />
          ))}
        </div>
      ) : (
        <Empty icon={FolderKanban} title="No projects yet">
          <Link href={path + "/projects"} className="btn primary">
            Go to projects
          </Link>
        </Empty>
      )}
      <div className="section-title">
        <h2>Team</h2>
        <Link className="text-link" href={path + "/members"}>
          View members <ArrowRight size={15} />
        </Link>
      </div>
      <div className="records">
        {org.members.slice(0, 8).map((m) => (
          <div className="record" key={m.id}>
            <Avatar name={m.name} />
            <strong className="flex-1">{m.name}</strong>
            <span className="tag capitalize">{m.role.toLowerCase()}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
