import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { prisma } from "../../src/lib/prisma";

const suffix = randomUUID();
const email = suffix + "@example.invalid";
const team = "Team " + suffix;
const password = "Example1" + suffix;
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

test.beforeAll(() => {
  const db = new URL(process.env.DATABASE_URL!);
  const app = new URL(process.env.NEXT_PUBLIC_APP_URL!);
  for (const host of [db.hostname, app.hostname])
    expect(["127.0.0.1", "localhost"]).toContain(host);
  expect(db.pathname).toBe("/devscale_test");
  expect(process.env.SMTP_DISABLED).toBe("1");
});
test.afterEach(async () => {
  if (process.env.SMTP_DISABLED !== "1" || !process.env.DATABASE_URL) return;
  const db = new URL(process.env.DATABASE_URL);
  if (
    !["127.0.0.1", "localhost"].includes(db.hostname) ||
    db.pathname !== "/devscale_test"
  )
    return;
  await prisma.organization.deleteMany({
    where: { name: team, members: { some: { user: { email } } } },
  });
  await prisma.user.deleteMany({ where: { email } });
});

test.afterAll(async () => {
  await prisma.$disconnect();
});

async function createBoard(page: Page) {
  await page.goto("/register");
  await page.locator("#name").fill("Test Reviewer");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await button(page, "Create account").click();
  await page.waitForURL("**/login?**");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await button(page, "Sign in").click();
  await button(page, "New workspace").click();
  await page.locator("input[name=name]").fill(team);
  await button(page, "Create workspace").click();
  await page.getByRole("link", { name: "Go to projects" }).click();
  await button(page, "New project").click();
  await page.locator("input[name=name]").fill("Release");
  await button(page, "Create project").click();
  await button(page, "Add task to Backlog").click();
  await page.locator("input[name=title]").fill("Alpha");
  await page
    .locator("dialog")
    .getByRole("button", { name: "Add task" })
    .click();
  const card = page.locator(".task-name").first();
  await expect(card).toHaveText("Alpha");
  return card;
}

test("keep a comment draft across task saves and wait for edits before deleting", async ({
  page,
}) => {
  const card = await createBoard(page);
  await card.click();
  const draft = page.getByRole("textbox", { name: "Add comment" });
  await draft.fill("Check the release");
  await page.locator("input[name=title]").fill("Beta");
  await button(page, "Save changes").click();
  await expect(card).toHaveText("Beta");
  await expect(button(page, "Save changes")).toBeEnabled();
  await expect(button(page, "Load latest")).toHaveCount(0);
  await expect(draft).toHaveValue("Check the release");
  await button(page, "Send comment").click();
  await button(page, "Edit comment").click();
  await page.getByRole("textbox", { name: "Edit comment" }).fill("Released");

  let release!: () => void;
  const hold = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/comments/*", async (route) => {
    if (route.request().method() === "PATCH") await hold;
    await route.continue();
  });
  const remove = button(page, "Delete comment");
  try {
    await button(page, "Save comment").click();
    await expect(remove).toBeDisabled();
    await expect(button(page, "Edit comment")).toBeDisabled();
    await expect(button(page, "Cancel edit")).toBeDisabled();
  } finally {
    release();
  }
  await expect(page.getByText("Released", { exact: true })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await remove.click();
  await expect(page.getByText("No comments yet.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No comments yet.")).toBeVisible();
  await expect(page.locator("input[name=title]")).toHaveValue("Beta");
});

test("create, move, edit concurrently and recover from a failed refresh", async ({
  page,
  context,
}) => {
  const card = await createBoard(page);
  await page.locator(".drag-handle").first().focus();
  await page.keyboard.press("Space");
  await expect(page.locator('[data-dragging="true"]')).toHaveCount(1);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator('.lane:has([data-over="true"]) h2')).toHaveText(
    "To Do",
  );
  const moved = page.waitForResponse(
    (r) =>
      r.url().endsWith("/tasks") && r.request().method() === "PATCH" && r.ok(),
  );
  await page.keyboard.press("Space");
  await moved;
  await page.reload();
  await expect(page.locator(".lane").nth(1).locator(".task-name")).toHaveText(
    "Alpha",
  );
  const peer = await context.newPage();
  await peer.goto(page.url());
  await peer.locator(".task-name").first().click();
  await peer.locator("input[name=title]").fill("New title");

  // Hold the board response while the newer detail arrives first.
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const board = "**/api/orgs/*/projects/*";
  await page.route(board, async (route) => {
    await gate;
    await route.continue();
  });
  await page.route(
    "**/tasks?taskId=*",
    async (route) => {
      await button(peer, "Save changes").click();
      await expect(peer.locator("#update-task")).toHaveCount(0);
      await route.continue();
    },
    { times: 1 },
  );
  await card.click();
  await expect(page.locator("input[name=title]")).toHaveValue("New title");
  release();
  await expect(button(page, "Save changes")).toBeEnabled();
  await page.unroute(board);
  const description = page.locator("textarea[name=description]");
  await description.fill("Keep my draft");
  await page.route(board, (route) =>
    route.fulfill({ status: 503, json: { error: "temporary outage" } }),
  );
  await peer.locator(".task-name").first().click();
  await expect(button(peer, "Save changes")).toBeEnabled();
  await peer.locator("input[name=title]").fill("Peer edit");
  await button(peer, "Save changes").click();
  await expect(page.locator("dialog [role=alert]")).toContainText("draft");
  await expect(description).toHaveValue("Keep my draft");
  await page.unroute(board);
  await page.locator("dialog").getByText("Retry").click();
  await expect(button(page, "Save changes")).toBeDisabled();
  await expect(button(page, "Load latest")).toBeEnabled();
  page.once("dialog", (d) => d.accept());
  await button(page, "Load latest").click();
  await expect(page.locator("input[name=title]")).toHaveValue("Peer edit");
  await description.fill("Saved description");
  await button(page, "Save changes").click();
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.reload();
  await expect(card).toHaveText("Peer edit");
  await page.setViewportSize({ width: 320, height: 720 });
  await expect(page.locator(".board-scroll")).toBeVisible();
  expect(
    await page
      .locator("main")
      .evaluate((main) => getComputedStyle(main).overflow),
  ).toBe("clip");
  await card.click();
  await expect(description).toHaveValue("Saved description");
  await page.locator("input[name=title]").fill("   ");
  await button(page, "Save changes").click();
  await expect(page.locator("dialog [role=alert]")).toBeVisible();
  await expect(page.locator("dialog [role=alert]")).toBeInViewport();
  await peer.close();
});
