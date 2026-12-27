import { readBody } from "@/lib/body";
import { allowed, throttled } from "@/lib/limits";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, digest } from "@/lib/auth";
import { loginSchema, resetPasswordSchema } from "@/lib/validators";
import {
  apiError,
  apiSuccess,
  serverError,
  validationError,
} from "@/lib/api-response";

export async function POST(req: NextRequest) {
  if (!(await allowed("global-reset-password", "all", 60))) return throttled();
  try {
    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};

    if (
      typeof (body.token || body.email) === "string" &&
      !(await allowed("reset-password", body.token || body.email, 4))
    )
      return throttled();
    if (body.token) {
      const parsed = resetPasswordSchema.safeParse(body);
      if (!parsed.success) return validationError(parsed.error);

      const user = await prisma.user.findFirst({
        where: {
          resetToken: digest(parsed.data.token),
          resetTokenExpiry: { gt: new Date() },
        },
      });

      if (!user) {
        return apiError("Invalid or expired reset token", 400);
      }

      const hashedPassword = await hashPassword(parsed.data.password);
      const changed = await prisma.$transaction(
        async (tx) => {
          const result = await tx.user.updateMany({
            where: {
              id: user.id,
              resetToken: digest(parsed.data.token),
              resetTokenExpiry: { gt: new Date() },
            },
            data: {
              password: hashedPassword,
              resetMailAt: null,
              resetAttempts: 0,
              resetToken: null,
              resetTokenExpiry: null,
            },
          });
          if (result.count)
            await tx.session.deleteMany({ where: { userId: user.id } });
          return result.count;
        },
        { isolationLevel: "Serializable" },
      );
      if (!changed) return apiError("Link no longer valid", 400);
      return apiSuccess({ message: "Password reset successful" });
    }

    const parsedEmail = loginSchema.shape.email.safeParse(body.email);
    if (!parsedEmail.success) {
      return apiError("Email is required", 400);
    }

    const email = parsedEmail.data;
    if (process.env.SMTP_DISABLED !== "1") {
      await prisma.user.updateMany({
        where: { email },
        data: {
          resetMailAt: new Date(),
          resetAttempts: 0,
          resetToken: null,
          resetTokenExpiry: null,
        },
      });
    }
    return apiSuccess({
      message: "If the account exists, check your email for a reset link.",
    });
  } catch {
    return serverError("Password reset error");
  }
}
