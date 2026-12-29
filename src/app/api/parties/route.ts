import { type NextRequest } from "next/server";
import type Decimal from "decimal.js";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientMeta, requireBusinessAccess } from "@/lib/tenant";
import { addMoney, computeNetBalance, MoneyDecimal, toMoney } from "@/lib/money";
import { created, handleApiError, ok } from "@/lib/api-response";
import { createPartySchema, listPartiesQuerySchema } from "@/lib/validators/party";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = listPartiesQuerySchema.parse(rawParams);

    await requireBusinessAccess(user.id, query.businessId);

    const search = query.search?.trim();
    const parties = await prisma.party.findMany({
      where: {
        businessId: query.businessId,
        ...(query.includeArchived ? {} : { isArchived: false }),
        ...(query.type ? { type: query.type } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { phone: { contains: search } },
              ],
            }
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

    const partyIds = parties.map((p) => p.id);

    const [groupedSums, lastTxDates] =
      partyIds.length > 0
        ? await Promise.all([
            prisma.transaction.groupBy({
              by: ["partyId", "type"],
              where: {
                businessId: query.businessId,
                partyId: { in: partyIds },
                isDeleted: false,
              },
              _sum: { amount: true },
              _count: { _all: true },
            }),
            prisma.transaction.groupBy({
              by: ["partyId"],
              where: {
                businessId: query.businessId,
                partyId: { in: partyIds },
                isDeleted: false,
              },
              _max: { transactionDate: true },
            }),
          ])
        : [[], []];

    const totalsMap = new Map<
      string,
      { gave: Decimal; got: Decimal; count: number }
    >();

    for (const row of groupedSums) {
      const entry = totalsMap.get(row.partyId) ?? {
        gave: new MoneyDecimal(0),
        got: new MoneyDecimal(0),
        count: 0,
      };
      const sum = toMoney(row._sum.amount);
      if (row.type === "GAVE") {
        entry.gave = addMoney(entry.gave, sum);
      } else {
        entry.got = addMoney(entry.got, sum);
      }
      entry.count += row._count._all;
      totalsMap.set(row.partyId, entry);
    }

    const lastDateMap = new Map<string, string | null>();
    for (const row of lastTxDates) {
      lastDateMap.set(
        row.partyId,
        row._max.transactionDate ? row._max.transactionDate.toISOString() : null
      );
    }

    let items = parties.map((party) => {
      const totals = totalsMap.get(party.id);
      const balance = computeNetBalance(totals?.gave ?? 0, totals?.got ?? 0);
      return {
        id: party.id,
        businessId: party.businessId,
        name: party.name,
        phone: party.phone,
        type: party.type,
        notes: party.notes,
        isArchived: party.isArchived,
        ...balance,
        lastTransactionAt: lastDateMap.get(party.id) ?? null,
        transactionCount: totals?.count ?? 0,
        createdAt: party.createdAt.toISOString(),
        updatedAt: party.updatedAt.toISOString(),
      };
    });

    if (query.filter !== "ALL") {
      items = items.filter((item) => item.direction === query.filter);
    }

    items.sort((a, b) => {
      if (query.sort === "NAME_ASC") {
        return a.name.localeCompare(b.name);
      }
      if (query.sort === "HIGHEST") {
        const diff = toMoney(b.absoluteBalance).comparedTo(toMoney(a.absoluteBalance));
        return diff !== 0 ? diff : a.name.localeCompare(b.name);
      }
      const timeA = new Date(a.lastTransactionAt ?? a.updatedAt).getTime();
      const timeB = new Date(b.lastTransactionAt ?? b.updatedAt).getTime();
      return timeB - timeA;
    });

    const total = items.length;
    const start = (query.page - 1) * query.limit;
    const paged = items.slice(start, start + query.limit);

    return ok(paged, {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    });
  } catch (error) {
    return handleApiError(error, "GET /api/parties");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const meta = getClientMeta(request);
    await enforceRateLimit("api", `party:create:${user.id}`);
    const body = await request.json();
    const input = createPartySchema.parse(body);

    await requireBusinessAccess(user.id, input.businessId, ["OWNER", "MANAGER"]);

    const party = await prisma.$transaction(async (tx) => {
      const createdParty = await tx.party.create({
        data: {
          businessId: input.businessId,
          name: input.name,
          phone: input.phone ?? null,
          type: input.type,
          notes: input.notes ?? null,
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
          entityId: createdParty.id,
          action: "CREATE",
          newValue: {
            name: createdParty.name,
            phone: createdParty.phone,
            type: createdParty.type,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return createdParty;
    });

    return created({
      ...party,
      ...computeNetBalance(0, 0),
      lastTransactionAt: null,
      transactionCount: 0,
      createdAt: party.createdAt.toISOString(),
      updatedAt: party.updatedAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "POST /api/parties");
  }
}
