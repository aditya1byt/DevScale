import { useQuery } from "@tanstack/react-query";
import { useAuth } from "./use-auth";
import { request } from "@/lib/request";
import type { OrgDetails, ProjectSummary } from "@/types";
export function useWorkspace(slug: string) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: ["org", slug],
    enabled: !!accessToken,
    queryFn: ({ signal }) =>
      request<OrgDetails>(
        "/api/orgs/" + slug,
        accessToken,
        "GET",
        undefined,
        signal,
      ),
  });
}
export function useProjects(slug: string | null, enabled = true) {
  const { accessToken } = useAuth();
  return useQuery({
    queryKey: ["projects", slug],
    enabled: !!slug && !!accessToken && enabled,
    queryFn: ({ signal }) =>
      request<ProjectSummary[]>(
        "/api/orgs/" + slug + "/projects",
        accessToken,
        "GET",
        undefined,
        signal,
      ),
  });
}
