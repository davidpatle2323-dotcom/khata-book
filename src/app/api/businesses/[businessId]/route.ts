import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { handleApiError, ok } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";
import { updateBusinessSchema } from "@/lib/validators/business";

type RouteContext = { params: Promise<{ businessId: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    const access = await requireBusinessAccess(user.id, validId);

    const business = await prisma.business.findUniqueOrThrow({
      where: { id: access.businessId },
      select: {
        id: true,
        name: true,
        phone: true,
        gstin: true,
        upiId: true,
        currency: true,
        address: true,
        isArchived: true,
        createdAt: true,
      },
    });

    return ok({
      ...business,
      role: access.role,
      isOwner: access.isOwner,
      createdAt: business.createdAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "GET /api/businesses/[businessId]");
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    const access = await requireBusinessAccess(user.id, validId, ["OWNER"]);

    const meta = getClientMeta(request);
    const body = await request.json();
    const input = updateBusinessSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.business.findUniqueOrThrow({
        where: { id: access.businessId },
        select: {
          id: true,
          name: true,
          phone: true,
          gstin: true,
          upiId: true,
          currency: true,
          address: true,
          isArchived: true,
        },
      });

      const next = await tx.business.update({
        where: { id: access.businessId },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.gstin !== undefined ? { gstin: input.gstin } : {}),
          ...(input.upiId !== undefined ? { upiId: input.upiId } : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.isArchived !== undefined
            ? { isArchived: input.isArchived }
            : {}),
        },
        select: {
          id: true,
          name: true,
          phone: true,
          gstin: true,
          upiId: true,
          currency: true,
          address: true,
          isArchived: true,
          createdAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: access.businessId,
          entityType: "BUSINESS",
          entityId: access.businessId,
          action: input.isArchived === true ? "ARCHIVE" : "UPDATE",
          oldValue: {
            name: existing.name,
            phone: existing.phone,
            gstin: existing.gstin,
            upiId: existing.upiId,
            currency: existing.currency,
            address: existing.address,
            isArchived: existing.isArchived,
          },
          newValue: {
            name: next.name,
            phone: next.phone,
            gstin: next.gstin,
            upiId: next.upiId,
            currency: next.currency,
            address: next.address,
            isArchived: next.isArchived,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return next;
    });

    return ok({
      ...updated,
      role: access.role,
      isOwner: access.isOwner,
      createdAt: updated.createdAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "PATCH /api/businesses/[businessId]");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { businessId } = await context.params;
    const validId = uuidSchema.parse(businessId);
    const access = await requireBusinessAccess(user.id, validId, ["OWNER"]);
    const meta = getClientMeta(request);

    await prisma.$transaction(async (tx) => {
      await tx.business.update({
        where: { id: access.businessId },
        data: { isArchived: true },
      });

      await tx.auditLog.create({
        data: {
          businessId: access.businessId,
          entityType: "BUSINESS",
          entityId: access.businessId,
          action: "ARCHIVE",
          oldValue: { isArchived: false },
          newValue: { isArchived: true },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });
    });

    return ok({ archived: true, id: access.businessId });
  } catch (error) {
    return handleApiError(error, "DELETE /api/businesses/[businessId]");
  }
}
