import type { Prisma } from "@prisma/client";
import { canWrite, checkPermission } from "@/lib/rbac";
import { readBody } from "@/lib/body";
import { z } from "zod";
import { insertAt } from "@/lib/order";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string; projectId: string }> };

const columnSchema = z.object({
  name: z.string().trim().min(1).max(60),
  color: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
});
const updateColumnSchema = columnSchema
  .partial()
  .extend({
    columnId: z.string().min(1),
    order: z.number().int().nonnegative().optional(),
  })
  .strict();

async function lockProjectForEdit(
  tx: Prisma.TransactionClient,
  userId: string,
  orgId: string,
  projectId: string,
  role: "MEMBER" | "ADMIN" = "MEMBER",
) {
  if (!(await canWrite(tx, userId, orgId, role))) return false;
  // Serialize column edits without advancing the version on a rejected edit.
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM "Project"
    WHERE id = ${projectId} AND "orgId" = ${orgId} FOR UPDATE`;
  return rows.length === 1;
}

async function recordChange(
  tx: Prisma.TransactionClient,
  projectId: string,
  userId: string,
  action: "COLUMN_CREATED" | "COLUMN_UPDATED" | "COLUMN_DELETED",
  details: string,
) {
  await tx.project.update({
    where: { id: projectId },
    data: {
      version: { increment: 1 },
      activities: { create: { userId, action, details } },
    },
  });
}

export async function POST(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug, projectId } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const canEdit = await checkPermission(userId, org.id, "MEMBER");
  if (!canEdit) return apiError("Guests cannot add columns", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const parsed = columnSchema.safeParse(input);
  if (!parsed.success)
    return apiError("Enter a column name and a valid color", 422);
  const column = await prisma.$transaction(async (tx) => {
    if (!(await lockProjectForEdit(tx, userId, org.id, projectId))) return null;
    const last = await tx.column.aggregate({
      where: { projectId },
      _max: { order: true },
    });
    const isBacklog = parsed.data.name.toLowerCase() === "backlog";
    if (
      isBacklog &&
      (await tx.column.findFirst({ where: { projectId, isBacklog: true } }))
    )
      return "duplicate";
    const created = await tx.column.create({
      data: {
        ...parsed.data,
        projectId,
        isBacklog,
        order: (last._max.order ?? -1) + 1,
      },
    });
    await recordChange(
      tx,
      projectId,
      userId,
      "COLUMN_CREATED",
      "created column " + created.name,
    );
    return created;
  });
  if (column === "duplicate") return apiError("A backlog already exists", 409);
  if (!column) return apiError("Unknown project", 404);
  signal("project:" + projectId);
  return apiSuccess(column, 201);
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
  if (!canEdit) return apiError("Guests cannot edit columns", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const parsed = updateColumnSchema.safeParse(input);
  if (!parsed.success) return apiError("Invalid column", 422);
  const { columnId, order, ...fields } = parsed.data;
  const column = await prisma.$transaction(async (tx) => {
    if (!(await lockProjectForEdit(tx, userId, org.id, projectId))) return null;
    const columns = await tx.column.findMany({
      where: { projectId },
      orderBy: [{ order: "asc" }, { id: "asc" }],
    });
    const previous = columns.find((c) => c.id === columnId);
    if (!previous) return null;
    if (fields.name?.toLowerCase() === "backlog" && !previous.isBacklog) {
      if (columns.some((c) => c.isBacklog)) return "duplicate";
      Object.assign(fields, { isBacklog: true });
    }
    if (order !== undefined) {
      if (order >= columns.length) return null;
      const ids = insertAt(
        columns.map((c) => c.id),
        columnId,
        order,
      );
      await tx.$executeRaw`UPDATE "Column" c SET "order"=r.pos-1 FROM unnest(${ids}::text[]) WITH ORDINALITY AS r(id,pos) WHERE c.id=r.id AND c."projectId"=${projectId}`;
    }
    const updated = await tx.column.update({
      where: { id: columnId, projectId },
      data: fields,
    });
    await recordChange(
      tx,
      projectId,
      userId,
      "COLUMN_UPDATED",
      `updated column ${previous.name} #${previous.order + 1} to ${updated.name} #${updated.order + 1}` +
        (updated.color !== previous.color ? " (color changed)" : ""),
    );
    return updated;
  });
  if (column === "duplicate") return apiError("A backlog already exists", 409);
  if (!column) return apiError("Unknown column or position", 404);
  signal("project:" + projectId);
  return apiSuccess(column);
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
  if (!isAdmin) return apiError("Only admins can delete columns", 403);

  const { searchParams } = new URL(req.url);
  const columnId = searchParams.get("columnId");
  if (!columnId) return apiError("columnId is required", 400);

  const removed = await prisma.$transaction(async (tx) => {
    if (!(await lockProjectForEdit(tx, userId, org.id, projectId, "ADMIN")))
      return false;
    const previous = await tx.column.findFirst({
      where: { id: columnId, projectId },
      select: { name: true },
    });
    if (!previous) return false;
    const deleted = await tx.column.deleteMany({
      where: { id: columnId, projectId, tasks: { none: {} } },
    });
    if (!deleted.count) return false;
    await recordChange(
      tx,
      projectId,
      userId,
      "COLUMN_DELETED",
      "deleted empty column " + previous.name,
    );
    return true;
  });
  if (!removed)
    return apiError(
      "Choose an empty column. Move its tasks before deleting it.",
      409,
    );
  signal("project:" + projectId);
  return apiSuccess({ message: "Column deleted" });
}
