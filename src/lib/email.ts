import nodemailer from "nodemailer";
import { z } from "zod";
import { gmailOptions } from "./gmail.mjs";

type Message = {
  to: string;
  path: "/verify-email" | "/reset-password" | "/invite";
  token: string;
  subject: string;
  heading: string;
  body: string;
  action: string;
  note: string;
};

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function send(message: Message) {
  const options = gmailOptions();
  const address = z.email().max(254).safeParse(message.to);
  if (!address.success) throw new Error("Invalid email recipient");

  const origin = process.env.NEXT_PUBLIC_APP_URL;
  if (!origin) throw new Error("Set NEXT_PUBLIC_APP_URL before sending email.");
  const link = new URL(message.path, origin);
  if (link.origin !== origin || !["https:", "http:"].includes(link.protocol))
    throw new Error("Invalid application origin");
  link.searchParams.set("token", message.token);

  const transport = nodemailer.createTransport(options);
  try {
    const result = await transport.sendMail({
      from: { name: "DevScale", address: options.auth.user },
      to: { name: "", address: address.data },
      subject: message.subject,
      text: [
        message.heading,
        message.body,
        message.action + "\n" + link.href,
        message.note,
      ].join("\n\n"),
      html: `
        <div style="font-family: system-ui, sans-serif; max-width: 480px; margin: auto; padding: 32px; color: #1f2937">
          <h2>${escapeHtml(message.heading)}</h2>
          <p style="line-height: 1.6">${escapeHtml(message.body)}</p>
          <a href="${escapeHtml(link.href)}" style="display: inline-block; background: #4f46e5; color: white; padding: 12px 22px; border-radius: 8px; text-decoration: none; margin: 12px 0">${escapeHtml(message.action)}</a>
          <p style="color: #596478; font-size: 14px">${escapeHtml(message.note)}</p>
        </div>
      `,
    });
    if (result.accepted.length !== 1 || result.rejected.length)
      throw new Error("Recipient was not accepted");
  } catch {
    // Keep private SMTP responses and one-time links out of logs and API errors.
    throw new Error("Email delivery failed");
  } finally {
    transport.close();
  }
}

export function sendVerificationEmail(to: string, token: string) {
  return send({
    to,
    token,
    path: "/verify-email",
    subject: "Verify your DevScale email",
    heading: "Welcome to DevScale",
    body: "Confirm your email address to finish setting up your account.",
    action: "Verify email",
    note: "This link expires in 24 hours. If you didn't create an account, you can ignore this email.",
  });
}

export function sendPasswordResetEmail(to: string, token: string) {
  return send({
    to,
    token,
    path: "/reset-password",
    subject: "Reset your DevScale password",
    heading: "Reset your password",
    body: "Use the link below to choose a new password for your DevScale account.",
    action: "Reset password",
    note: "This link expires in one hour. If you didn't request it, you can ignore this email.",
  });
}

export function sendOrgInviteEmail(to: string, orgName: string, token: string) {
  const workspace = orgName.replace(/[\r\n]+/g, " ").trim();
  return send({
    to,
    token,
    path: "/invite",
    subject: "Join " + workspace + " on DevScale",
    heading: "Workspace invitation",
    body: "You've been invited to join " + workspace + " on DevScale.",
    action: "Accept invitation",
    note: "This invitation expires in seven days. Sign in with the invited email address.",
  });
}
