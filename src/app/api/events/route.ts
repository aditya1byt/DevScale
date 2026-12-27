import { NextRequest } from "next/server";
import { events } from "@/lib/events";
import { session } from "@/lib/session";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const identity = await session(req);
  if (!identity) return new Response(null, { status: 401 });
  const id = req.nextUrl.searchParams.get("project");
  const channels = id ? [] : ["user:" + identity.userId];
  if (id) {
    const project = await prisma.project.findFirst({
      where: { id, org: { members: { some: { userId: identity.userId } } } },
      select: { orgId: true },
    });
    if (!project) return new Response(null, { status: 403 });
    channels.push("project:" + id, "org:" + project.orgId);
  }
  // No client event input or record data. Recheck access on each reload.
  let dispose = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const enc = new TextEncoder();
      let closed = false;
      const refresh = (kind = "reload") => {
        if (!closed) controller.enqueue(enc.encode("data: " + kind + "\n\n"));
      };
      const finish = () => {
        if (closed) return;
        dispose();
        controller.close();
      };
      const heartbeat = setInterval(() => {
        if (!closed) controller.enqueue(enc.encode(": ping\n\n"));
      }, 15000);
      const expiry = setTimeout(
        finish,
        Math.min(
          300000,
          Math.max(1, identity.expiresAt.getTime() - Date.now()),
        ),
      );
      dispose = () => {
        closed = true;
        clearInterval(heartbeat);
        clearTimeout(expiry);
        channels.forEach((key) => events.off(key, refresh));
        req.signal.removeEventListener("abort", finish);
      };
      for (const key of channels) events.on(key, refresh);
      req.signal.addEventListener("abort", finish, { once: true });
      if (req.signal.aborted) finish();
      else refresh("reload:connected");
    },
    cancel() {
      dispose();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
