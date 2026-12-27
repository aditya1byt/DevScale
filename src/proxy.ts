import { maxBodyBytes } from "@/lib/body";
import { NextRequest, NextResponse } from "next/server";
export function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path.startsWith("/api/")) {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      if (req.headers.get("origin") !== process.env.NEXT_PUBLIC_APP_URL)
        return NextResponse.json({ error: "Origin denied" }, { status: 403 });
      if (Number(req.headers.get("content-length")) > maxBodyBytes)
        return NextResponse.json(
          { error: "Request too large" },
          { status: 413 },
        );
    }
    return NextResponse.next();
  }
  if (req.cookies.has("devSession")) return NextResponse.next();
  const login = new URL("/login", req.url);
  login.searchParams.set("redirect", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(login);
}
export const config = { matcher: ["/dashboard/:path*", "/api/:path*"] };
