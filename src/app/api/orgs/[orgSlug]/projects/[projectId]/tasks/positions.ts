import type { Prisma } from "@prisma/client";

export async function orderedTaskIds(
  tx: Prisma.TransactionClient,
  projectId: string,
  columnId: string,
) {
  const tasks = await tx.task.findMany({
    where: { projectId, columnId },
    orderBy: [{ order: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return tasks.map((task) => task.id);
}

export async function renumberTasks(
  tx: Prisma.TransactionClient,
  projectId: string,
  ids: string[],
) {
  if (!ids.length) return;
  // One parameterized update for changed neighbors, including large columns.
  await tx.$executeRaw`UPDATE "Task" t SET "order" = ranks.pos - 1,
          "updatedAt"=GREATEST(t."updatedAt"+interval '1 millisecond',date_trunc('milliseconds',clock_timestamp() AT TIME ZONE 'UTC'))
          FROM unnest(${ids}::text[]) WITH ORDINALITY AS ranks(id,pos)
          WHERE t.id=ranks.id AND t."projectId"=${projectId} AND t."order"<>ranks.pos-1`;
}
