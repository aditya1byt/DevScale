DO $$
BEGIN
 IF (SELECT count(*) FROM "Task")<>2 OR NOT EXISTS (SELECT FROM "Task" WHERE id='x' AND "assigneeId"='u1' AND "order"=0) OR NOT EXISTS (SELECT FROM "Task" WHERE id='y' AND "assigneeId" IS NULL AND "order"=1)
 OR EXISTS(SELECT FROM "User" WHERE "verificationToken" IS NOT NULL OR "resetToken" IS NOT NULL)
 OR EXISTS(SELECT FROM "OrgInvite" WHERE "expiresAt">=(now() AT TIME ZONE 'UTC')) THEN RAISE EXCEPTION 'legacy upgrade checks failed'; END IF;
END $$;
