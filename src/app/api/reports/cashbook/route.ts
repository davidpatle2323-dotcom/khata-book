import { type NextRequest } from "next/server";
import type Decimal from "decimal.js";
import { endOfDay, endOfMonth, startOfDay, startOfMonth } from "date-fns";
import type { PaymentMode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { requireBusinessAccess } from "@/lib/tenant";
import { addMoney, MoneyDecimal, serializeMoney, subMoney, toMoney } from "@/lib/money";
import { handleApiError, ok } from "@/lib/api-response";
import { cashbookQuerySchema } from "@/lib/validators/report";

const ALL_MODES: PaymentMode[] = ["CASH", "UPI", "BANK", "OTHER"];

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = cashbookQuerySchema.parse(rawParams);

    await requireBusinessAccess(user.id, query.businessId);

    const anchor = query.date ?? new Date();
    const from =
      query.from ??
      (query.period === "monthly" ? startOfMonth(anchor) : startOfDay(anchor));
    const to =
      query.to ??
      (query.period === "monthly" ? endOfMonth(anchor) : endOfDay(anchor));

    const where = {
      businessId: query.businessId,
      isDeleted: false,
      transactionDate: { gte: from, lte: to },
      ...(query.paymentMode ? { paymentMode: query.paymentMode } : {}),
    };

    const [grouped, entries] = await Promise.all([
      prisma.transaction.groupBy({
        by: ["paymentMode", "type"],
        where,
        _sum: { amount: true },
        _count: { _all: true },
      }),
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
        take: 200,
      }),
    ]);

    const modeMap = new Map<
      PaymentMode,
      { cashIn: Decimal; cashOut: Decimal }
    >();
    for (const mode of ALL_MODES) {
      modeMap.set(mode, { cashIn: new MoneyDecimal(0), cashOut: new MoneyDecimal(0) });
    }

    let totalIn = new MoneyDecimal(0);
    let totalOut = new MoneyDecimal(0);
    let transactionCount = 0;

    for (const row of grouped) {
      const bucket = modeMap.get(row.paymentMode)!;
      const sum = toMoney(row._sum.amount);
      if (row.type === "GOT") {
        bucket.cashIn = addMoney(bucket.cashIn, sum);
        totalIn = addMoney(totalIn, sum);
      } else {
        bucket.cashOut = addMoney(bucket.cashOut, sum);
        totalOut = addMoney(totalOut, sum);
      }
      transactionCount += row._count._all;
    }

    return ok({
      period: query.period,
      from: from.toISOString(),
      to: to.toISOString(),
      cashIn: serializeMoney(totalIn),
      cashOut: serializeMoney(totalOut),
      netCash: serializeMoney(subMoney(totalIn, totalOut)),
      transactionCount,
      byPaymentMode: ALL_MODES.map((mode) => {
        const b = modeMap.get(mode)!;
        return {
          paymentMode: mode,
          cashIn: serializeMoney(b.cashIn),
          cashOut: serializeMoney(b.cashOut),
          net: serializeMoney(subMoney(b.cashIn, b.cashOut)),
        };
      }),
      entries: entries.map((tx) => ({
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
    });
  } catch (error) {
    return handleApiError(error, "GET /api/reports/cashbook");
  }
}
