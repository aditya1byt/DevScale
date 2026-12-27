import nodemailer from "nodemailer";
import { gmailOptions } from "../src/lib/gmail.mjs";

// Authenticate once without submitting an email or connecting to PostgreSQL.
async function check() {
  let options;
  try {
    options = gmailOptions();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  const transport = nodemailer.createTransport(options);
  try {
    await transport.verify();
    console.log("Gmail SMTP authentication succeeded. No email was sent.");
  } catch (error) {
    // SMTP responses can contain private account details.
    console.error(
      error.code === "EAUTH"
        ? "Gmail declined authentication. Check the address, 2-Step Verification and app password."
        : "Gmail SMTP verification failed. Check outbound TLS access to smtp.gmail.com on port 465.",
    );
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}

await check();
