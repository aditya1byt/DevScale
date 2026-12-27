import { gmailOptions } from "../src/lib/gmail.mjs";

// Read-only checks. Never print credentials or contact the configured services.
const problems = [];
function url(name) {
  try {
    return new URL(process.env[name]);
  } catch {
    return null;
  }
}
const app = url("NEXT_PUBLIC_APP_URL");
if (
  !app ||
  app.protocol !== "https:" ||
  app.origin !== process.env.NEXT_PUBLIC_APP_URL ||
  ["localhost", "127.0.0.1", "[::1]"].includes(app.hostname) ||
  app.hostname.endsWith(".invalid")
) {
  problems.push(
    "Set NEXT_PUBLIC_APP_URL to the canonical public HTTPS origin without a path or trailing slash.",
  );
}
const db = url("DATABASE_URL");
if (
  !db ||
  !["postgres:", "postgresql:"].includes(db.protocol) ||
  !db.hostname ||
  db.pathname.length < 2 ||
  db.pathname === "/devscale_test"
) {
  problems.push(
    "Set DATABASE_URL to a PostgreSQL application database outside the test environment.",
  );
}
try {
  gmailOptions();
} catch (error) {
  problems.push(error.message);
}
for (const problem of problems) console.error(problem);
if (problems.length) process.exitCode = 1;
else
  console.log(
    "Configuration format passed. Verify database access, backups, HTTPS and actual mail delivery separately.",
  );
