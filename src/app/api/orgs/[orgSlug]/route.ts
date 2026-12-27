import { canWrite, checkPermission } from "@/lib/rbac";
import { readBody } from "@/lib/body";
import { createOrgSchema } from "@/lib/validators";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug, members: { some: { userId } } },
    include: {
      members: {
        include: {
          user: { select: { id: true, name: true, email: true, avatar: true } },
        },
      },
      _count: { select: { projects: true, members: true } },
    },
  });

  if (!org) return apiError("Organization not found", 404);

  const membership = org.members.find((m) => m.userId === userId);
  if (!membership) return apiError("Not a member of this organization", 403);

  return apiSuccess({
    id: org.id,
    name: org.name,
    slug: org.slug,
    description: org.description,
    logo: org.logo,
    role: membership.role,
    memberCount: org._count.members,
    projectCount: org._count.projects,
    members: org.members.map((m) => ({
      id: m.user.id,
      name: m.user.name,
      email: m.user.email,
      avatar: m.user.avatar,
      role: m.role,
      joinedAt: m.createdAt,
    })),
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const isAdmin = await checkPermission(userId, org.id, "ADMIN");
  if (!isAdmin)
    return apiError("Only admins can update organization settings", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const parsed = createOrgSchema.partial().strict().safeParse(input);
  if (!parsed.success) return apiError("Invalid workspace fields", 422);
  const body = parsed.data;
  const updated = await prisma.$transaction(async (tx) => {
    if (!(await canWrite(tx, userId, org.id, "ADMIN"))) return null;
    return tx.organization.update({ where: { id: org.id }, data: body });
  });
  return updated
    ? apiSuccess(updated)
    : apiError("Administrator access required", 403);
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const isAdmin = await checkPermission(userId, org.id, "ADMIN");
  if (!isAdmin) return apiError("Only admins can delete the organization", 403);

  const removed = await prisma.$transaction(async (tx) => {
    if (!(await canWrite(tx, userId, org.id, "ADMIN"))) return false;
    await tx.notification.deleteMany({
      where: {
        taskId: null,
        link: { startsWith: "/dashboard/" + orgSlug + "/" },
      },
    });
    await tx.organization.delete({
      where: { id: org.id, members: { some: { userId, role: "ADMIN" } } },
    });
    return true;
  });
  if (!removed) return apiError("Administrator access required", 403);
  return apiSuccess({ message: "Organization deleted" });
}
