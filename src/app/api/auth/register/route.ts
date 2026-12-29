import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/password";
import { attachSessionCookie, createSessionForUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientMeta } from "@/lib/tenant";
import { AppError, created, handleApiError } from "@/lib/api-response";
import { registerSchema } from "@/lib/validators/auth";

export async function POST(request: NextRequest) {
  try {
    const meta = getClientMeta(request);
    await enforceRateLimit("auth", `register:${meta.ipAddress}`);

    const body = await request.json();
    const input = registerSchema.parse(body);

    const existingConditions: Array<{ email?: string; phone?: string }> = [];
    if (input.email) existingConditions.push({ email: input.email });
    if (input.phone) existingConditions.push({ phone: input.phone });

    const existing = await prisma.user.findFirst({
      where: { OR: existingConditions },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(
        409,
        "USER_EXISTS",
        "An account with this email or phone number already exists."
      );
    }

    const passwordHash = await hashPassword(input.password);
    const businessPhone = input.businessPhone || input.phone || "+910000000000";

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email ?? null,
          phone: input.phone ?? null,
          passwordHash,
          role: "OWNER",
          preferredLanguage: input.preferredLanguage,
          lastLoginAt: new Date(),
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          role: true,
          preferredLanguage: true,
        },
      });

      const business = await tx.business.create({
        data: {
          ownerId: user.id,
          name: input.businessName,
          phone: businessPhone,
          currency: "INR",
        },
        select: {
          id: true,
          name: true,
          phone: true,
          currency: true,
          gstin: true,
          upiId: true,
          address: true,
          isArchived: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: business.id,
          entityType: "BUSINESS",
          entityId: business.id,
          action: "CREATE",
          newValue: {
            name: business.name,
            phone: business.phone,
            currency: business.currency,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return { user, business };
    });

    const token = await createSessionForUser(result.user);
    const response = created({
      user: result.user,
      business: {
        ...result.business,
        role: "OWNER",
        isOwner: true,
        createdAt: result.business.createdAt.toISOString(),
      },
    });
    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/register");
  }
}
