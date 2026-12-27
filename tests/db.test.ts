import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { prisma } from "../src/lib/prisma";
import { begin, getUserId } from "../src/lib/session";
import { digest, generateRandomToken } from "../src/lib/auth";
import { POST as invite } from "../src/app/api/orgs/[orgSlug]/invites/route";
import { POST as logout } from "../src/app/api/auth/logout/route";
import { POST as accept } from "../src/app/api/invite/route";
import {
  POST,
  PATCH,
  GET,
} from "../src/app/api/orgs/[orgSlug]/projects/[projectId]/tasks/route";
import { POST as comment } from "../src/app/api/orgs/[orgSlug]/projects/[projectId]/tasks/[taskId]/comments/route";
import {
  POST as createColumn,
  PATCH as updateColumn,
  DELETE as deleteColumn,
} from "../src/app/api/orgs/[orgSlug]/projects/[projectId]/columns/route";
import {
  PATCH as changeRole,
  DELETE as remove,
} from "../src/app/api/orgs/[orgSlug]/members/route";
import { GET as boardSummary } from "../src/app/api/orgs/[orgSlug]/projects/[projectId]/route";
import { GET as stream } from "../src/app/api/events/route";
import { deliverResets } from "../src/lib/reset-mail";
import { allowed } from "../src/lib/limits";
import { events } from "../src/lib/events";

