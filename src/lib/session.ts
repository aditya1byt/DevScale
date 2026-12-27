import type { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { digest, generateRandomToken } from "./auth";
import { apiSuccess } from "./api-response";

const seconds = 7 * 86400;
const tokenFor = (raw: string) => digest("browser:" + raw);
export function sameOrigin(req: NextRequest) {
  return req.headers.get("origin") === process.env.NEXT_PUBLIC_APP_URL;
}
export async function session(req: NextRequest) {
  const raw = req.cookies.get("devSession")?.value;
  if (!raw || !/^[a-f0-9]{64}$/.test(raw)) return null;
  const record = await prisma.session.findFirst({
    where: { digest: digest(raw), expiresAt: { gt: new Date() } },
  });
  return record && { ...record, accessToken: tokenFor(raw) };
}
export async function getUserId(req: NextRequest) {
  const record = await session(req);
  return record &&
    req.headers.get("authorization") === "Bearer " + record.accessToken
    ? record.userId
    : null;
}
export function setCookie(response: Response, raw: string) {
  response.headers.set("Cache-Control", "no-store");
  response.headers.append(
    "Set-Cookie",
    "devSession=" +
      raw +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      (raw ? seconds : 0) +
      (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  );
  return response;
}
export async function begin(
  user: {
    id: string;
    name: string;
    email: string;
    avatar: string | null;
    emailVerified: boolean;
    password: string;
  },
  status = 200,
) {
  const raw = generateRandomToken();
  const { id, name, email, avatar, emailVerified } = user;
  await prisma.$transaction(
    async (tx) => {
      const current = await tx.user.findUniqueOrThrow({
        where: { id },
        select: { password: true },
      });
      if (current.password !== user.password)
        throw Error("Credentials changed");
      await tx.session.deleteMany({
        where: { userId: id, expiresAt: { lte: new Date() } },
      });
      await tx.session.create({
        data: {
          digest: digest(raw),
          userId: id,
          expiresAt: new Date(Date.now() + seconds * 1000),
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
  return setCookie(
    apiSuccess(
      {
        user: { id, name, email, avatar, emailVerified },
        accessToken: tokenFor(raw),
      },
      status,
    ),
    raw,
  );
}
