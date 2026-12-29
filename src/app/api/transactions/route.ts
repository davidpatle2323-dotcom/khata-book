import { type NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { serializeMoney } from "@/lib/money";
import { AppError, created, handleApiError, ok } from "@/lib/api-response";
import {
  createTransactionSchema,
  listTransactionsQuerySchema,
} from "@/lib/validators/transaction";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = listTransactionsQuerySchema.parse(rawParams);

    await requireBusinessAccess(user.id, query.businessId);

    const where: Prisma.TransactionWhereInput = {
      businessId: query.businessId,
      ...(query.includeDeleted ? {} : { isDeleted: false }),
      ...(query.partyId ? { partyId: query.partyId } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(query.paymentMode ? { paymentMode: query.paymentMode } : {}),
      ...(query.from || query.to
        ? {
            transactionDate: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      prisma.transaction.count({ where }),
      prisma.transaction.findMany({
        where,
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
        orderBy: [{ transactionDate: "desc" }, { createdAt: "desc" }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return ok(
      items.map((tx) => ({
        id: tx.id,
        businessId: tx.businessId,
        partyId: tx.partyId,
        partyName: tx.party.name,
        partyType: tx.party.type,
        type: tx.type,
        amount: serializeMoney(tx.amount),
        paymentMode: tx.paymentMode,
        note: tx.note,
        billNumber: tx.billNumber,
        receiptUrl: tx.receiptUrl,
        transactionDate: tx.transactionDate.toISOString(),
        isDeleted: tx.isDeleted,
        createdBy: tx.createdBy,
        createdByName: tx.creator.name,
        createdAt: tx.createdAt.toISOString(),
        updatedAt: tx.updatedAt.toISOString(),
      })),
      {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      }
    );
  } catch (error) {
    return handleApiError(error, "GET /api/transactions");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const meta = getClientMeta(request);
    await enforceRateLimit("api", `tx:create:${user.id}`);
    const body = await request.json();
    const input = createTransactionSchema.parse(body);

    await requireBusinessAccess(user.id, input.businessId, ["OWNER", "MANAGER"]);

    const txRecord = await prisma.$transaction(async (tx) => {
      const party = await tx.party.findFirst({
        where: {
          id: input.partyId,
          businessId: input.businessId,
          isArchived: false,
        },
        select: { id: true, name: true, type: true },
      });

      if (!party) {
        throw new AppError(404, "PARTY_NOT_FOUND", "Party not found in this khata.");
      }

      const createdTx = await tx.transaction.create({
        data: {
          businessId: input.businessId,
          partyId: party.id,
          type: input.type,
          amount: new Prisma.Decimal(input.amount),
          paymentMode: input.paymentMode,
          note: input.note ?? null,
          billNumber: input.billNumber ?? null,
          receiptUrl: input.receiptUrl ?? null,
          transactionDate: input.transactionDate ?? new Date(),
          createdBy: user.id,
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
          entityId: createdTx.id,
          action: "CREATE",
          newValue: {
            partyId: party.id,
            partyName: party.name,
            type: createdTx.type,
            amount: serializeMoney(createdTx.amount),
            paymentMode: createdTx.paymentMode,
            note: createdTx.note,
            billNumber: createdTx.billNumber,
            transactionDate: createdTx.transactionDate.toISOString(),
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return { createdTx, party };
    });

    return created({
      id: txRecord.createdTx.id,
      businessId: txRecord.createdTx.businessId,
      partyId: txRecord.createdTx.partyId,
      partyName: txRecord.party.name,
      partyType: txRecord.party.type,
      type: txRecord.createdTx.type,
      amount: serializeMoney(txRecord.createdTx.amount),
      paymentMode: txRecord.createdTx.paymentMode,
      note: txRecord.createdTx.note,
      billNumber: txRecord.createdTx.billNumber,
      receiptUrl: txRecord.createdTx.receiptUrl,
      transactionDate: txRecord.createdTx.transactionDate.toISOString(),
      isDeleted: txRecord.createdTx.isDeleted,
      createdBy: txRecord.createdTx.createdBy,
      createdByName: user.name,
      createdAt: txRecord.createdTx.createdAt.toISOString(),
      updatedAt: txRecord.createdTx.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "POST /api/transactions");
  }
}
