-- Run on a private restored copy using psql -X -v ON_ERROR_STOP=1.
-- Contains no data changes. Keep any exported IDs private.
BEGIN READ ONLY;

SELECT current_database() AS database_name, current_user AS database_role,
       current_setting('TimeZone') AS database_time_zone,
       to_regclass('public._prisma_migrations') AS migration_history;

SELECT (SELECT count(*) FROM "User") AS accounts,
       (SELECT count(*) FROM "Organization") AS workspaces,
       (SELECT count(*) FROM "OrgMembership") AS memberships,
       (SELECT count(*) FROM "Project") AS projects,
       (SELECT count(*) FROM "Column") AS columns,
       (SELECT count(*) FROM "Task") AS tasks,
       (SELECT count(*) FROM "Comment") AS comments;

-- Resolve every mismatched parent with its owner before migration.
SELECT t.id, t."columnId", t."projectId", c."projectId" AS column_project
FROM "Task" t LEFT JOIN "Column" c ON c.id=t."columnId"
WHERE c."projectId" IS DISTINCT FROM t."projectId";

-- The migration clears only the following assignments.
SELECT t.id, t."assigneeId", p."orgId"
FROM "Task" t JOIN "Project" p ON p.id=t."projectId"
WHERE t."assigneeId" IS NOT NULL AND NOT EXISTS (
 SELECT 1 FROM "OrgMembership" m
 WHERE m."orgId"=p."orgId" AND m."userId"=t."assigneeId"
) ORDER BY t.id;

-- Save this ordered list privately before and after the upgrade. It must match.
SELECT t.id, t."assigneeId" FROM "Task" t
JOIN "Project" p ON p.id=t."projectId"
JOIN "OrgMembership" m ON m."orgId"=p."orgId" AND m."userId"=t."assigneeId"
ORDER BY t.id;

-- Review teams without an administrator or with a reserved route.
SELECT o.id,o.slug FROM "Organization" o
WHERE o.slug='profile' OR NOT EXISTS (
 SELECT 1 FROM "OrgMembership" m WHERE m."orgId"=o.id AND m.role='ADMIN'
);

SELECT "columnId", "order", count(*) FROM "Task"
GROUP BY "columnId","order" HAVING count(*)>1;
SELECT count(*) AS active_invitations FROM "OrgInvite"
WHERE NOT accepted AND "expiresAt" > (now() AT TIME ZONE 'UTC');
SELECT count(*) AS links_to_replace FROM "User"
WHERE "verificationToken" IS NOT NULL OR "resetToken" IS NOT NULL;

-- Resolve duplicate account IDs before email normalization.
SELECT array_agg(id) AS conflicting_user_ids FROM "User"
GROUP BY lower(trim(email)) HAVING count(*) > 1;
COMMIT;
