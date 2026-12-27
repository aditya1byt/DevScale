import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    await prisma.$queryRaw`
      SELECT s."expiresAt", p.version, u."resetMailAt", r.hits
      FROM "Session" s, "Project" p, "User" u, "RateLimit" r LIMIT 0`;
    return Response.json({ ok: true }, { headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
