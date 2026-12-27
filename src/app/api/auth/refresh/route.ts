import type { NextRequest } from "next/server";
import { apiError } from "@/lib/api-response";
import { session, sameOrigin } from "@/lib/session";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return apiError("Origin denied", 403);
  const record = await session(req);
  if (!record) return apiError("Session expired", 401);
  return Response.json(
    { accessToken: record.accessToken },
    { headers: { "Cache-Control": "no-store" } },
  );
}