test("isolated team, card, invitation and session lifecycle", async (t) => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
      url.pathname === "/devscale_test",
  );
  const origin = process.env.NEXT_PUBLIC_APP_URL!;
  const suffix = generateRandomToken().slice(0, 12);
  const makeUser = (name: string) =>
    prisma.user.create({
      data: {
        name,
        email: name + suffix + "@example.invalid",
        emailVerified: true,
        password: "test-only",
      },
    });
  const user = await makeUser("admin"),
    peer = await makeUser("peer");
  const orgSlug = "test-" + suffix;
  const team = await prisma.organization.create({
    data: {
      name: "Demo",
      slug: orgSlug,
      members: { create: { userId: user.id, role: "ADMIN" } },
      projects: {
        create: {
          name: "Board",
          columns: {
            create: [
              { name: "A", order: 0 },
              { name: "B", order: 1 },
            ],
          },
        },
      },
    },
    include: {
      projects: { include: { columns: { orderBy: { order: "asc" } } } },
    },
  });
  const project = team.projects[0],
    [a, b] = project.columns;
  const params = Promise.resolve({ orgSlug, projectId: project.id });
  const other = await prisma.organization.create({
    data: {
      name: "Other",
      slug: "other-" + suffix,
      projects: {
        create: {
          name: "Foreign",
          columns: { create: { name: "Other", order: 0 } },
        },
      },
    },
    include: { projects: { include: { columns: true } } },
  });
  t.after(async () => {
    await prisma.organization.deleteMany({
      where: { id: { in: [team.id, other.id] } },
    });
    await prisma.user.deleteMany({ where: { id: { in: [user.id, peer.id] } } });
    await prisma.$disconnect();
  });
  async function client(person: typeof user) {
    const response = await begin(person);
    const cookie = response.headers.get("set-cookie")!.split(";")[0];
    const token = (await response.json()).accessToken;
    return (body?: object, method = "POST", path = "/") =>
      new NextRequest(origin + path, {
        method,
        headers: {
          cookie,
          origin,
          authorization: "Bearer " + token,
          "content-type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
  }
  const admin = await client(user),
    member = await client(peer);
  await t.test(
    "access follows verified recipient and single acceptance",
    async () => {
      const token = generateRandomToken();
      await prisma.orgInvite.create({
        data: {
          email: peer.email,
          token: digest(token),
          orgId: team.id,
          expiresAt: new Date(Date.now() + 60000),
        },
      });
      assert.equal((await accept(admin({ token }))).status, 403);
      assert.equal((await accept(member({ token }))).status, 200);
      assert.equal((await accept(member({ token }))).status, 400);
    },
  );
  await t.test("unrelated boards and columns are rejected", async () => {
    assert.equal(
      (
        await POST(
          admin({ title: "Other", columnId: other.projects[0].columns[0].id }),
          { params },
        )
      ).status,
      403,
    );
    assert.equal(
      (
        await stream(
          admin(
            undefined,
            "GET",
            "/api/events?project=" + other.projects[0].id,
          ),
        )
      ).status,
      403,
    );
    await assert.rejects(
      prisma.task.create({
        data: {
          title: "Mismatch",
          order: 0,
          projectId: project.id,
          columnId: other.projects[0].columns[0].id,
        },
      }),
    );
  });
  async function add(title: string) {
    const result = await POST(admin({ title, columnId: a.id }), { params });
    assert.equal(result.status, 201);
    return (await result.json()).id as string;
  }
  const x = await add("first"),
    y = await add("second");
  await t.test(
    "only successful column edits advance the board version and activity",
    async () => {
      const state = () =>
        prisma.project.findUniqueOrThrow({
          where: { id: project.id },
          select: { version: true, _count: { select: { activities: true } } },
        });
      const initial = await state();
      const create = () => createColumn(admin({ name: "Backlog" }), { params });
      const edit = (data: object) =>
        updateColumn(admin(data, "PATCH"), { params });
      const removeColumn = (id: string) =>
        deleteColumn(admin(undefined, "DELETE", "/?columnId=" + id), {
          params,
        });

      const results = await Promise.all([create(), create()]);
      assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
      const backlog = await results.find((r) => r.status === 201)!.json();
      const afterCreate = await state();
      assert.equal(afterCreate.version, initial.version + 1);
      assert.equal(
        afterCreate._count.activities,
        initial._count.activities + 1,
      );
      assert.equal(
        (await edit({ columnId: a.id, name: "BACKLOG" })).status,
        409,
      );
      assert.equal((await edit({ columnId: a.id, order: 999 })).status, 404);
      assert.equal((await edit({ columnId: "missing", order: 0 })).status, 404);
      assert.equal((await removeColumn(a.id)).status, 409);
      assert.equal((await removeColumn("missing")).status, 409);
      assert.deepEqual(await state(), afterCreate);

      assert.equal(
        (await edit({ columnId: backlog.id, color: "#123456" })).status,
        200,
      );
      assert.equal((await removeColumn(backlog.id)).status, 200);
      const final = await state();
      assert.equal(final.version, initial.version + 3);
      assert.equal(final._count.activities, initial._count.activities + 3);
    },
  );
  async function patch(body: { taskId: string; [key: string]: unknown }) {
    const card = await prisma.task.findUniqueOrThrow({
      where: { id: body.taskId },
    });
    const current = await prisma.project.findUniqueOrThrow({
      where: { id: project.id },
    });
    return PATCH(
      admin(
        {
          expectedUpdatedAt: card.updatedAt.toISOString(),
          expectedVersion: current.version,
          ...body,
        },
        "PATCH",
      ),
      { params },
    );
  }
  await t.test(
    "database counters normalize addresses and enforce a shared limit",
    async () => {
      const key = suffix + "@example.invalid";
      const results = await Promise.all([
        allowed("test", key, 1),
        allowed("test", " " + key.toUpperCase(), 1),
      ]);
      assert.equal(results.filter(Boolean).length, 1);
    },
  );
  await t.test(
    "a stale drop cannot use an outdated destination index",
    async () => {
      const version = (
        await prisma.project.findUniqueOrThrow({ where: { id: project.id } })
      ).version;
      assert.equal(
        (
          await patch({
            taskId: x,
            columnId: a.id,
            order: 0,
            expectedVersion: version - 1,
          })
        ).status,
        409,
      );
    },
  );
  await t.test(
    "persist order, assignment and post-commit signals",
    async () => {
      let signals = 0;
      events.once("project:" + project.id, () => {
        signals++;
      });
      assert.equal(
        (await patch({ taskId: y, columnId: a.id, order: 0 })).status,
        200,
      );
      assert.equal(signals, 1);
      const rows = await prisma.task.findMany({
        where: { columnId: a.id },
        orderBy: { order: "asc" },
      });
      assert.deepEqual(
        rows.map((r) => [r.id, r.order]),
        [
          [y, 0],
          [x, 1],
        ],
      );
      assert.equal(
        (await patch({ taskId: y, description: null, assigneeId: peer.id }))
          .status,
        200,
      );
      assert.equal(
        (await patch({ taskId: y, columnId: b.id, order: 0 })).status,
        200,
      );
      assert.equal(
        (await prisma.task.findUniqueOrThrow({ where: { id: x } })).order,
        0,
      );
      assert.equal(
        (await patch({ taskId: y, columnId: a.id, order: 99 })).status,
        409,
      );
      assert.equal(
        (await prisma.task.findUniqueOrThrow({ where: { id: y } })).columnId,
        b.id,
      );
    },
  );
  await t.test(
    "detail loads on demand and stale edits do not replace the current title",
    async () => {
      const get = () =>
        GET(admin(undefined, "GET", "/?taskId=" + x), { params });
      const before = await (await get()).json();
      assert.equal(before.description, null);
      assert.equal(
        (
          await patch({
            taskId: x,
            expectedUpdatedAt: before.updatedAt,
            title: "Latest",
          })
        ).status,
        200,
      );
      assert.equal(
        (
          await patch({
            taskId: x,
            expectedUpdatedAt: before.updatedAt,
            title: "Stale",
          })
        ).status,
        409,
      );
      assert.equal(
        (await prisma.task.findUniqueOrThrow({ where: { id: x } })).title,
        "Latest",
      );
    },
  );
  await t.test(
    "guests cannot move tasks and nonempty columns are preserved",
    async () => {
      const promote = (role: string) =>
        changeRole(admin({ memberId: peer.id, role }, "PATCH"), { params });
      assert.equal((await promote("GUEST")).status, 200);
      assert.equal(
        (
          await PATCH(
            member(
              {
                taskId: x,
                columnId: b.id,
                expectedUpdatedAt: new Date().toISOString(),
              },
              "PATCH",
            ),
            {
              params,
            },
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await deleteColumn(admin(undefined, "DELETE", "/?columnId=" + a.id), {
            params,
          })
        ).status,
        409,
      );
      assert.equal(
        (await prisma.task.findUniqueOrThrow({ where: { id: x } })).columnId,
        a.id,
      );
      assert.equal((await promote("MEMBER")).status, 200);
    },
  );
  await t.test("removed members stop receiving task updates", async () => {
    const ctx = { params: Promise.resolve({ ...(await params), taskId: y }) };
    assert.equal(
      (await comment(member({ content: "Following" }), ctx)).status,
      201,
    );
    assert.equal(
      (
        await remove(admin(undefined, "DELETE", "/?memberId=" + peer.id), {
          params,
        })
      ).status,
      200,
    );
    assert.equal(
      (await comment(admin({ content: "Internal" }), ctx)).status,
      201,
    );
    assert.equal(
      await prisma.notification.count({ where: { userId: peer.id } }),
      0,
    );
    assert.equal(
      (await prisma.task.findUniqueOrThrow({ where: { id: y } })).assigneeId,
      null,
    );
    assert.equal((await patch({ taskId: y, assigneeId: peer.id })).status, 403);
    await assert.rejects(
      prisma.task.update({ where: { id: y }, data: { assigneeId: peer.id } }),
    );
  });
  await t.test("failed invite delivery allows a replacement", async () => {
    // Never call a live mail service from the test process.
    const old = process.env.SMTP_DISABLED;
    process.env.SMTP_DISABLED = "1";
    try {
      const email = "test-" + suffix + "@example.invalid";
      const send = () => invite(admin({ email }), { params });
      assert.equal((await send()).status, 502);
      assert.equal((await send()).status, 502);
      assert.equal(
        await prisma.orgInvite.count({
          where: { orgId: team.id, email, expiresAt: { gt: new Date() } },
        }),
        0,
      );
    } finally {
      if (old === undefined) delete process.env.SMTP_DISABLED;
      else process.env.SMTP_DISABLED = old;
    }
  });
  await t.test(
    "reset delivery is claimed once and only a digest is stored",
    async () => {
      await prisma.user.update({
        where: { id: user.id },
        data: { resetMailAt: new Date(), resetAttempts: 0 },
      });
      const deliveries: string[] = [];
      async function send(to: string, token: string) {
        if (to === user.email) deliveries.push(token);
      }
      await Promise.all([deliverResets(send), deliverResets(send)]);
      assert.equal(deliveries.length, 1);
      const record = await prisma.user.findUniqueOrThrow({
        where: { id: user.id },
      });
      assert.equal(record.resetToken, digest(deliveries[0]));
      assert.equal(record.resetMailAt, null);
    },
  );
  await t.test(
    "large boards limit each column and load all summaries on demand",
    async () => {
      const large = await prisma.project.create({
        data: {
          name: "Large board",
          orgId: team.id,
          columns: {
            create: [
              { name: "Ready", order: 0 },
              { name: "Done", order: 1 },
            ],
          },
        },
        include: { columns: true },
      });
      await prisma.task.createMany({
        data: large.columns.flatMap((column) =>
          Array.from({ length: 51 }, (_, order) => ({
            projectId: large.id,
            columnId: column.id,
            order,
            title: "Card " + order,
            description: "Details should load separately",
          })),
        ),
      });
      const context = {
        params: Promise.resolve({ orgSlug, projectId: large.id }),
      };
      for (const full of [false, true]) {
        const response = await boardSummary(
          admin(undefined, "GET", full ? "/?all=1" : "/"),
          context,
        );
        assert.equal(response.status, 200);
        const { columns } = await response.json();
        assert.equal(columns.length, 2);
        for (const column of columns) {
          assert.equal(column.total, 51);
          assert.equal(column.tasks.length, full ? 51 : 50);
          assert.equal(column.tasks.at(-1).title, full ? "Card 50" : "Card 49");
          assert.ok(!("description" in column.tasks[0]));
        }
      }
    },
  );
  await t.test("logout revokes the session", async () => {
    assert.equal(await getUserId(admin()), user.id);
    assert.equal((await logout(admin())).status, 200);
    assert.equal(await getUserId(admin()), null);
  });
});
