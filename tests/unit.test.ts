import { moveTask } from "../src/app/(dashboard)/dashboard/[orgSlug]/projects/[projectId]/move-task";
import type { Project } from "../src/app/(dashboard)/dashboard/[orgSlug]/projects/[projectId]/types";
import { taskActivity } from "../src/app/api/orgs/[orgSlug]/projects/[projectId]/tasks/activity";
import { readBody, maxBodyBytes } from "../src/lib/body";
import test from "node:test";
import assert from "node:assert/strict";
import { destination } from "../src/lib/destination";
import { insertAt } from "../src/lib/order";
import {
  updateTaskSchema,
  registerSchema,
  inviteMemberSchema,
} from "../src/lib/validators";
import { generateRandomToken, digest } from "../src/lib/auth";

test("blank description permits assignment edits", () => {
  assert.ok(
    updateTaskSchema.safeParse({
      description: null,
      assigneeId: null,
      expectedUpdatedAt: new Date().toISOString(),
    }).success,
  );
  assert.equal(updateTaskSchema.safeParse({ description: 123 }).success, false);
});

test("return paths are internal", () => {
  assert.equal(destination("https://outside.invalid/"), "/dashboard");
  assert.equal(destination("/invite?token=test"), "/invite?token=test");
});

test("movement keeps unique IDs and preserves input", () => {
  const ids = ["A", "B", "C"];
  assert.deepEqual(insertAt(ids, "C", 0), ["C", "A", "B"]);
  assert.deepEqual(insertAt(ids, "D", 3), ["A", "B", "C", "D"]);
  assert.throws(() => insertAt(ids, "B", 5));
  assert.deepEqual(ids, ["A", "B", "C"]);
});

test("one-time links store digests", () => {
  const raw = generateRandomToken();
  assert.match(raw, /^[0-9a-f]{64}$/);
  assert.notEqual(digest(raw), raw);
});

test("passwords must fit the bcrypt byte limit", () => {
  assert.equal(
    registerSchema.shape.password.safeParse("Example1" + "é".repeat(33))
      .success,
    false,
  );
});

test("streamed input has the same byte limit without a declared length", async () => {
  const req = new Request("http://localhost/", {
    method: "POST",
    body: JSON.stringify({ value: "é".repeat(maxBodyBytes) }),
  });
  assert.equal(req.headers.get("content-length"), null);
  assert.equal((await readBody(req)).status, 413);
});

test("email normalization, unique labels and required versions", () => {
  assert.equal(
    inviteMemberSchema.parse({ email: " Test@Example.com " }).email,
    "test@example.com",
  );
  assert.deepEqual(
    updateTaskSchema.parse({
      expectedUpdatedAt: new Date().toISOString(),
      labels: ["bug", " bug "],
    }).labels,
    ["bug"],
  );
  assert.equal(
    updateTaskSchema.safeParse({ title: "No version" }).success,
    false,
  );
});

test("task history keeps the displayed position and omits private description text", () => {
  const previous = {
    title: "Release",
    priority: "MEDIUM" as const,
    dueDate: null,
    labels: ["web"],
    description: "First draft",
    order: 2,
    assignee: null,
  };
  const task = {
    ...previous,
    order: 0,
    description: "Revised",
    assignee: { name: "Anu" },
  };
  const move = {
    previous,
    task,
    moving: true,
    removed: false,
    source: "Ready",
    target: "Done",
  };
  assert.deepEqual(taskActivity(move), {
    action: "TASK_MOVED",
    details:
      "moved Release from Ready #3 to Done #1 (assignee from none to Anu, description changed)",
  });
  assert.deepEqual(taskActivity({ ...move, previous: null }), {
    action: "TASK_CREATED",
    details: "created Release in Done",
  });
  assert.deepEqual(taskActivity({ ...move, moving: false, removed: true }), {
    action: "TASK_DELETED",
    details: "deleted Release",
  });
  assert.deepEqual(taskActivity({ ...move, moving: false, task: previous }), {
    action: "TASK_UPDATED",
    details: "edited Release",
  });
});

test("drag preview moves one card without changing the saved board or losing hidden counts", () => {
  const task = {
    id: "1",
    columnId: "ready",
    title: "Publish",
    labels: [],
    priority: "HIGH",
    assignee: null,
    dueDate: null,
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
  const project: Project = {
    id: "project",
    name: "Launch",
    description: null,
    version: 7,
    role: "MEMBER",
    columns: [
      {
        id: "ready",
        name: "Ready",
        color: "#111111",
        isBacklog: false,
        total: 60,
        tasks: [task],
      },
      {
        id: "done",
        name: "Done",
        color: "#222222",
        isBacklog: false,
        total: 0,
        tasks: [],
      },
    ],
  };
  const preview = moveTask(
    project,
    task,
    { droppableId: "ready", index: 0 },
    { droppableId: "done", index: 0 },
  );
  assert.deepEqual(
    preview.columns.map((column) => column.total),
    [59, 1],
  );
  assert.deepEqual(preview.columns[0].tasks, []);
  assert.deepEqual(preview.columns[1].tasks, [{ ...task, columnId: "done" }]);
  assert.equal(project.columns[0].tasks[0].columnId, "ready");
  assert.equal(project.columns[1].tasks.length, 0);
  assert.equal(preview.version, project.version);
});
