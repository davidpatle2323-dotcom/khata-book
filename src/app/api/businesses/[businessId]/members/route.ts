import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { enforceRateLimit } from "@/lib/rate-limit";
import { AppError, created, handleApiError, ok } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";
import { addMemberSchema, removeMemberSchema } from "@/lib/validators/business";

type RouteContext = { params: Promise<{ businessId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    await requireBusinessAccess(user.id, validId, ["OWNER", "MANAGER"]);

    const members = await prisma.businessMember.findMany({
      where: { businessId: validId, isActive: true },
      select: {
        id: true,
        userId: true,
        role: true,
        isActive: true,
        createdAt: true,
        user: {
          select: { name: true, email: true, phone: true },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    return ok(
      members.map((m) => ({
        id: m.id,
        userId: m.userId,
        name: m.user.name,
        email: m.user.email,
        phone: m.user.phone,
        role: m.role,
        isActive: m.isActive,
        createdAt: m.createdAt.toISOString(),
      }))
    );
  } catch (error) {
    return handleApiError(error, "GET /api/businesses/[businessId]/members");
  }
}

export async function POST(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    await requireBusinessAccess(user.id, validId, ["OWNER"]);

    const meta = getClientMeta(request);
    await enforceRateLimit("auth", `invite:${user.id}`);
    const body = await request.json();
    const input = addMemberSchema.parse(body);

    const conditions: Array<{ email?: string; phone?: string }> = [];
    if (input.email) conditions.push({ email: input.email });
    if (input.phone) conditions.push({ phone: input.phone });

    const staffUser = await prisma.user.findFirst({
      where: { OR: conditions, isActive: true },
      select: { id: true, name: true, email: true, phone: true },
    });

    if (!staffUser) {
      throw new AppError(
        404,
        "STAFF_USER_NOT_FOUND",
        "No registered user found with that email or phone number."
      );
    }

    if (staffUser.id === user.id) {
      throw new AppError(400, "INVALID_MEMBER", "Owner is already part of this khata.");
    }

    const member = await prisma.$transaction(async (tx) => {
      const upserted = await tx.businessMember.upsert({
        where: {
          businessId_userId: {
            businessId: validId,
            userId: staffUser.id,
          },
        },
        update: { role: input.role, isActive: true },
        create: {
          businessId: validId,
          userId: staffUser.id,
          role: input.role,
          isActive: true,
        },
        select: {
          id: true,
          userId: true,
          role: true,
          isActive: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: validId,
          entityType: "BUSINESS_MEMBER",
          entityId: upserted.id,
          action: "CREATE",
          newValue: {
            userId: staffUser.id,
            name: staffUser.name,
            role: upserted.role,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return upserted;
    });

    return created({
      id: member.id,
      userId: member.userId,
      name: staffUser.name,
      email: staffUser.email,
      phone: staffUser.phone,
      role: member.role,
      isActive: member.isActive,
      createdAt: member.createdAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "POST /api/businesses/[businessId]/members");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    await requireBusinessAccess(user.id, validId, ["OWNER"]);

    const meta = getClientMeta(request);
    await enforceRateLimit("auth", `invite:${user.id}`);
    const body = await request.json();
    const input = removeMemberSchema.parse(body);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.businessMember.findFirst({
        where: { id: input.memberId, businessId: validId, isActive: true },
        select: { id: true, userId: true, role: true },
      });

      if (!existing) {
        throw new AppError(404, "MEMBER_NOT_FOUND", "Staff member not found.");
      }

      await tx.businessMember.update({
        where: { id: existing.id },
        data: { isActive: false },
      });

      await tx.auditLog.create({
        data: {
          businessId: validId,
          entityType: "BUSINESS_MEMBER",
          entityId: existing.id,
          action: "DELETE",
          oldValue: { userId: existing.userId, role: existing.role, isActive: true },
          newValue: { isActive: false },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });
    });

    return ok({ removed: true, memberId: input.memberId });
  } catch (error) {
    return handleApiError(error, "DELETE /api/businesses/[businessId]/members");
  }
}
