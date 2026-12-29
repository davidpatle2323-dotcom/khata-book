import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { addMoney, computeNetBalance, MoneyDecimal, toMoney } from "@/lib/money";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";
import { updatePartySchema } from "@/lib/validators/party";

type RouteContext = { params: Promise<{ partyId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { partyId } = await context.params;
    const validPartyId = uuidSchema.parse(partyId);
    const businessId = uuidSchema.parse(
      request.nextUrl.searchParams.get("businessId")
    );

    await requireBusinessAccess(user.id, businessId);

    const party = await prisma.party.findFirst({
      where: { id: validPartyId, businessId },
      select: {
        id: true,
        businessId: true,
        name: true,
        phone: true,
        type: true,
        notes: true,
        isArchived: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!party) {
      throw new AppError(404, "PARTY_NOT_FOUND", "Party not found.");
    }

    const grouped = await prisma.transaction.groupBy({
      by: ["type"],
      where: { businessId, partyId: party.id, isDeleted: false },
      _sum: { amount: true },
      _count: { _all: true },
      _max: { transactionDate: true },
    });

    let gave = new MoneyDecimal(0);
    let got = new MoneyDecimal(0);
    let count = 0;
    let maxDate: Date | null = null;

    for (const row of grouped) {
      if (row.type === "GAVE") gave = addMoney(gave, toMoney(row._sum.amount));
      if (row.type === "GOT") got = addMoney(got, toMoney(row._sum.amount));
      count += row._count._all;
      if (row._max.transactionDate && (!maxDate || row._max.transactionDate > maxDate)) {
        maxDate = row._max.transactionDate;
      }
    }

    return ok({
      ...party,
      ...computeNetBalance(gave, got),
      transactionCount: count,
      lastTransactionAt: maxDate ? maxDate.toISOString() : null,
      createdAt: party.createdAt.toISOString(),
      updatedAt: party.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "GET /api/parties/[partyId]");
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { partyId } = await context.params;
    const validPartyId = uuidSchema.parse(partyId);
    const meta = getClientMeta(request);
    const body = await request.json();
    const input = updatePartySchema.parse(body);

    await requireBusinessAccess(user.id, input.businessId, ["OWNER", "MANAGER"]);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.party.findFirst({
        where: { id: validPartyId, businessId: input.businessId },
      });

      if (!existing) {
        throw new AppError(404, "PARTY_NOT_FOUND", "Party not found.");
      }

      const next = await tx.party.update({
        where: { id: existing.id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(input.isArchived !== undefined
            ? { isArchived: input.isArchived }
            : {}),
        },
        select: {
          id: true,
          businessId: true,
          name: true,
          phone: true,
          type: true,
          notes: true,
          isArchived: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: input.businessId,
          entityType: "PARTY",
          entityId: existing.id,
          action: input.isArchived === true ? "ARCHIVE" : "UPDATE",
          oldValue: {
            name: existing.name,
            phone: existing.phone,
            type: existing.type,
            notes: existing.notes,
            isArchived: existing.isArchived,
          },
          newValue: {
            name: next.name,
            phone: next.phone,
            type: next.type,
            notes: next.notes,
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
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "PATCH /api/parties/[partyId]");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { partyId } = await context.params;
    const validPartyId = uuidSchema.parse(partyId);
    const businessId = uuidSchema.parse(
      request.nextUrl.searchParams.get("businessId")
    );
    const meta = getClientMeta(request);

    await requireBusinessAccess(user.id, businessId, ["OWNER", "MANAGER"]);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.party.findFirst({
        where: { id: validPartyId, businessId },
        select: { id: true, name: true, isArchived: true },
      });

      if (!existing) {
        throw new AppError(404, "PARTY_NOT_FOUND", "Party not found.");
      }

      await tx.party.update({
        where: { id: existing.id },
        data: { isArchived: true },
      });

      await tx.auditLog.create({
        data: {
          businessId,
          entityType: "PARTY",
          entityId: existing.id,
          action: "ARCHIVE",
          oldValue: { isArchived: existing.isArchived },
          newValue: { isArchived: true },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });
    });

    return ok({ archived: true, id: validPartyId });
  } catch (error) {
    return handleApiError(error, "DELETE /api/parties/[partyId]");
  }
}
