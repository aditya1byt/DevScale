import type { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/lib/api-response";
import { session, sameOrigin, setCookie } from "@/lib/session";
import { prisma } from "@/lib/prisma";
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError("Origin denied", 403);
  const record = await session(req);
  if (record)
    await prisma.session.deleteMany({ where: { digest: record.digest } });
  return setCookie(apiSuccess({ message: "Logged out" }), "");
}
