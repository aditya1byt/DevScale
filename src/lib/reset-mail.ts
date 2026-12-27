import { digest, generateRandomToken } from "./auth";
import { sendPasswordResetEmail } from "./email";
import { prisma } from "./prisma";

// One pending request per account. Only a digest of the link is stored.
// A crashed worker leaves a time-limited claim, so the next run can retry it.
export async function deliverResets(send = sendPasswordResetEmail) {
  const now = Date.now();
  const jobs = await prisma.user.findMany({
    where: { resetMailAt: { lte: new Date(now) } },
    take: 10,
    orderBy: { resetMailAt: "asc" },
    select: { id: true, email: true, resetMailAt: true, resetAttempts: true },
  });
  for (const job of jobs) {
    const token = generateRandomToken();
    const hash = digest(token);
    const last = job.resetAttempts >= 2;
    const claim = await prisma.user.updateMany({
      where: {
        id: job.id,
        resetMailAt: job.resetMailAt,
        resetAttempts: job.resetAttempts,
      },
      data: {
        resetMailAt: last ? null : new Date(now + 120000),
        resetAttempts: { increment: 1 },
        resetToken: hash,
        resetTokenExpiry: new Date(now + 3600000),
      },
    });
    if (!claim.count) continue;
    try {
      await send(job.email, token);
    } catch {
      console.error(
        last
          ? "Reset delivery failed after three attempts"
          : "Reset delivery failed. Retry scheduled.",
      );
      continue;
    }
    await prisma.user.updateMany({
      where: { id: job.id, resetToken: hash },
      data: { resetMailAt: null, resetAttempts: 0 },
    });
  }
}
