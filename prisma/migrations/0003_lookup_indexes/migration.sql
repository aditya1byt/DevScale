BEGIN;
CREATE INDEX "User_resetToken_idx" ON "User"("resetToken");
CREATE INDEX "User_verificationToken_idx" ON "User"("verificationToken");
CREATE INDEX "OrgInvite_orgId_email_accepted_expiresAt_idx" ON "OrgInvite"("orgId","email","accepted","expiresAt");
-- The unique constraints already index email, slug and token.
DROP INDEX "User_email_idx";
DROP INDEX "Organization_slug_idx";
DROP INDEX "OrgInvite_token_idx";
DROP INDEX "OrgInvite_orgId_idx";
COMMIT;
