import { canWrite, checkPermission } from "@/lib/rbac";
import { readBody } from "@/lib/body";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { createProjectSchema } from "@/lib/validators";
import { apiError, apiSuccess, validationError } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string }> };

const DEFAULT_COLUMNS = [
  { name: "Backlog", isBacklog: true, order: 0, color: "#64748b" },
  { name: "To Do", order: 1, color: "#6366f1" },
  { name: "In Progress", order: 2, color: "#f59e0b" },
  { name: "Done", order: 3, color: "#22c55e" },
];

export async function GET(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const hasAccess = await checkPermission(userId, org.id, "GUEST");
  if (!hasAccess) return apiError("Not a member of this organization", 403);

  const projects = await prisma.project.findMany({
    where: { orgId: org.id },
    include: { _count: { select: { tasks: true } } },
    orderBy: { createdAt: "desc" },
  });

  return apiSuccess(
    projects.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      taskCount: p._count.tasks,
      createdAt: p.createdAt.toISOString(),
    })),
  );
}

export async function POST(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const canCreate = await checkPermission(userId, org.id, "MEMBER");
  if (!canCreate) return apiError("Guests cannot create projects", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const body = input ?? {};
  const parsed = createProjectSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  const project = await prisma.$transaction(async (tx) => {
    if (!(await canWrite(tx, userId, org.id, "MEMBER"))) return null;
    return tx.project.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description || null,
        orgId: org.id,
        columns: {
          create: DEFAULT_COLUMNS,
        },
      },
      include: { columns: true, _count: { select: { tasks: true } } },
    });
  });
  return project
    ? apiSuccess(project, 201)
    : apiError("Project access changed", 403);
}
