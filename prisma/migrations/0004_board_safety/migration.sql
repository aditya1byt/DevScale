BEGIN;
-- A collision needs a human decision. Never merge two accounts automatically.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "User" GROUP BY lower(trim(email)) HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'Duplicate case-insensitive email addresses. Run scripts/preflight.sql before upgrading.';
  END IF;
END $$;
UPDATE "User" SET email=lower(trim(email)) WHERE email<>lower(trim(email));
UPDATE "OrgInvite" SET email=lower(trim(email)) WHERE email<>lower(trim(email));

ALTER TABLE "Project" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Column" ADD COLUMN "isBacklog" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Column" SET "isBacklog"=true WHERE id IN (
  SELECT DISTINCT ON ("projectId") id FROM "Column"
  WHERE lower(name)='backlog' ORDER BY "projectId","order",id
);

ALTER TABLE "Notification" ADD COLUMN "taskId" TEXT REFERENCES "Task"(id) ON DELETE CASCADE ON UPDATE CASCADE;
UPDATE "Notification" n SET "taskId"=t.id FROM "Task" t
JOIN "Project" p ON p.id=t."projectId" JOIN "Organization" o ON o.id=p."orgId"
WHERE n.link='/dashboard/'||o.slug||'/projects/'||p.id||'?task='||t.id;
CREATE INDEX "Notification_taskId_idx" ON "Notification"("taskId");
CREATE INDEX "Notification_actorId_idx" ON "Notification"("actorId");
CREATE INDEX "ActivityLog_userId_idx" ON "ActivityLog"("userId");

-- Protect assignments even for writes made outside the HTTP handlers.
CREATE FUNCTION check_task_member() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."assigneeId" IS NOT NULL THEN
    PERFORM 1 FROM "OrgMembership" m JOIN "Project" p ON m."orgId"=p."orgId"
    WHERE p.id=NEW."projectId" AND m."userId"=NEW."assigneeId" FOR KEY SHARE OF m;
    IF NOT FOUND THEN RAISE EXCEPTION 'Assignee is not a workspace member' USING ERRCODE='23503'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER task_member BEFORE INSERT OR UPDATE OF "assigneeId","projectId" ON "Task"
FOR EACH ROW EXECUTE FUNCTION check_task_member();

CREATE FUNCTION clear_member_tasks() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Task" t SET "assigneeId"=NULL, "updatedAt"=clock_timestamp() AT TIME ZONE 'UTC'
  FROM "Project" p WHERE t."projectId"=p.id AND p."orgId"=OLD."orgId" AND t."assigneeId"=OLD."userId";
  RETURN OLD;
END $$;
CREATE TRIGGER member_removed AFTER DELETE ON "OrgMembership"
FOR EACH ROW EXECUTE FUNCTION clear_member_tasks();

CREATE TABLE "RateLimit" (
  "key" TEXT PRIMARY KEY,
  "hits" INTEGER NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "RateLimit_expiresAt_idx" ON "RateLimit"("expiresAt");
COMMIT;
