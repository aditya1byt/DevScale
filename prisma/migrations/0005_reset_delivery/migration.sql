ALTER TABLE "User" ADD COLUMN "resetMailAt" TIMESTAMP(3), ADD COLUMN "resetAttempts" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "User_resetMailAt_idx" ON "User"("resetMailAt");
