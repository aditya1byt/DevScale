export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.SMTP_DISABLED !== "1" &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  ) {
    const { deliverResets } = await import("./lib/reset-mail");
    setInterval(() => {
      void deliverResets().catch(() =>
        console.error("Reset mail queue unavailable"),
      );
    }, 15000).unref();
  }
}
