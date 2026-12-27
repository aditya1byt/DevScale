import assert from "node:assert/strict";
import test from "node:test";
import nodemailer, { type SendMailOptions } from "nodemailer";
import { gmailOptions } from "../src/lib/gmail.mjs";
import {
  sendOrgInviteEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../src/lib/email";

const fake = {
  NODE_ENV: "test" as const,
  SMTP_USER: "sender@example.invalid",
  SMTP_PASS: "abcd efgh ijkl mnop",
  SMTP_DISABLED: "0",
  NEXT_PUBLIC_APP_URL: "https://board.example.invalid",
};

test("Gmail uses TLS and accepts Google's grouped app password", () => {
  const options = gmailOptions(fake);
  assert.equal(options.host, "smtp.gmail.com");
  assert.equal(options.port, 465);
  assert.equal(options.secure, true);
  assert.equal(options.auth.user, fake.SMTP_USER);
  assert.equal(options.auth.pass, "abcdefghijklmnop");
  assert.throws(() => gmailOptions({ ...fake, SMTP_PASS: "" }), /SMTP_PASS/);
  assert.throws(() => gmailOptions({ ...fake, SMTP_USER: "bad" }), /SMTP_USER/);
  assert.throws(
    () => gmailOptions({ ...fake, SMTP_DISABLED: "1" }),
    /disabled/,
  );
});

test("account mail goes to one user with safe links and a plain text alternative", async (t) => {
  const env = process.env;
  process.env = { ...env, ...fake };
  t.after(() => {
    process.env = env;
  });
  const messages: SendMailOptions[] = [];
  const to = "recipient@example.invalid";
  const token = "a+b&c";
  let closed = 0;

  // Replace the transport before invoking any email helper. No network traffic.
  t.mock.method(nodemailer, "createTransport", () => ({
    async sendMail(message: SendMailOptions) {
      messages.push(message);
      return { accepted: [to], rejected: [] };
    },
    close() {
      closed++;
    },
  }));
  await sendVerificationEmail(to, token);
  await sendPasswordResetEmail(to, token);
  await sendOrgInviteEmail(to, "Design <Team> & QA\r\nStudio", token);
  await assert.rejects(
    sendVerificationEmail(to + ", second@example.invalid", token),
    /Invalid email recipient/,
  );
  assert.equal(messages.length, 3);
  assert.equal(closed, 3);
  const paths = ["verify-email", "reset-password", "invite"];
  for (const [index, path] of paths.entries()) {
    const message = messages[index];
    const url = fake.NEXT_PUBLIC_APP_URL + "/" + path + "?token=a%2Bb%26c";
    assert.deepEqual(message.from, {
      name: "DevScale",
      address: fake.SMTP_USER,
    });
    assert.deepEqual(message.to, { name: "", address: to });
    assert.ok(String(message.html).includes('href="' + url + '"'));
    assert.ok(String(message.text).includes(url));
    assert.doesNotMatch(message.subject!, /[\r\n]/);
  }
  assert.match(String(messages[2].html), /Design &lt;Team&gt; &amp; QA Studio/);
});

test("rejected recipients and SMTP errors are reported without private details", async (t) => {
  const env = process.env;
  process.env = { ...env, ...fake };
  t.after(() => {
    process.env = env;
  });
  let closed = 0;
  t.mock.method(nodemailer, "createTransport", () => ({
    async sendMail() {
      if (closed) throw new Error("private server response");
      return { accepted: [], rejected: ["recipient@example.invalid"] };
    },
    close() {
      closed++;
    },
  }));
  for (let i = 0; i < 2; i++) {
    await assert.rejects(
      sendVerificationEmail("recipient@example.invalid", "abc"),
      {
        message: "Email delivery failed",
      },
    );
  }
  assert.equal(closed, 2);
});
