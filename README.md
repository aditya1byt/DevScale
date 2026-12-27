# DevScale

A collaborative Kanban app built with Next.js, TypeScript and PostgreSQL. Teams can organize projects into columns, assign tasks, discuss work and see changes from other tabs.

## Try it locally

Use Node.js 24, npm and an **empty local PostgreSQL database** named `devscale_test`. For an existing installation, read [the upgrade guide](UPGRADE.md) first.

1. Install dependencies with `npm ci`.
2. In a new checkout, copy `.env.example` to `.env`. Set `DATABASE_URL` and make `NEXT_PUBLIC_APP_URL` match the browser origin exactly, including the port. The default is http://localhost:3000.
3. Set `SMTP_DISABLED=1` for an offline demo. Registration and sign-in work locally. Verification, password recovery and invitations require email delivery.
4. Run the following from the project root.

~~~sh
npx prisma generate
npx prisma migrate deploy
npm run dev
~~~

In PowerShell, use `npm.cmd` and `npx.cmd` if script execution is restricted. Restart the server after changing environment variables.

## Demo walkthrough

1. Register, sign in and create a workspace and project.
2. Add two tasks. Set a priority, assignee, label and due date.
3. Move a card with the grip, or focus the grip and use Space, arrow keys and Space. Reload to see the stored order.
4. Open the same board in two tabs. Edit a task in both and save one version. The other tab keeps its draft and offers to load the new version.
5. Check the project activity and filter by assignee or label. Clear filters to drag again.

## Design decisions

| Problem | Implementation |
| --- | --- |
| Access | PostgreSQL stores a digest of each seven-day session. A private cookie and a matching in-memory request value identify API calls. Workspace roles are checked on the server. |
| Simultaneous edits | Task details come from one snapshot. Edits and deletes include the version the user saw. A stale write returns HTTP 409 so the user can review the newer version. |
| Drag and drop | The UI moves a card immediately. A database transaction validates the board version, updates the affected positions and records activity. The UI reloads the saved order after a conflict. |
| Live updates | Server-sent events tell React Query which data to refresh. Comments and activity load in pages of 30. Boards initially request 50 cards per column and load all summaries on demand for filtering. |
| Data integrity | Database constraints keep tasks in their own project's columns. Membership triggers validate assignees and clear assignments when someone leaves. Deleting a task removes its linked notifications. |

Admins manage membership and settings. Members edit boards and tasks. Guests can read and comment. Only the author can edit a comment. An author or workspace admin can delete it. Joining a workspace requires an invitation for the signed-in user's verified address.

## Project layout

- `src/app/(dashboard)` contains workspace screens, board lanes, task forms and discussion feeds.
- `src/app/api` contains Next.js route handlers. `src/lib` contains validation, session, email and permission helpers.
- `src/hooks` handles client state, cached requests and live updates.
- `prisma` contains the database schema and ordered SQL migrations.
- `tests` contains unit, database, HTTP, browser and upgrade tests.

## Testing

Use a disposable local database. Set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `SMTP_DISABLED=1` in the test shell and server shell. The test commands use the shell environment. Stop the development server before building.

~~~sh
npm run lint
npm run typecheck
npm test
npm run test:db
npm run build
npm start
~~~

In a second terminal with the same environment, run the following.

~~~sh
npm run test:http
npx playwright install chromium
npm run test:browser
~~~

GitHub Actions also checks an upgrade from a populated test database. The database suite verifies that rejected column changes leave the board version and activity history intact. The browser tests cover keyboard drag and drop, concurrent edits, draft preservation, comment deletion after a slow save, recovery from a simulated server outage and a narrow viewport. See [release checks](CHECKLIST.md) for manual tests.

## Scope and trade-offs

DevScale is intended for small teams on one persistent Node process. Live events use a process-local event emitter. Multiple replicas would need shared delivery. Full-board search loads all task summaries, so performance on very large boards still needs benchmarking. Backlog is a designated column. The app does not implement sprint planning or file uploads.

## Gmail SMTP

The server uses Nodemailer for verification, verification resends, password resets and workspace invitations. It connects to smtp.gmail.com over TLS on port 465. The sender is DevScale at the address in SMTP_USER. No custom email domain or Resend key is needed.

1. Turn on [Google 2-Step Verification](https://support.google.com/accounts/answer/185833) and create a dedicated [Google app password](https://myaccount.google.com/apppasswords) for DevScale. Some managed accounts restrict this option.
2. In your private .env file set SMTP_USER to the full Gmail address and SMTP_PASS to the 16-character app password. Spaces in the generated password are accepted. Keep these server-side. Never use your normal account password. Omit SMTP_DISABLED or set it to 0 for delivery.
3. Run npm run check:smtp to test encrypted login without sending email or touching the database. Success confirms authentication only. Restart the app after changing settings.
4. For recipients outside your computer, set NEXT_PUBLIC_APP_URL to a reachable HTTPS origin before building. A localhost link only works on the machine running DevScale. A hosting provider's HTTPS address works for this purpose.

Password reset requests are stored in PostgreSQL and claimed by the Node process every 15 seconds. Failed sends retry up to three attempts in total. Only a digest of the one-time link is persisted. Keep the worker running and monitor mail failures.

For deployment, read [UPGRADE.md](UPGRADE.md). See [DEPENDENCIES.md](DEPENDENCIES.md) for the package inventory.
