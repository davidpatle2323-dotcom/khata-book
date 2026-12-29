import { type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { serializeMoney } from "@/lib/money";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";
import { updateTransactionSchema } from "@/lib/validators/transaction";

type RouteContext = { params: Promise<{ transactionId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { transactionId } = await context.params;
    const validId = uuidSchema.parse(transactionId);
    const businessId = uuidSchema.parse(
      request.nextUrl.searchParams.get("businessId")
    );

    await requireBusinessAccess(user.id, businessId);

    const record = await prisma.transaction.findFirst({
      where: { id: validId, businessId },
      select: {
        id: true,
        businessId: true,
        partyId: true,
        type: true,
        amount: true,
        paymentMode: true,
        note: true,
        billNumber: true,
        receiptUrl: true,
        transactionDate: true,
        isDeleted: true,
        createdBy: true,
        createdAt: true,
        updatedAt: true,
        party: { select: { name: true, type: true } },
        creator: { select: { name: true } },
      },
    });

    if (!record) {
      throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
    }

    return ok({
      ...record,
      amount: serializeMoney(record.amount),
      partyName: record.party.name,
      partyType: record.party.type,
      createdByName: record.creator.name,
      transactionDate: record.transactionDate.toISOString(),
      createdAt: record.createdAt.toISOString(),
      updatedAt: record.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "GET /api/transactions/[transactionId]");
  }
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { transactionId } = await context.params;
    const validId = uuidSchema.parse(transactionId);
    const meta = getClientMeta(request);
    const body = await request.json();
    const input = updateTransactionSchema.parse(body);

    await requireBusinessAccess(user.id, input.businessId, ["OWNER", "MANAGER"]);

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: {
          id: validId,
          businessId: input.businessId,
          isDeleted: false,
        },
      });

      if (!existing) {
        throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
      }

      const next = await tx.transaction.update({
        where: { id: existing.id },
        data: {
          ...(input.type !== undefined ? { type: input.type } : {}),
          ...(input.amount !== undefined
            ? { amount: new Prisma.Decimal(input.amount) }
            : {}),
          ...(input.paymentMode !== undefined
            ? { paymentMode: input.paymentMode }
            : {}),
          ...(input.note !== undefined ? { note: input.note } : {}),
          ...(input.billNumber !== undefined
            ? { billNumber: input.billNumber }
            : {}),
          ...(input.receiptUrl !== undefined
            ? { receiptUrl: input.receiptUrl }
            : {}),
          ...(input.transactionDate !== undefined
            ? { transactionDate: input.transactionDate }
            : {}),
          updatedBy: user.id,
        },
        select: {
          id: true,
          businessId: true,
          partyId: true,
          type: true,
          amount: true,
          paymentMode: true,
          note: true,
          billNumber: true,
          receiptUrl: true,
          transactionDate: true,
          isDeleted: true,
          createdBy: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId: input.businessId,
          entityType: "TRANSACTION",
          entityId: existing.id,
          action: "UPDATE",
          oldValue: {
            type: existing.type,
            amount: serializeMoney(existing.amount),
            paymentMode: existing.paymentMode,
            note: existing.note,
            billNumber: existing.billNumber,
            receiptUrl: existing.receiptUrl,
            transactionDate: existing.transactionDate.toISOString(),
          },
          newValue: {
            type: next.type,
            amount: serializeMoney(next.amount),
            paymentMode: next.paymentMode,
            note: next.note,
            billNumber: next.billNumber,
            receiptUrl: next.receiptUrl,
            transactionDate: next.transactionDate.toISOString(),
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
      amount: serializeMoney(updated.amount),
      transactionDate: updated.transactionDate.toISOString(),
      createdAt: updated.createdAt.toISOString(),
      updatedAt: updated.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "PATCH /api/transactions/[transactionId]");
  }
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { transactionId } = await context.params;
    const validId = uuidSchema.parse(transactionId);
    const businessId = uuidSchema.parse(
      request.nextUrl.searchParams.get("businessId")
    );
    const meta = getClientMeta(request);

    await requireBusinessAccess(user.id, businessId, ["OWNER", "MANAGER"]);

    await prisma.$transaction(async (tx) => {
      const existing = await tx.transaction.findFirst({
        where: { id: validId, businessId, isDeleted: false },
      });

      if (!existing) {
        throw new AppError(404, "TRANSACTION_NOT_FOUND", "Transaction not found.");
      }

      await tx.transaction.update({
        where: { id: existing.id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedBy: user.id,
        },
      });

      await tx.auditLog.create({
        data: {
          businessId,
          entityType: "TRANSACTION",
          entityId: existing.id,
          action: "DELETE",
          oldValue: {
            partyId: existing.partyId,
            type: existing.type,
            amount: serializeMoney(existing.amount),
            paymentMode: existing.paymentMode,
            note: existing.note,
            billNumber: existing.billNumber,
            transactionDate: existing.transactionDate.toISOString(),
            isDeleted: false,
          },
          newValue: { isDeleted: true },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });
    });

    return ok({ deleted: true, id: validId });
  } catch (error) {
    return handleApiError(error, "DELETE /api/transactions/[transactionId]");
  }
}
