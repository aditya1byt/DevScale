import { createHash } from "node:crypto";
import { prisma } from "./prisma";

// One atomic counter per minute, shared across processes and restarts.
export async function allowed(scope: string, subject: string, max: number) {
  const key =
    scope +
    ":" +
    createHash("sha256").update(subject.trim().toLowerCase()).digest("hex");
  const [row] = await prisma.$queryRaw<{ hits: number }[]>`
    INSERT INTO "RateLimit" ("key",hits,"expiresAt")
    VALUES (${key},1,(now() AT TIME ZONE 'UTC')+interval '1 minute')
    ON CONFLICT ("key") DO UPDATE SET
      hits=CASE WHEN "RateLimit"."expiresAt"<=now() AT TIME ZONE 'UTC' THEN 1 ELSE "RateLimit".hits+1 END,
      "expiresAt"=CASE WHEN "RateLimit"."expiresAt"<=now() AT TIME ZONE 'UTC' THEN excluded."expiresAt" ELSE "RateLimit"."expiresAt" END
    RETURNING hits`;
  if (scope.startsWith("global-") && row.hits === 1) {
    await prisma.rateLimit.deleteMany({
      where: { expiresAt: { lt: new Date() } },
    });
  }
  return row.hits <= max;
}

export function throttled() {
  return Response.json(
    { error: "Too many requests. Try again in one minute." },
    {
      status: 429,
      headers: { "Retry-After": "60", "Cache-Control": "no-store" },
    },
  );
}
