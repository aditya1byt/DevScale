import type { Role } from "@prisma/client";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
  emailVerified: boolean;
}

export interface OrgWithRole {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  logo: string | null;
  role: Role;
  memberCount: number;
}

export interface OrgDetails {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  role: string;
  memberCount: number;
  projectCount: number;
  members: Array<{
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    role: string;
  }>;
}

export interface ProjectSummary {
  id: string;
  name: string;
  description: string | null;
  taskCount: number;
  createdAt: string;
}
