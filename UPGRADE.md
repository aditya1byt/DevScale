# DevScale upgrade and rollback

**Hold public access until the checklist passes.** The production database has not been inspected or changed. These instructions assume that it contains important data. The only completed rehearsal used fabricated rows on a disposable PostgreSQL 18 server.

## Retire the earlier review copy

Use the corrected 0002_integrity migration from this release. The original Phase 4 ZIP compared a workspace ID with a project ID when checking memberships. It could erase valid assignments. This release compares the workspace on the membership with the workspace on the project. A local restore reproduced the issue and then passed with the correction. tests/legacy.sql and tests/assert-upgrade.sql keep that case in the CI workflow.

If someone already applied the original migration, stop here. Preserve the current database and migration history. Restore a pre-upgrade backup into a private database. Compare task IDs and prior owners to current memberships. Review subsequent edits with the team and prepare a separate forward repair. Reapplying a corrected file cannot recover information that has already been cleared. Never edit the migration history table by hand.

## 1. Prepare the host

Use one long-running Node 24 process. Build with the full locked dependency set. Configure the following privately on the host.

| Name | Value |
| --- | --- |
| NEXT_PUBLIC_APP_URL | Exact public HTTPS origin without trailing slash. Use the same origin at build time and runtime. |
| SMTP_USER | The full Gmail address used for authentication and as the sender. |
| SMTP_PASS | A dedicated Google app password stored in host secrets. |
| DATABASE_URL | PostgreSQL connection with the correct database, schema and provider TLS settings. Keep migration privileges separate from runtime privileges. |

The new session system does not use the previous JWT signing keys. Keep old release secrets in a secure rollback store until the rollback period ends. Never upload .env, database dumps or host logs with the code.

~~~sh
npm ci
npm run check:production
npx prisma generate
npm run typecheck
npm run lint
npm test
npm run build
~~~

