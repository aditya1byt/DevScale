import { readBody } from "@/lib/body";
import { Prisma } from "@prisma/client";
import { allowed, throttled } from "@/lib/limits";
import { sameOrigin } from "@/lib/session";
import { after, NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword, generateRandomToken, digest } from "@/lib/auth";
import { registerSchema } from "@/lib/validators";
import { sendVerificationEmail } from "@/lib/email";
import {
  apiError,
  apiSuccess,
  serverError,
  validationError,
} from "@/lib/api-response";

// A new email and an existing email get the same response and no session.
const accepted = () =>
  apiSuccess(
    {
      message: "Continue to sign in.",
      mailDisabled: process.env.SMTP_DISABLED === "1",
    },
    202,
  );
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError("Origin denied", 403);
  if (!(await allowed("global-register", "all", 45))) return throttled();
  try {
    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) return validationError(parsed.error);

    const { name, email, password } = parsed.data;

    if (!(await allowed("register", email, 4))) return throttled();
    const hashedPassword = await hashPassword(password);
    const verificationToken = generateRandomToken();

    await prisma.user.create({
      data: {
        name,
        email,
        password: hashedPassword,
        verificationToken: digest(verificationToken),
        verificationExpires: new Date(Date.now() + 86400000),
      },
    });

    if (process.env.SMTP_DISABLED !== "1")
      after(async () => {
        try {
          await sendVerificationEmail(email, verificationToken);
        } catch {
          console.error("Verification email delivery failed");
        }
      });
    return accepted();
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return accepted();
    return serverError("Register error");
  }
}
