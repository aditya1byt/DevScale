"use client";

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Dialog } from "../dialog";
import { useProjects } from "@/hooks/use-workspace";
import { useAuth } from "@/hooks/use-auth";
import {
  Search,
  LayoutDashboard,
  FolderKanban,
  ArrowRight,
  CornerDownLeft,
} from "lucide-react";

import { profileLink, workspaceLinks } from "./navigation";

interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon: React.ReactNode;
  action: () => void;
  section: string;
}

function matchesQuery(text: string, query: string): boolean {
  const candidate = text.toLowerCase();
  const search = query.toLowerCase();

  if (candidate.includes(search)) return true;

  // A shortcut such as "prj" also matches "Projects".
  let matched = 0;
  for (let i = 0; i < candidate.length && matched < search.length; i++) {
    if (candidate[i] === search[matched]) matched++;
  }
  return matched === search.length;
}

export default function CommandPalette({
  orgSlug,
}: {
  orgSlug: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  const router = useRouter();
  const { orgs } = useAuth();
  const { data: projects } = useProjects(orgSlug, open);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (open) close();
        else setOpen(true);
      }
      if (e.key === "Escape" && open && !e.defaultPrevented) {
        close();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  function close() {
    setOpen(false);
    setQuery("");
    setActiveIndex(0);
  }

  const navigate = useCallback(
    (path: string) => {
      router.push(path);
      close();
    },
    [router],
  );

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];

    if (!orgSlug) {
      orgs.forEach((org) => {
        list.push({
          id: `org-${org.id}`,
          label: org.name,
          description: `Switch to ${org.name}`,
          icon: <LayoutDashboard className="w-4 h-4" />,
          action: () => navigate(`/dashboard/${org.slug}`),
          section: "Organizations",
        });
      });
      return list;
    }

    for (const { id, label, description, icon: Icon, href } of [
      ...workspaceLinks(orgSlug),
      profileLink,
    ]) {
      list.push({
        id,
        label,
        description,
        icon: <Icon className="w-4 h-4" />,
        action: () => navigate(href),
        section: "Navigation",
      });
    }

    projects?.forEach((project) => {
      list.push({
        id: `project-${project.id}`,
        label: project.name,
        description: "Open project board",
        icon: <FolderKanban className="w-4 h-4" />,
        action: () => navigate(`/dashboard/${orgSlug}/projects/${project.id}`),
        section: "Projects",
      });
    });

    orgs
      .filter((o) => o.slug !== orgSlug)
      .forEach((org) => {
        list.push({
          id: `switch-${org.id}`,
          label: org.name,
          description: `Switch organization`,
          icon: <ArrowRight className="w-4 h-4" />,
          action: () => navigate(`/dashboard/${org.slug}`),
          section: "Switch Organization",
        });
      });

    return list;
  }, [orgSlug, orgs, projects, navigate]);

  const filtered = useMemo(() => {
    if (!query.trim()) return items;
    return items.filter(
      (item) =>
        matchesQuery(item.label, query) ||
        matchesQuery(item.description || "", query),
    );
  }, [items, query]);

  const sections = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    filtered.forEach((item) => {
      const existing = map.get(item.section) || [];
      existing.push(item);
      map.set(item.section, existing);
    });
    return Array.from(map.entries());
  }, [filtered]);

  function handleInputKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(0, Math.min(i + 1, filtered.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].action();
    }
  }

  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-index="${activeIndex}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!open) return null;

  let flatIndex = -1;

  return (
    <Dialog title="Quick search" close={close}>
      <div className="palette">
        <label className="search">
          <Search size={16} />
          <input
            aria-label="Search projects and pages"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search projects and pages"
          />
        </label>
        <div className="choices" ref={listRef}>
          {!filtered.length && (
            <p role="status">No matches. Try a different name.</p>
          )}
          {sections.map(([section, items]) => (
            <section key={section}>
              <h3>{section}</h3>
              {items.map((item) => {
                const i = ++flatIndex;
                return (
                  <button
                    key={item.id}
                    data-index={i}
                    onClick={item.action}
                    onMouseEnter={() => setActiveIndex(i)}
                    aria-current={activeIndex === i}
                  >
                    {item.icon}
                    {item.label}
                    {activeIndex === i && (
                      <CornerDownLeft size={16} className="ml-auto" />
                    )}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
