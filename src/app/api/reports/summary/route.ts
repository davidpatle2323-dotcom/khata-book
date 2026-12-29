import { type NextRequest } from "next/server";
import type Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { requireBusinessAccess } from "@/lib/tenant";
import { addMoney, computeNetBalance, MoneyDecimal, serializeMoney, toMoney } from "@/lib/money";
import { handleApiError, ok } from "@/lib/api-response";
import { reportSummaryQuerySchema } from "@/lib/validators/report";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = reportSummaryQuerySchema.parse(rawParams);

    const access = await requireBusinessAccess(user.id, query.businessId);

    const dateFilter =
      query.from || query.to
        ? {
            transactionDate: {
              ...(query.from ? { gte: query.from } : {}),
              ...(query.to ? { lte: query.to } : {}),
            },
          }
        : {};

    const [groupedByParty, partyCount] = await Promise.all([
      prisma.transaction.groupBy({
        by: ["partyId", "type"],
        where: {
          businessId: query.businessId,
          isDeleted: false,
          party: { isArchived: false },
          ...dateFilter,
        },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      prisma.party.count({
        where: { businessId: query.businessId, isArchived: false },
      }),
    ]);

    const perParty = new Map<string, { gave: Decimal; got: Decimal }>();
    let transactionCount = 0;

    for (const row of groupedByParty) {
      const entry = perParty.get(row.partyId) ?? {
        gave: new MoneyDecimal(0),
        got: new MoneyDecimal(0),
      };
      if (row.type === "GAVE") entry.gave = addMoney(entry.gave, toMoney(row._sum.amount));
      if (row.type === "GOT") entry.got = addMoney(entry.got, toMoney(row._sum.amount));
      transactionCount += row._count._all;
      perParty.set(row.partyId, entry);
    }

    // Sum per-party receivable/payable balances cleanly (just like Khata Book)
    let totalYouWillGet = new MoneyDecimal(0);
    let totalYouWillGive = new MoneyDecimal(0);

    for (const entry of perParty.values()) {
      const net = entry.gave.minus(entry.got);
      if (net.gt(0)) {
        totalYouWillGet = addMoney(totalYouWillGet, net);
      } else if (net.lt(0)) {
        totalYouWillGive = addMoney(totalYouWillGive, net.abs());
      }
    }

    const summary = computeNetBalance(totalYouWillGet, totalYouWillGive);

    return ok({
      businessId: query.businessId,
      currency: access.currency,
      totalYouWillGet: serializeMoney(totalYouWillGet),
      totalYouWillGive: serializeMoney(totalYouWillGive),
      netBalance: summary.netBalance,
      absoluteBalance: summary.absoluteBalance,
      direction: summary.direction,
      partyCount,
      transactionCount,
    });
  } catch (error) {
    return handleApiError(error, "GET /api/reports/summary");
  }
}
