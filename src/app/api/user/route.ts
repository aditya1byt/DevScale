import { readBody } from "@/lib/body";
import type { Prisma } from "@prisma/client";
import { registerSchema } from "@/lib/validators";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, comparePassword } from "@/lib/auth";
import { apiError, apiSuccess, serverError } from "@/lib/api-response";

export async function GET(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      name: true,
      email: true,
      avatar: true,
      emailVerified: true,
      memberships: {
        include: {
          org: {
            include: {
              _count: { select: { members: true } },
            },
          },
        },
      },
    },
  });

  if (!user) return apiError("User not found", 404);

  const orgs = user.memberships.map((m) => ({
    id: m.org.id,
    name: m.org.name,
    slug: m.org.slug,
    description: m.org.description,
    logo: m.org.logo,
    role: m.role,
    memberCount: m.org._count.members,
  }));

  return apiSuccess({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      emailVerified: user.emailVerified,
    },
    orgs,
  });
}

export async function PATCH(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  try {
    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const { name, currentPassword, newPassword } = body;

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return apiError("User not found", 404);

    const updates: Prisma.UserUpdateInput = {};

    if (
      typeof name === "string" &&
      name.trim().length >= 2 &&
      name.trim().length <= 50
    ) {
      updates.name = name.trim();
    }

    if (newPassword) {
      if (typeof currentPassword !== "string" || !currentPassword) {
        return apiError("Current password is required", 400);
      }

      const valid = await comparePassword(currentPassword, user.password);
      if (!valid) {
        return apiError("Current password is incorrect", 400);
      }

      if (!registerSchema.shape.password.safeParse(newPassword).success) {
        return apiError(
          "Use at least 8 characters, an uppercase letter and a number, within 72 bytes",
          400,
        );
      }

      updates.resetMailAt = null;
      updates.resetAttempts = 0;
      updates.resetToken = null;
      updates.resetTokenExpiry = null;
      updates.password = await hashPassword(newPassword);
      updates.sessions = { deleteMany: {} };
    }

    if (Object.keys(updates).length === 0) {
      return apiError("Nothing to update", 400);
    }

    const updated = await prisma.user.update({
      where: { id: userId, password: user.password },
      data: updates,
      select: {
        id: true,
        name: true,
        email: true,
        avatar: true,
        emailVerified: true,
      },
    });

    return apiSuccess({ user: updated });
  } catch {
    return serverError("PATCH /api/user error");
  }
}
