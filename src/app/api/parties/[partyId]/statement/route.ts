import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { requireBusinessAccess } from "@/lib/tenant";
import {
  addMoney,
  computeNetBalance,
  getBalanceDirection,
  MoneyDecimal,
  serializeMoney,
  subMoney,
  toMoney,
} from "@/lib/money";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { uuidSchema } from "@/lib/validators/common";
import { partyStatementQuerySchema } from "@/lib/validators/party";

type RouteContext = { params: Promise<{ partyId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  try {
    const user = await requireAuth();
    const { partyId } = await context.params;
    const validPartyId = uuidSchema.parse(partyId);
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = partyStatementQuerySchema.parse(rawParams);

    await requireBusinessAccess(user.id, query.businessId);

    const [business, party] = await Promise.all([
      prisma.business.findUniqueOrThrow({
        where: { id: query.businessId },
        select: {
          id: true,
          name: true,
          phone: true,
          gstin: true,
          upiId: true,
          currency: true,
          address: true,
        },
      }),
      prisma.party.findFirst({
        where: { id: validPartyId, businessId: query.businessId },
        select: {
          id: true,
          name: true,
          phone: true,
          type: true,
          notes: true,
        },
      }),
    ]);

    if (!party) {
      throw new AppError(404, "PARTY_NOT_FOUND", "Party not found.");
    }

    const dateFilter =
      query.from || query.to
        ? {
            transactionDate: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {};

    const transactions = await prisma.transaction.findMany({
      where: {
        businessId: query.businessId,
        partyId: party.id,
        isDeleted: false,
        ...dateFilter,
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
        creator: { select: { name: true } },
      },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
    });

    let running = new MoneyDecimal(0);
    let totalGave = new MoneyDecimal(0);
    let totalGot = new MoneyDecimal(0);

    const rows = transactions.map((tx) => {
      const amount = toMoney(tx.amount);
      if (tx.type === "GAVE") {
        totalGave = addMoney(totalGave, amount);
        running = addMoney(running, amount);
      } else {
        totalGot = addMoney(totalGot, amount);
        running = subMoney(running, amount);
      }

      return {
        id: tx.id,
        businessId: tx.businessId,
        partyId: tx.partyId,
        type: tx.type,
        amount: serializeMoney(amount),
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
        runningBalance: serializeMoney(running.abs()),
        runningDirection: getBalanceDirection(running),
      };
    });

    return ok({
      business,
      party,
      dateRange: {
        from: query.from ? query.from.toISOString() : null,
        to: query.to ? query.to.toISOString() : null,
      },
      summary: computeNetBalance(totalGave, totalGot),
      rows,
    });
  } catch (error) {
    return handleApiError(error, "GET /api/parties/[partyId]/statement");
  }
}
