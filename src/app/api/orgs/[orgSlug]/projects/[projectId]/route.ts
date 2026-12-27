import { canWrite, checkPermission, getUserRole } from "@/lib/rbac";
import { readBody } from "@/lib/body";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { createProjectSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string; projectId: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug, projectId } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const hasAccess = await getUserRole(userId, org.id);
  if (!hasAccess) return apiError("Access denied", 403);

  // A deep link or global filter can request all compact summaries.
  const full = req.nextUrl.searchParams.get("all") === "1";
  const project = await prisma.$transaction(
    (tx) =>
      tx.project.findFirst({
        where: { id: projectId, orgId: org.id },
        include: {
          columns: {
            orderBy: [{ order: "asc" }, { id: "asc" }],
            include: {
              _count: { select: { tasks: true } },
              tasks: {
                take: full ? undefined : 50,
                orderBy: [{ order: "asc" }, { id: "asc" }],
                select: {
                  id: true,
                  title: true,
                  priority: true,
                  labels: true,
                  dueDate: true,
                  columnId: true,
                  updatedAt: true,
                  assignee: { select: { id: true, name: true } },
                },
              },
            },
          },
        },
      }),
    { isolationLevel: "RepeatableRead" },
  );

  if (!project) return apiError("Project not found", 404);

  return apiSuccess({
    role: hasAccess,
    version: project.version,
    id: project.id,
    name: project.name,
    description: project.description,
    columns: project.columns.map((col) => ({
      id: col.id,
      name: col.name,
      isBacklog: col.isBacklog,
      total: col._count.tasks,
      color: col.color,
      tasks: col.tasks.map((t) => ({
        id: t.id,
        title: t.title,
        updatedAt: t.updatedAt,
        priority: t.priority,
        labels: t.labels,
        dueDate: t.dueDate?.toISOString() ?? null,
        columnId: t.columnId,
        assignee: t.assignee,
      })),
    })),
  });
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug, projectId } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const canEdit = await checkPermission(userId, org.id, "MEMBER");
  if (!canEdit) return apiError("Guests cannot edit projects", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const parsed = createProjectSchema.partial().strict().safeParse(input);
  if (!parsed.success) return apiError("Invalid project fields", 422);
  const body = parsed.data;
  const updated = await prisma.$transaction(async (tx) => {
    if (!(await canWrite(tx, userId, org.id, "MEMBER"))) return [];
    return tx.project.updateManyAndReturn({
      where: { id: projectId, orgId: org.id },
      data: {
        name: body.name,
        description: body.description,
      },
    });
  });
  if (!updated.length) return apiError("Project not found", 404);
  signal("project:" + projectId);
  return apiSuccess(updated[0]);
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug, projectId } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const isAdmin = await checkPermission(userId, org.id, "ADMIN");
  if (!isAdmin) return apiError("Only admins can delete projects", 403);

  const removed = await prisma.$transaction(async (tx) => {
    if (!(await canWrite(tx, userId, org.id, "ADMIN"))) return { count: 0 };
    const result = await tx.project.deleteMany({
      where: {
        id: projectId,
        orgId: org.id,
        org: { members: { some: { userId, role: "ADMIN" } } },
      },
    });
    if (result.count)
      await tx.notification.deleteMany({
        where: {
          taskId: null,
          link: {
            startsWith:
              "/dashboard/" + orgSlug + "/projects/" + projectId + "?",
          },
        },
      });
    return result;
  });
  if (!removed.count) return apiError("Project not found", 404);
  signal("project:" + projectId);
  return apiSuccess({ message: "Project deleted" });
}
