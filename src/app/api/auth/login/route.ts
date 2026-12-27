import { readBody } from "@/lib/body";
import { allowed, throttled } from "@/lib/limits";
import { begin, sameOrigin } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { comparePassword } from "@/lib/auth";
import { loginSchema } from "@/lib/validators";
import { apiError, serverError } from "@/lib/api-response";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError("Origin denied", 403);
  if (!(await allowed("global-login", "all", 180))) return throttled();
  try {
    const input = await readBody(req);
    if (input instanceof Response) return input;
    const body = input ?? {};
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return apiError("Invalid credentials", 422);
    }

    const { email, password } = parsed.data;

    if (!(await allowed("login", email, 10))) return throttled();
    const user = await prisma.user.findUnique({ where: { email } });
    // Perform the same password work for unknown email addresses.
    const fallback =
      "$2b$12$QyQ6tVptE5XnCNY5Jkn0.OygMFHUou.wGIfwDn4Y4.ui7pZUg9gZi";
    const passwordMatch = await comparePassword(
      password,
      user?.password ?? fallback,
    );
    if (!user || !passwordMatch) {
      return apiError("Invalid email or password", 401);
    }

    return await begin(user, 200);
  } catch {
    return serverError("Login error");
  }
}
