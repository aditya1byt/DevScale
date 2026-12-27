import type { Role, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

const ROLE_HIERARCHY: Record<Role, number> = {
  ADMIN: 3,
  MEMBER: 2,
  GUEST: 1,
};

export async function getUserRole(
  userId: string,
  orgId: string,
): Promise<Role | null> {
  const membership = await prisma.orgMembership.findUnique({
    where: { userId_orgId: { userId, orgId } },
  });
  return membership?.role ?? null;
}

export async function checkPermission(
  userId: string,
  orgId: string,
  requiredRole: Role,
): Promise<boolean> {
  const userRole = await getUserRole(userId, orgId);
  if (!userRole) return false;
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[requiredRole];
}

// Keep this membership stable until the protected write commits.
// Role changes and removals need an exclusive lock on the same row.
export async function canWrite(
  tx: Prisma.TransactionClient,
  userId: string,
  orgId: string,
  minimum: Role,
) {
  const [membership] = await tx.$queryRaw<{ role: Role }[]>`
    SELECT role FROM "OrgMembership"
    WHERE "orgId"=${orgId} AND "userId"=${userId} FOR SHARE`;
  return (
    !!membership && ROLE_HIERARCHY[membership.role] >= ROLE_HIERARCHY[minimum]
  );
}
