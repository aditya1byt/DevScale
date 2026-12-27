import {
  LayoutDashboard,
  FolderKanban,
  Users,
  Settings,
  User,
} from "lucide-react";

export const profileLink = {
  id: "nav-profile",
  label: "Profile",
  description: "Your profile settings",
  icon: User,
  href: "/dashboard/profile",
};

export function workspaceLinks(orgSlug: string) {
  return [
    {
      id: "nav-overview",
      label: "Overview",
      description: "Organization dashboard",
      icon: LayoutDashboard,
      href: `/dashboard/${orgSlug}`,
    },
    {
      id: "nav-projects",
      label: "Projects",
      description: "All projects",
      icon: FolderKanban,
      href: `/dashboard/${orgSlug}/projects`,
    },
    {
      id: "nav-members",
      label: "Members",
      description: "Team members & invites",
      icon: Users,
      href: `/dashboard/${orgSlug}/members`,
    },
    {
      id: "nav-settings",
      label: "Settings",
      description: "Organization settings",
      icon: Settings,
      href: `/dashboard/${orgSlug}/settings`,
    },
  ];
}
