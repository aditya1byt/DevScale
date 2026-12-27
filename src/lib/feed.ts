import type { NextRequest } from "next/server";
export function feedPage(req: NextRequest) {
  const cursor = req.nextUrl.searchParams.get("cursor");
  const count = Number(req.nextUrl.searchParams.get("limit"));
  return {
    take: Number.isSafeInteger(count) && count > 0 ? Math.min(count, 100) : 30,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  };
}
