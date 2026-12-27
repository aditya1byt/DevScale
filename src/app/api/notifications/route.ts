import { readBody } from "@/lib/body";
import { feedPage } from "@/lib/feed";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess, serverError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const { searchParams } = new URL(req.url);
    const unreadOnly = searchParams.get("unread") === "true";

    const notifications = await prisma.notification.findMany({
      where: {
        userId,
        ...(unreadOnly ? { read: false } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...feedPage(req),
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            avatar: true,
          },
        },
      },
    });

    const unreadCount = await prisma.notification.count({
      where: { userId, read: false },
    });

    return apiSuccess({ notifications, unreadCount });
  } catch {
    return serverError("GET notifications error");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};

    if (body.markAllRead === true) {
      await prisma.notification.updateMany({
        where: { userId, read: false },
        data: { read: true },
      });
      signal("user:" + userId);
      return apiSuccess({ message: "All notifications marked as read" });
    }

    if (typeof body.notificationId === "string") {
      const notification = await prisma.notification.findUnique({
        where: { id: body.notificationId },
      });
      if (!notification) return apiError("Notification not found", 404);
      if (notification.userId !== userId) return apiError("Access denied", 403);

      await prisma.notification.update({
        where: { id: body.notificationId },
        data: { read: true },
      });
      signal("user:" + userId);
      return apiSuccess({ message: "Notification marked as read" });
    }

    return apiError("Provide notificationId or markAllRead: true", 400);
  } catch {
    return serverError("PATCH notifications error");
  }
}
