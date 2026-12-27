import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prisma } from "../src/lib/prisma";

test("local production build serves boards, comments and live updates", async (t) => {
  const origin = process.env.NEXT_PUBLIC_APP_URL!;
  const target = new URL(origin),
    db = new URL(process.env.DATABASE_URL!);
  assert.ok(
    ["localhost", "127.0.0.1"].includes(target.hostname) &&
      ["localhost", "127.0.0.1"].includes(db.hostname) &&
      db.pathname === "/devscale_test",
  );
  assert.equal(
    process.env.SMTP_DISABLED,
    "1",
    "Run the server and HTTP tests with SMTP_DISABLED=1",
  );
  const headers: Record<string, string> = {
    origin,
    "content-type": "application/json",
  };
  const suffix = randomUUID();
  const account = {
    email: suffix + "@example.invalid",
    password: "Example1" + suffix,
    name: "Test Person",
  };
  t.after(async () => {
    const where = { email: account.email };
    await prisma.organization.deleteMany({
      where: { name: "Team " + suffix, members: { some: { user: where } } },
    });
    await prisma.user.deleteMany({ where });
    await prisma.$disconnect();
  });
  async function call(
    path: string,
    method = "GET",
    body?: object,
    status = 200,
  ) {
    const res = await fetch(origin + path, {
      method,
      headers,
      redirect: "manual",
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(
      res.status,
      status,
      method + " " + path + " returned " + res.status,
    );
    return res;
  }
  const page = await call("/");
  assert.match(await page.text(), /Website redesign/);
  assert.equal(page.headers.get("referrer-policy"), "no-referrer");
  await call("/api/health");
  await call("/api/events", "GET", undefined, 401);
  const created = await call(
    "/api/auth/register",
    "POST",
    { ...account, email: account.email.toUpperCase() },
    202,
  );
  const duplicate = await call("/api/auth/register", "POST", account, 202);
  assert.equal(created.headers.get("set-cookie"), null);
  assert.deepEqual(await duplicate.json(), await created.json());
  const login = await call("/api/auth/login", "POST", account);
  const cookie = login.headers.get("set-cookie")!;
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/);
  headers.cookie = cookie.split(";")[0];
  const signedIn = await login.json();
  const uid = signedIn.user.id;
  headers.authorization = "Bearer " + signedIn.accessToken;
  const org = await (
    await call("/api/orgs", "POST", { name: "Team " + suffix }, 201)
  ).json();

  const path = "/api/orgs/" + org.slug + "/projects";
  const project = await (
    await call(path, "POST", { name: "Release" }, 201)
  ).json();
  const board = path + "/" + project.id;
  const columns = (await (await call(board)).json()).columns;
  const backlog = columns.find(
    (column: { name: string }) => column.name === "Backlog",
  );
  assert.ok(backlog);
  const events = await call("/api/events?project=" + project.id);
  const stream = events.body!.getReader();
  try {
    assert.match(
      new TextDecoder().decode((await stream.read()).value),
      /data: reload/,
    );
    const tasks = board + "/tasks";
    const card = await (
      await call(
        tasks,
        "POST",
        { title: "Check release", columnId: backlog.id },
        201,
      )
    ).json();
    assert.match(
      new TextDecoder().decode((await stream.read()).value),
      /data: reload/,
    );
    const moved = await (
      await call(tasks, "PATCH", {
        taskId: card.id,
        columnId: columns[1].id,
        description: "Details",
        expectedUpdatedAt: card.updatedAt,
        assigneeId: uid,
        labels: ["Design"],
      })
    ).json();
    assert.equal(moved.assignee.id, uid);
    assert.equal(
      (await (await call(tasks + "?taskId=" + card.id)).json()).description,
      "Details",
    );
    const comments = tasks + "/" + card.id + "/comments";
    const comment = await (
      await call(comments, "POST", { content: "Ready" }, 201)
    ).json();
    const edited = await (
      await call(comments + "/" + comment.id, "PATCH", {
        content: "Ready now",
        expectedUpdatedAt: comment.updatedAt,
      })
    ).json();
    assert.equal(
      (await (await call(comments + "?limit=1")).json())[0].content,
      "Ready now",
    );
    const entry = comments + "/" + comment.id;
    await call(entry, "DELETE", undefined, 422);
    await call(
      entry + "?expectedUpdatedAt=" + comment.updatedAt,
      "DELETE",
      undefined,
      409,
    );
    await call(entry + "?expectedUpdatedAt=" + edited.updatedAt, "DELETE");
    await call(tasks + "?taskId=" + card.id, "DELETE", undefined, 422);
    await call(
      tasks + "?taskId=" + card.id + "&expectedUpdatedAt=" + card.updatedAt,
      "DELETE",
      undefined,
      409,
    );
    await call(
      tasks + "?taskId=" + card.id + "&expectedUpdatedAt=" + moved.updatedAt,
      "DELETE",
    );
    const column = await (
      await call(board + "/columns", "POST", { name: "In review" }, 201)
    ).json();
    await call(board + "/columns", "PATCH", {
      columnId: column.id,
      name: "Review",
      order: 1,
    });
    await call(board + "/columns?columnId=" + column.id, "DELETE");
    const feed = await (await call(board + "/activity?limit=30")).json();
    assert.ok(
      feed.some((entry: { details: string }) =>
        entry.details.includes("deleted empty column Review"),
      ),
    );
    assert.ok(
      feed.some((entry: { details: string }) =>
        entry.details.includes("assignee from none to Test Person"),
      ),
    );
    await call(board + "/columns", "POST", { name: "BACKLOG" }, 409);
    await call(board + "/columns", "PATCH", {
      columnId: backlog.id,
      name: "Ideas",
    });
    await prisma.task.createMany({
      data: Array.from({ length: 55 }, (_, order) => ({
        title: "Card " + order,
        projectId: project.id,
        columnId: backlog.id,
        order,
      })),
    });
    const first = (await (await call(board)).json()).columns[0];
    assert.equal(first.isBacklog, true);
    assert.equal(first.name, "Ideas");
    assert.equal(first.total, 55);
    assert.equal(first.tasks.length, 50);
    assert.equal(
      (await (await call(board + "?all=1")).json()).columns[0].tasks.length,
      55,
    );
    await prisma.notification.createMany({
      data: Array.from({ length: 31 }, (_, i) => ({
        type: "TEST",
        message: "Notice " + i,
        userId: uid,
      })),
    });
    const inbox = await (await call("/api/notifications")).json();
    assert.equal(inbox.unreadCount, 31);
    const older = await (
      await call("/api/notifications?cursor=" + inbox.notifications.at(-1).id)
    ).json();
    assert.equal(older.notifications.length, 1);
    await call("/api/auth/logout", "POST");
    await call(board, "GET", undefined, 401);
  } finally {
    await stream.cancel();
  }
});
