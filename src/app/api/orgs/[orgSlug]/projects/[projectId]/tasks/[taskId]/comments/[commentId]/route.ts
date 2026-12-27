import { readBody } from "@/lib/body";
import { Prisma } from "@prisma/client";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { canWrite, checkPermission } from "@/lib/rbac";
import { updateCommentSchema } from "@/lib/validators";
import {
  apiError,
  apiSuccess,
  serverError,
  validationError,
} from "@/lib/api-response";

type Params = {
  params: Promise<{
    orgSlug: string;
    projectId: string;
    taskId: string;
    commentId: string;
  }>;
};

function commentScope({
  orgId,
  projectId,
  taskId,
  commentId,
  userId,
}: {
  orgId: string;
  projectId: string;
  taskId: string;
  commentId: string;
  userId: string;
}) {
  return {
    id: commentId,
    taskId,
    task: {
      projectId,
      project: { orgId, org: { members: { some: { userId } } } },
    },
  };
}

function commentError(error: unknown, method: "PATCH" | "DELETE") {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  )
    return apiError("Comment changed. Reload before continuing.", 409);
  return serverError(method + " comment error");
}

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { orgSlug, projectId, taskId, commentId } = await params;
    const org = await prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return apiError("Organization not found", 404);

    const isMember = await checkPermission(userId, org.id, "GUEST");
    if (!isMember) return apiError("Access denied", 403);

    const scope = commentScope({
      orgId: org.id,
      projectId,
      taskId,
      commentId,
      userId,
    });
    const comment = await prisma.comment.findUnique({
      where: scope,
      select: { userId: true, updatedAt: true },
    });
    if (!comment) return apiError("Comment not found", 404);
    if (comment.userId !== userId)
      return apiError("You can only edit your own comments", 403);

    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const parsed = updateCommentSchema.safeParse(body);
    if (!parsed.success) return validationError(parsed.error);

    if (body.expectedUpdatedAt !== comment.updatedAt.toISOString())
      return apiError("Comment changed. Reload before saving.", 409);
    const [updated] = await prisma.$transaction([
      prisma.comment.update({
        where: { updatedAt: comment.updatedAt, ...scope },
        data: {
          content: parsed.data.content,
          updatedAt: new Date(
            Math.max(Date.now(), comment.updatedAt.getTime() + 1),
          ),
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              avatar: true,
            },
          },
        },
      }),
      prisma.activityLog.create({
        data: {
          action: "COMMENT_EDITED",
          userId,
          taskId,
          projectId,
          details: "edited a comment",
        },
      }),
    ]);
    signal("project:" + projectId, "comments");
    return apiSuccess(updated);
  } catch (error) {
    return commentError(error, "PATCH");
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { orgSlug, projectId, taskId, commentId } = await params;
    const org = await prisma.organization.findUnique({
      where: { slug: orgSlug },
    });
    if (!org) return apiError("Organization not found", 404);

    const scope = commentScope({
      orgId: org.id,
      projectId,
      taskId,
      commentId,
      userId,
    });
    const comment = await prisma.comment.findUnique({
      where: scope,
      select: { userId: true, updatedAt: true },
    });
    if (!comment) return apiError("Comment not found", 404);

    const isAdmin = await checkPermission(userId, org.id, "ADMIN");
    if (comment.userId !== userId && !isAdmin) {
      return apiError(
        "Only the author or an admin can delete this comment",
        403,
      );
    }

    const expected = req.nextUrl.searchParams.get("expectedUpdatedAt");
    if (!expected) return apiError("Comment version required", 422);
    if (expected !== comment.updatedAt.toISOString())
      return apiError("Comment changed. Reload before deleting.", 409);
    const removed = await prisma.$transaction(async (tx) => {
      if (
        !(await canWrite(
          tx,
          userId,
          org.id,
          comment.userId === userId ? "GUEST" : "ADMIN",
        ))
      )
        return false;
      await tx.comment.delete({
        where: { updatedAt: comment.updatedAt, ...scope },
      });
      await tx.activityLog.create({
        data: {
          userId,
          taskId,
          projectId,
          action: "COMMENT_DELETED",
          details: "removed a comment",
        },
      });
      return true;
    });
    if (!removed) return apiError("Access denied", 403);
    signal("project:" + projectId, "comments");
    return apiSuccess({ message: "Comment deleted" });
  } catch (error) {
    return commentError(error, "DELETE");
  }
}
