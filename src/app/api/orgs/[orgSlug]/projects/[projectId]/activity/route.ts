import { feedPage } from "@/lib/feed";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPermission } from "@/lib/rbac";
import { apiError, apiSuccess, serverError } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string; projectId: string }> };

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { orgSlug, projectId } = await params;
    const org = await prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return apiError("Organization not found", 404);

    const isMember = await checkPermission(userId, org.id, "GUEST");
    if (!isMember) return apiError("Access denied", 403);

    const activity = await prisma.activityLog.findMany({
      where: { projectId, project: { orgId: org.id } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...feedPage(req),
      include: {
        user: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
      },
    });

    return apiSuccess(activity);
  } catch {
    return serverError("GET project activity error");
  }
}
