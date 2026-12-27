import { readBody } from "@/lib/body";
import { allowed, throttled } from "@/lib/limits";
import { getUserId } from "@/lib/session";
import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { digest, generateRandomToken } from "@/lib/auth";
import { checkPermission } from "@/lib/rbac";
import { inviteMemberSchema } from "@/lib/validators";
import { sendOrgInviteEmail } from "@/lib/email";
import { apiError, apiSuccess, validationError } from "@/lib/api-response";

type Params = { params: Promise<{ orgSlug: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const userId = await getUserId(req);
  if (!userId) return apiError("Unauthorized", 401);

  const { orgSlug } = await params;
  const org = await prisma.organization.findUnique({
    where: { slug: orgSlug },
  });
  if (!org) return apiError("Organization not found", 404);

  const isAdmin = await checkPermission(userId, org.id, "ADMIN");
  if (!isAdmin) return apiError("Only admins can invite members", 403);

  const input = await readBody(req);
  if (input instanceof Response) return input;
  const body = input ?? {};
  const parsed = inviteMemberSchema.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  if (!(await allowed("invite", userId, 12))) return throttled();
  const { email, role } = parsed.data;
  const token = generateRandomToken();
  const invite = await prisma.$transaction(async (tx) => {
    // Serialize invitations for this organization before checking active links.
    await tx.organization.update({
      where: { id: org.id },
      data: { updatedAt: new Date() },
    });
    if (
      !(await tx.orgMembership.findFirst({
        where: {
          orgId: org.id,
          userId,
          role: "ADMIN",
          user: { emailVerified: true },
        },
      }))
    )
      return "Verify your email and check your administrator role first.";
    if (
      await tx.orgMembership.findFirst({
        where: { orgId: org.id, user: { email } },
      })
    )
      return "User is already a member";
    if (
      await tx.orgInvite.findFirst({
        where: {
          email,
          orgId: org.id,
          accepted: false,
          expiresAt: { gt: new Date() },
        },
      })
    )
      return "An active invitation already exists for this email";
    return tx.orgInvite.create({
      data: {
        email,
        role,
        token: digest(token),
        orgId: org.id,
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    });
  });
  if (typeof invite === "string")
    return apiError(invite, invite.startsWith("Verify") ? 403 : 409);
  try {
    await sendOrgInviteEmail(email, org.name, token);
  } catch {
    await prisma.orgInvite.updateMany({
      where: { id: invite.id, accepted: false },
      data: { expiresAt: new Date() },
    });
    return apiError("The email could not be delivered. Please try again.", 502);
  }
  return apiSuccess({ id: invite.id, email, role }, 201);
}
