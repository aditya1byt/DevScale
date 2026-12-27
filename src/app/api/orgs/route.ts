import { readBody } from "@/lib/body";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { createOrgSchema } from "@/lib/validators";
import { apiError, apiSuccess, validationError } from "@/lib/api-response";
import { slugify } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const memberships = await prisma.orgMembership.findMany({
    where: { userId },
    include: {
      org: {
        include: { _count: { select: { members: true, projects: true } } },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const orgs = memberships.map((m) => ({
    id: m.org.id,
    name: m.org.name,
    slug: m.org.slug,
    description: m.org.description,
    logo: m.org.logo,
    role: m.role,
    memberCount: m.org._count.members,
    projectCount: m.org._count.projects,
  }));

  return apiSuccess(orgs);
}

export async function POST(req: NextRequest) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const body = input ?? {};
  const parsed = createOrgSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  let slug = slugify(parsed.data.name) || "workspace";
  if (slug === "profile") slug = "profile-team";

  // A unique constraint settles simultaneous requests for the same name.
  const create = (slug: string) =>
    prisma.organization.create({
      data: {
        name: parsed.data.name,
        slug,
        description: parsed.data.description || null,
        members: {
          create: {
            userId,
            role: "ADMIN",
          },
        },
      },
      include: { _count: { select: { members: true } } },
    });

  const org = await create(slug).catch((error: unknown) => {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return create(slug + "-" + randomUUID().slice(0, 8));
    throw error;
  });
  return apiSuccess(
    {
      id: org.id,
      name: org.name,
      slug: org.slug,
      description: org.description,
      role: "ADMIN",
      memberCount: org._count.members,
    },
    201,
  );
}
