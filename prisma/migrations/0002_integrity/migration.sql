BEGIN;
-- Fail closed if legacy project/column pairs disagree. Review those rows separately.
-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT "Task_columnId_fkey";

-- AlterTable
ALTER TABLE "User" DROP COLUMN "refreshToken",
ADD COLUMN     "verificationExpires" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Session" (
    "digest" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("digest")
);

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Column_id_projectId_key" ON "Column"("id", "projectId");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_columnId_projectId_fkey" FOREIGN KEY ("columnId", "projectId") REFERENCES "Column"("id", "projectId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Retire plaintext one-time tokens. Offer fresh links after deployment.
UPDATE "User" SET "verificationToken"=NULL, "resetToken"=NULL, "resetTokenExpiry"=NULL;
UPDATE "OrgInvite" SET "expiresAt"=LEAST("expiresAt", (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '1 second') WHERE NOT "accepted";
UPDATE "Task" t SET "assigneeId"=NULL FROM "Project" p
 WHERE p.id=t."projectId" AND t."assigneeId" IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM "OrgMembership" m WHERE m."orgId"=p."orgId" AND m."userId"=t."assigneeId");
WITH ranked AS (
 SELECT id,(row_number() OVER (PARTITION BY "columnId" ORDER BY "order",id)-1)::int AS pos FROM "Task"
) UPDATE "Task" t SET "order"=ranked.pos FROM ranked WHERE t.id=ranked.id;
COMMIT;
