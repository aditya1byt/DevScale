import { readBody } from "@/lib/body";
import { signal } from "@/lib/events";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { apiError, apiSuccess } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string }> };

// Lock the workspace before rechecking the acting administrator. Two admins
// changing each other's roles concurrently must not remove the last admin.
async function manage(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);
  const { orgSlug } = await params;
  const remove = req.method === "DELETE";
  const input = await readBody(req);
  if (input instanceof Response) return input;
  const { memberId, role } = remove
    ? { memberId: req.nextUrl.searchParams.get("memberId"), role: null }
    : (input ?? {});
  if (
    typeof memberId !== "string" ||
    !memberId ||
    (!remove && !["ADMIN", "MEMBER", "GUEST"].includes(role))
  )
    return apiError("Invalid member or role", 422);
  if (memberId === userId)
    return apiError("You cannot change your own membership", 400);
  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const [org] = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM "Organization" WHERE slug=${orgSlug} FOR UPDATE`;
        if (!org) return null;
        const admin = await tx.orgMembership.findFirst({
          where: { userId, orgId: org.id, role: "ADMIN" },
        });
        if (!admin) return null;
        const where = { userId: memberId, orgId: org.id };
        const changed = remove
          ? await tx.orgMembership.deleteMany({ where })
          : await tx.orgMembership.updateMany({ where, data: { role } });
        if (!changed.count) return null;
        if (remove) {
          // The member_removed trigger also covers removals outside this route.
          await tx.notification.deleteMany({
            where: {
              userId: memberId,
              OR: [
                { task: { project: { orgId: org.id } } },
                {
                  taskId: null,
                  link: { startsWith: "/dashboard/" + orgSlug + "/" },
                },
              ],
            },
          });
        }
        return org;
      },
      { isolationLevel: "Serializable" },
    );
    if (!result)
      return apiError(
        "Member unavailable or administrator access required",
        403,
      );
    signal("user:" + memberId);
    signal("org:" + result.id, "members");
    return apiSuccess({ message: remove ? "Member removed" : "Role updated" });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    )
      return apiError("Membership changed. Reload and retry.", 409);
    throw error;
  }
}
export { manage as PATCH, manage as DELETE };

export async function GET(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);
  const { orgSlug } = await params;
  const team = await prisma.organization.findFirst({
    where: { slug: orgSlug, members: { some: { userId } } },
    select: {
      members: {
        select: { user: { select: { id: true, name: true } } },
        orderBy: { user: { name: "asc" } },
      },
    },
  });
  return team
    ? apiSuccess(team.members.map((m) => m.user))
    : apiError("Workspace unavailable", 403);
}
