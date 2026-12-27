import type { NextRequest } from "next/server";
import { getUserId } from "@/lib/session";
import { digest, generateRandomToken } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendVerificationEmail } from "@/lib/email";
import { apiError, apiSuccess } from "@/lib/api-response";
export async function POST(req: NextRequest) {
  const id = await getUserId(req);
  if (!id) return apiError("Unauthorized", 401);
  const token = generateRandomToken();
  const ttl = 86400000;
  const changed = await prisma.user.updateMany({
    where: {
      id,
      emailVerified: false,
      OR: [
        { verificationExpires: null },
        { verificationExpires: { lte: new Date(Date.now() + ttl - 60000) } },
      ],
    },
    data: {
      verificationToken: digest(token),
      verificationExpires: new Date(Date.now() + ttl),
    },
  });
  if (!changed.count)
    return apiError("Already verified or wait one minute before retrying", 429);
  const user = await prisma.user.findUniqueOrThrow({ where: { id } });
  try {
    await sendVerificationEmail(user.email, token);
  } catch {
    return apiError("Could not send the link. Try again in one minute.", 502);
  }
  return apiSuccess({ message: "Check your email" });
}
