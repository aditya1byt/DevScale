import { readBody } from "@/lib/body";
import { allowed, throttled } from "@/lib/limits";
import { digest } from "@/lib/auth";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { apiError, apiSuccess, serverError } from "@/lib/api-response";

export async function POST(req: NextRequest) {
  if (!(await allowed("global-verify-email", "all", 180))) return throttled();
  try {
    const input = await readBody(req);
    if (input instanceof Response) return input;
    const { token } = input ?? {};

    if (!token) {
      return apiError("Verification token is required", 400);
    }

    if (typeof token !== "string") return apiError("Invalid token", 400);
    if (!(await allowed("verify-email", token, 10))) return throttled();
    const result = await prisma.user.updateMany({
      where: {
        verificationToken: digest(token),
        verificationExpires: { gt: new Date() },
      },
      data: {
        emailVerified: true,
        verificationToken: null,
        verificationExpires: null,
      },
    });
    if (result.count !== 1)
      return apiError("Expired or already used link", 400);
    return apiSuccess({ message: "Email verified successfully" });
  } catch {
    return serverError("Email verification error");
  }
}
