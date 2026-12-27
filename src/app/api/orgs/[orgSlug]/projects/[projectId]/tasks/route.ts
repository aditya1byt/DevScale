import { canWrite } from "@/lib/rbac";
import { readBody } from "@/lib/body";
import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { getUserId } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { signal } from "@/lib/events";
import { insertAt } from "@/lib/order";
import { createTaskSchema, updateTaskSchema } from "@/lib/validators";
import { apiError, apiSuccess } from "@/lib/api-response";

import { taskActivity } from "./activity";
import { orderedTaskIds, renumberTasks } from "./positions";

type Params = { params: Promise<{ orgSlug: string; projectId: string }> };

const taskRelations = {
  assignee: { select: { id: true, name: true, avatar: true } },
} as const;

class InvalidTask extends Error {}
class BoardConflict extends Error {}

async function saveTask(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);
  const { orgSlug, projectId } = await params;
  const create = req.method === "POST";
  const remove = req.method === "DELETE";
  const input = await readBody(req);
  if (input instanceof Response) return input;
  const body = remove
    ? {
        taskId: req.nextUrl.searchParams.get("taskId"),
        expectedUpdatedAt: req.nextUrl.searchParams.get("expectedUpdatedAt"),
      }
    : input;
  if (!body || (!create && typeof body.taskId !== "string"))
    return apiError("Invalid task", 400);
  const parsed = (create ? createTaskSchema : updateTaskSchema).safeParse(body);
  if (!parsed.success) return apiError("Invalid fields", 422);
  const fields = parsed.data;
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const project = await tx.project.findFirst({
          where: {
            id: projectId,
            org: {
              slug: orgSlug,
              members: { some: { userId, role: { in: ["ADMIN", "MEMBER"] } } },
            },
          },
        });
        if (!project || !(await canWrite(tx, userId, project.orgId, "MEMBER")))
          throw new InvalidTask("No project access");
        if (
          !create &&
          body.order !== undefined &&
          body.expectedVersion !== project.version
        )
          throw new BoardConflict();
        // Serialize writers to this board. A stale snapshot returns a conflict.
        await tx.project.update({
          where: { id: projectId },
          data: { version: { increment: 1 } },
        });
        const previous = create
          ? null
          : await tx.task.findFirst({
              where: { id: body.taskId, projectId },
              include: taskRelations,
            });
        if (!create && !previous) throw new InvalidTask("Unknown task");
        if (
          previous &&
          body.expectedUpdatedAt !== previous.updatedAt.toISOString()
        )
          throw new BoardConflict();
        const columnId = fields.columnId ?? previous?.columnId;
        const target = columnId
          ? await tx.column.findFirst({ where: { id: columnId, projectId } })
          : null;
        if (!columnId || !target) throw new InvalidTask("Unknown column");
        const assigneeId = fields.assigneeId;
        if (
          assigneeId &&
          !(await tx.orgMembership.findUnique({
            where: {
              userId_orgId: { userId: assigneeId, orgId: project.orgId },
            },
          }))
        )
          throw new InvalidTask("Choose a current member");
        const moving =
          !remove &&
          (create ||
            columnId !== previous?.columnId ||
            body.order !== undefined);
        const destination = moving
          ? await orderedTaskIds(tx, projectId, columnId)
          : [];
        const data = {
          title: fields.title,
          description: fields.description,
          priority: fields.priority,
          labels: fields.labels,
          dueDate: fields.dueDate,
          assigneeId,
        };
        let task: Prisma.TaskGetPayload<{ include: typeof taskRelations }>;
        if (previous && remove) {
          // Task-linked notifications are removed by the database.
          await tx.task.delete({ where: { id: previous.id, projectId } });
          task = previous;
        } else if (previous) {
          task = await tx.task.update({
            where: { id: previous.id, projectId },
            data: {
              ...data,
              columnId,
              updatedAt: new Date(
                Math.max(Date.now(), previous.updatedAt.getTime() + 1),
              ),
            },
            include: taskRelations,
          });
        } else {
          task = await tx.task.create({
            data: {
              ...data,
              title: fields.title!,
              projectId,
              columnId,
              order: destination.length,
            },
            include: taskRelations,
          });
        }
        if (previous && (remove || previous.columnId !== columnId))
          await renumberTasks(
            tx,
            projectId,
            await orderedTaskIds(tx, projectId, previous.columnId),
          );
        if (moving) {
          const index = create
            ? destination.length
            : (body.order ?? destination.filter((x) => x !== task.id).length);
          await renumberTasks(
            tx,
            projectId,
            insertAt(destination, task.id, index),
          );
          task.order = index;
          if (previous)
            task.updatedAt = (
              await tx.task.findUniqueOrThrow({
                where: { id: task.id },
                select: { updatedAt: true },
              })
            ).updatedAt;
        }
        const source =
          moving && previous && previous.columnId !== columnId
            ? await tx.column.findUnique({ where: { id: previous.columnId } })
            : target;

        const { action, details } = taskActivity({
          previous,
          task,
          removed: remove,
          moving,
          source: source?.name,
          target: target.name,
        });
        await tx.activityLog.create({
          data: {
            action,
            details,
            userId,
            projectId,
            taskId: remove ? null : task.id,
          },
        });
        const notify =
          !remove &&
          assigneeId &&
          assigneeId !== userId &&
          assigneeId !== previous?.assigneeId
            ? assigneeId
            : null;
        if (notify)
          await tx.notification.create({
            data: {
              type: "TASK_ASSIGNED",
              taskId: task.id,
              message: "You were assigned " + task.title,
              userId: notify,
              actorId: userId,
              link:
                "/dashboard/" +
                orgSlug +
                "/projects/" +
                projectId +
                "?task=" +
                task.id,
            },
          });
        return { task, notify };
      },
      { isolationLevel: "Serializable", timeout: 15000 },
    );
    signal("project:" + projectId);
    if (result.notify) signal("user:" + result.notify);
    return apiSuccess(
      remove ? { message: "Deleted" } : result.task,
      create ? 201 : 200,
    );
  } catch (e) {
    if (e instanceof InvalidTask) return apiError(e.message, 403);
    if (
      e instanceof BoardConflict ||
      e instanceof RangeError ||
      (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034")
    )
      return apiError("Board changed. Reload and retry.", 409);
    throw e;
  }
}
export { saveTask as POST, saveTask as PATCH, saveTask as DELETE };

export async function GET(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);
  const { orgSlug, projectId } = await params;
  const taskId = req.nextUrl.searchParams.get("taskId");
  if (!taskId) return apiError("Choose a task", 400);
  const result = await prisma.task.findFirst({
    where: {
      id: taskId,
      projectId,
      project: { org: { slug: orgSlug, members: { some: { userId } } } },
    },
    select: {
      id: true,
      columnId: true,
      title: true,
      labels: true,
      priority: true,
      dueDate: true,
      description: true,
      updatedAt: true,
      ...taskRelations,
    },
  });
  return result ? apiSuccess(result) : apiError("Task unavailable", 404);
}