Enable [Google 2-Step Verification](https://support.google.com/accounts/answer/185833) and create a dedicated app password. Allow outbound encrypted SMTP to smtp.gmail.com on port 465. Leave SMTP_DISABLED unset or set it to 0 for delivery. Run npm run check:smtp on the target host to verify authentication without sending a message. Test actual delivery separately in controlled mailboxes. Review [Gmail sending limits](https://support.google.com/mail/answer/22839) against the expected volume before rollout.

The configuration check validates format locally. It cannot confirm ownership, delivery, database permissions or backups. Do not start the new release against an old schema. The build command never runs migrations. Test database scripts belong only on disposable databases.

## 2. Take and restore a backup

Arrange maintenance time and a communication plan. Save the currently deployed application and configuration. Verify the database name, role, migration history, backups, restore time and ability to stop writes. Record counts and your last safe recovery time. Prefer a provider snapshot with point-in-time recovery when available.

For a PostgreSQL logical backup, configure local libpq service names in your protected PostgreSQL service file and use a password manager or protected password file. The names below stand for the source, a new empty private clone, and a separate empty reference database. Confirm each points at its intended target. Run backup commands from a protected location outside the source tree. Store the dump encrypted. Stop on any error.

~~~sh
pg_dump --format=custom --dbname=service=devscale_source --file=before.dump
pg_restore --list before.dump
pg_restore --exit-on-error --no-owner --no-acl --dbname=service=devscale_clone before.dump
~~~

The clone commands omit ownership and grants. Preserve the real roles, extensions, permissions and provider settings separately for a full restore. Check the restored contents and runtime access. Disable email and external job runners in the isolated environment. See the PostgreSQL guides for [backup](https://www.postgresql.org/docs/18/app-pgdump.html) and [restore](https://www.postgresql.org/docs/18/app-pgrestore.html).

## 3. Confirm the baseline on the clone

**Already using migrations 0001 through 0003?** Verify the recorded migrations and compare the schema against a reference at the same migration level. Skip baseline resolution. Run scripts/preflight.sql before deploying 0004. Resolve any email collisions manually with the owners. The migration will stop on collisions. After verifying the clone, continue with step 4.

**Upgrading from the original schema?** Create the reference schema by running 0001_baseline only against the empty reference database. Compare schema-only exports, including foreign keys, constraints, indexes, functions and defaults. Ignore only understood administrative differences. Use scripts/preflight.sql to record counts, valid assignments and affected IDs. Treat the output as private.

~~~sh
psql -X -v ON_ERROR_STOP=1 -d service=devscale_reference -f prisma/migrations/0001_baseline/migration.sql
pg_dump --schema-only --no-owner --no-privileges --dbname=service=devscale_reference --file=reference.sql
pg_dump --schema-only --no-owner --no-privileges --dbname=service=devscale_clone --file=clone.sql
psql -X -v ON_ERROR_STOP=1 -d service=devscale_clone -f scripts/preflight.sql
~~~

Point DATABASE_URL at the verified clone using its direct migration connection in a dedicated shell. Prisma reads DATABASE_URL independently of the psql service names. Confirm the host and database printed by Prisma. Never run migrate reset, db push, migrate dev or the initial table-creation SQL on a populated instance.

- If the clone matches 0001 exactly and has no prior migration history, record the baseline once with the command below. This tells Prisma that the original tables already exist. See [Prisma baselining](https://www.prisma.io/docs/orm/v7/prisma-migrate/workflows/baselining).
- If it already has an identical recorded baseline, skip the resolve command.
- If it has a different history, schema drift, unresolved failures, missing tables or a changed migration checksum, stop. Reconcile the history and plan a database-specific upgrade on the clone.
- Resolve every card and column project mismatch with the owner first. Review inactive assignments, reserved workspace slugs, missing admins, historical notifications and duplicate order positions. The migration does not decide which project should own a mismatched task.

~~~sh
npx prisma migrate resolve --applied 0001_baseline
~~~

## 4. Rehearse then cut over

0002_integrity adds sessions and a database check tying each task to the correct project and column. It retires refresh, recovery and verification tokens, expires outstanding invitations, clears assignments outside the workspace and normalizes card order by prior position then ID. Existing users must sign in again. Admins reissue invitations. Users request fresh reset or verification emails as needed.

0003_lookup_indexes adds indexes for recovery, verification and pending invitations. It removes duplicate indexes while retaining unique constraints.

0004_board_safety normalizes addresses, adds board versions, marks the first existing Backlog per project, links task notifications and adds membership triggers, lookup indexes and shared rate counters. It requires permission to create triggers and functions. 0005_reset_delivery adds persistent scheduling for password reset messages. Deploy these changes with the matching application because the edit, delete and registration contracts changed.

Schema changes can block writes. Measure elapsed time, lock waits, disk use and counts on the restored copy.

Only after the baseline step is settled, run these commands on the clone.

~~~sh
npx prisma migrate deploy
npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
psql -X -v ON_ERROR_STOP=1 -d service=devscale_clone -f scripts/preflight.sql
~~~

Require no schema differences, no mismatches and matching counts for users, memberships, projects, columns, cards and comments. Compare the full list of valid task and assignee pairs before and after. Verify the saved ordering, active membership access, new sessions and expired old links. Run the [release checklist](CHECKLIST.md) privately.

For the real cutover, stop all old processes and writes, take a fresh recoverable backup, recheck the live state and repeat only the rehearsed steps. Explicitly select the live migration connection and matching live service name for verification. Do not run fixtures or automated database tests on the live system. Leave traffic closed while validating. Start the new app with runtime privileges.

~~~sh
npm start -- -H 127.0.0.1 -p 3000
~~~

This command assumes a reverse proxy on the same host. Configure the process manager to restart the single process on failure. Terminate HTTPS at the proxy, preserve the host and original protocol, enforce a 64 KiB request limit on JSON endpoints and set source-based rate limits. Exclude query strings, cookies, request bodies and authorization headers from logs. Disable shared caching on authenticated routes. For /api/events disable buffering, transformation and compression and allow at least 90 seconds of upstream inactivity. See [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting).

Monitor /api/health for HTTP 200, API errors, timeouts, database connection usage and mail failures. Confirm the probe returns 503 when the database is unavailable in staging. PostgreSQL stores the rate counters. Keep one application process for live event delivery. Monitor queued reset mail and failed delivery attempts. Schedule backups and restore drills. In a maintenance job with an appropriate role, periodically remove expired sessions.

~~~sql
DELETE FROM "Session" WHERE "expiresAt" < (CURRENT_TIMESTAMP AT TIME ZONE 'UTC');
~~~

## 5. Roll back if any check fails

Keep writes paused. Record the failing migration or request and preserve a snapshot of the failed state. Restore the verified pre-cutover backup to a separate instance. Confirm counts, valid assignments, grants and application access. Reconnect the matching previous app and configuration only after reviewing the security exposure of that version. Keep it private if unsafe. If traffic had already resumed, reconcile post-cutover writes before switching to the restored copy. A code-only rollback cannot restore deleted tokens, assignments or database columns.
