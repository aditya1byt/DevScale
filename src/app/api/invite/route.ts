import { readBody } from "@/lib/body";
import { signal } from "@/lib/events";
import { digest } from "@/lib/auth";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess, serverError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get("token");

    if (!token || typeof token !== "string") {
      return apiError("Token is required", 400);
    }

    const invite = await prisma.orgInvite.findUnique({
      where: { token: digest(token) },
      include: { org: { select: { name: true } } },
    });

    if (!invite) {
      return apiError("Invalid or expired invitation", 404);
    }

    if (invite.accepted) {
      return apiError("This invitation has already been accepted", 400);
    }

    if (invite.expiresAt < new Date()) {
      return apiError("This invitation has expired", 400);
    }

    return apiSuccess({
      id: invite.id,
      email: invite.email,
      role: invite.role,
      orgName: invite.org.name,
      orgId: invite.orgId,
      expiresAt: invite.expiresAt.toISOString(),
    });
  } catch {
    return serverError("GET /api/invite error");
  }
}

export async function POST(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) return apiError("Unauthorized", 401);

    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const { token } = body;

    if (!token || typeof token !== "string") {
      return apiError("Token is required", 400);
    }

    const invite = await prisma.orgInvite.findUnique({
      where: { token: digest(token) },
      include: { org: true },
    });

    if (!invite) {
      return apiError("Invalid or expired invitation", 404);
    }

    if (invite.accepted) {
      return apiError("This invitation has already been accepted", 400);
    }

    if (invite.expiresAt < new Date()) {
      return apiError("This invitation has expired", 400);
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      return apiError("User not found", 404);
    }

    if (!user.emailVerified || user.email !== invite.email)
      return apiError("Verify and sign in with the invited email first", 403);
    const accepted = await prisma.$transaction(async (tx) => {
      const claim = await tx.orgInvite.updateMany({
        where: {
          id: invite.id,
          accepted: false,
          expiresAt: { gt: new Date() },
        },
        data: { accepted: true },
      });
      if (!claim.count) return false;
      await tx.orgMembership.upsert({
        where: { userId_orgId: { userId, orgId: invite.orgId } },
        create: { userId, orgId: invite.orgId, role: invite.role },
        update: {},
      });
      return true;
    });
    if (!accepted) return apiError("Invite no longer active", 409);
    signal("org:" + invite.orgId, "members");

    return apiSuccess({
      message: "Successfully joined workspace",
      slug: invite.org.slug,
    });
  } catch {
    return serverError("POST /api/invite error");
  }
}
