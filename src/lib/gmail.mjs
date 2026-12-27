import { z } from "zod";

// Shared by the server and CLI checks. Read credentials only when needed.
export function gmailOptions(env = process.env) {
  if (env.SMTP_DISABLED === "1")
    throw new Error("Email delivery is disabled by SMTP_DISABLED.");
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS?.replace(/\s/g, "");
  if (!user || !z.email().max(254).safeParse(user).success)
    throw new Error("Set SMTP_USER to the full Gmail address.");
  if (!pass || !/^[a-zA-Z0-9]{16}$/.test(pass))
    throw new Error("Set SMTP_PASS to the 16-character Google app password.");

  return {
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
