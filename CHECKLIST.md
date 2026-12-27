# Release checks

## Automated

Run the [test commands](README.md#testing) against disposable local PostgreSQL databases. The workflow in .github/workflows/checks.yml also verifies the populated upgrade fixture. Check the current npm audit result before each release.

- Verify installation, Prisma generation, lint, TypeScript and the production build.
- Run unit, offline email, database, HTTP and browser suites.
- Run migration checks on both an empty database and a restored copy. Compare valid assignments, counts and schema differences.
- Never run fixtures on a live database.

## Manual acceptance

- [ ] At 1440, 1024, 768, 390 and 320 pixels wide, open the homepage, sign-in, workspace, project, members, settings and profile screens. Check long names and 200% zoom. Only the board should need horizontal scrolling.
- [ ] Follow the page using Tab and Shift+Tab. Confirm visible focus, a working skip link, announced field names, readable errors, one active navigation item and no hidden controls intercepting focus.
- [ ] Open and dismiss each dialog. Focus starts inside, stays inside while open, and returns to the trigger on Escape. Confirm scrolling reveals all controls and the footer never hides a focused field.
- [ ] Create a workspace, project and several cards. Drag within a column, across columns and into an empty column. Reload and check the exact sequence. Repeat on touch and with the keyboard using Space, arrows and Space on a drag handle. Escape should cancel. The editor Column picker should also work.
- [ ] Filter by title, assignee, priority and label. Confirm drag handles are disabled while filtered. Clear filters and verify ordering. Check the Backlog rows against the Backlog column. Moving a card out removes the row.
- [ ] Edit a title with an empty description. Add a label, assignee, due date and comment. Edit and delete the comment. Confirm activity entries, correct dates and a single assignment notification opening the correct card.
- [ ] Open two sessions. Save competing edits and confirm the stale editor warns before overwriting work. Disconnect and reconnect. Verify live refresh and test sign-out followed by another account on the same browser.
- [ ] Test admin, member, guest and removed-user views. A guest may read and comment. A removed user loses access. A mismatched or unverified account cannot accept an invite.
- [ ] Check empty results, throttling, slow loading, failed saves and offline recovery. Confirm reduced-motion preferences are respected and labels remain understandable without color.

## Production checks

- [ ] Use the corrected release only. Review the actual migration history, backup and restore a private clone, then compare counts and valid owner IDs. Review rollback with the person responsible for the data.
- [ ] Set host secrets privately. Verify the public HTTPS origin, Gmail SMTP login and production environment check before the build. Confirm signup, verification, resend, password reset and invitation delivery in controlled mailboxes.
- [ ] Verify the host runs a single long-lived process. Test the event stream behind the production proxy. Check limits, redacted logs, readiness alerts, failed delivery alerts, backup retention and a real restore drill.
- [ ] Run CI on the committed release and test representative team sizes, very long boards and simultaneous writers. The local run used synthetic data. Test loading more than 50 tasks per column and filtering across the entire board.
- [ ] Record the sign-off decision and rollback contact. Keep access limited until these checks pass.

## Scope

Backlog is a list of cards in the Backlog column. The release adds no sprint scheduling, file storage, third-party integrations or custom workflow engine. The activity feed is a project history. It records movement, changes to task metadata, column actions and comment operations. It intentionally omits the previous text of descriptions and comments. It is not an immutable compliance archive.
