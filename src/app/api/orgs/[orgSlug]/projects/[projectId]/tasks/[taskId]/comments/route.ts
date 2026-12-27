import { readBody } from "@/lib/body";
import { feedPage } from "@/lib/feed";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkPermission } from "@/lib/rbac";
import { createCommentSchema } from "@/lib/validators";
import {
  apiError,
  apiSuccess,
  serverError,
  validationError,
} from "@/lib/api-response";

type Params = {
  params: Promise<{ orgSlug: string; projectId: string; taskId: string }>;
};

export async function GET(req: NextRequest, { params }: Params) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { orgSlug, projectId, taskId } = await params;
    const org = await prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return apiError("Organization not found", 404);

    const isMember = await checkPermission(userId, org.id, "GUEST");
    if (!isMember) return apiError("Access denied", 403);

    const comments = await prisma.comment.findMany({
      where: { taskId, task: { projectId, project: { orgId: org.id } } },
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

    return apiSuccess(comments);
  } catch {
    return serverError("GET comments error");
  }
}

export async function POST(req: NextRequest, { params }: Params) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { orgSlug, projectId, taskId } = await params;
    const org = await prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return apiError("Organization not found", 404);

    const canComment = await checkPermission(userId, org.id, "GUEST");
    if (!canComment) return apiError("Access denied", 403);

    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const parsed = createCommentSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    const saved = await prisma.$transaction(
      async (tx) => {
        const task = await tx.task.findFirst({
          where: {
            id: taskId,
            projectId,
            project: { orgId: org.id, org: { members: { some: { userId } } } },
          },
        });
        if (!task) return null;
        const comment = await tx.comment.create({
          data: { content: parsed.data.content, userId, taskId },
          include: { user: { select: { id: true, name: true, avatar: true } } },
        });
        await tx.activityLog.create({
          data: {
            action: "COMMENT_ADDED",
            details: "Commented on " + task.title,
            userId,
            projectId,
            taskId,
          },
        });
        const recipients = await tx.orgMembership.findMany({
          where: {
            orgId: org.id,
            userId: { not: userId },
            user: {
              OR: [
                { id: task.assigneeId ?? "" },
                { comments: { some: { taskId } } },
              ],
            },
          },
          select: { userId: true },
        });
        if (recipients.length)
          await tx.notification.createMany({
            data: recipients.map((r) => ({
              type: "COMMENT_ADDED",
              taskId,
              message: comment.user.name + " commented on " + task.title,
              link:
                "/dashboard/" +
                orgSlug +
                "/projects/" +
                projectId +
                "?task=" +
                taskId,
              userId: r.userId,
              actorId: userId,
            })),
          });
        return { comment, recipients };
      },
      { isolationLevel: "Serializable" },
    );
    if (!saved) return apiError("Unknown task", 404);
    signal("project:" + projectId, "comments");
    saved.recipients.forEach((r) => signal("user:" + r.userId));
    return apiSuccess(saved.comment, 201);
  } catch {
    return serverError("POST comment error");
  }
}
