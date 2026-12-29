import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { requireBusinessAccess } from "@/lib/tenant";
import { enforceRateLimit } from "@/lib/rate-limit";
import { addMoney, MoneyDecimal, serializeMoney, subMoney, toMoney } from "@/lib/money";
import { csvCell } from "@/lib/sanitize";
import { handleApiError, ok } from "@/lib/api-response";
import { exportReportQuerySchema } from "@/lib/validators/report";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    await enforceRateLimit("export", `export:${user.id}`);

    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = exportReportQuerySchema.parse(rawParams);

    const access = await requireBusinessAccess(user.id, query.businessId);

    const rows = await prisma.transaction.findMany({
      where: {
        businessId: query.businessId,
        isDeleted: false,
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
      },
      select: {
        id: true,
        transactionDate: true,
        type: true,
        amount: true,
        paymentMode: true,
        note: true,
        billNumber: true,
        party: { select: { name: true, phone: true, type: true } },
        creator: { select: { name: true } },
      },
      orderBy: [{ transactionDate: "asc" }, { createdAt: "asc" }],
      take: 5000,
    });

    if (query.format === "csv") {
      const header = [
        "Date",
        "Party",
        "Party Type",
        "Phone",
        "Entry Type",
        "Amount (INR)",
        "Mode",
        "Bill Number",
        "Note",
        "Recorded By",
      ]
        .map(csvCell)
        .join(",");

      const lines = rows.map((row) =>
        [
          row.transactionDate.toISOString(),
          row.party.name,
          row.party.type,
          row.party.phone ?? "",
          row.type === "GAVE" ? "YOU_GAVE" : "YOU_GOT",
          serializeMoney(row.amount),
          row.paymentMode,
          row.billNumber ?? "",
          row.note ?? "",
          row.creator.name,
        ]
          .map(csvCell)
          .join(",")
      );

      const csv = [header, ...lines].join("\r\n");
      const safeBiz = access.businessName.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 30);

      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${safeBiz}_ledger_report.csv"`,
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    let totalGave = new MoneyDecimal(0);
    let totalGot = new MoneyDecimal(0);
    const data = rows.map((row) => {
      const amount = toMoney(row.amount);
      if (row.type === "GAVE") totalGave = addMoney(totalGave, amount);
      else totalGot = addMoney(totalGot, amount);
      return {
        id: row.id,
        transactionDate: row.transactionDate.toISOString(),
        partyName: row.party.name,
        partyType: row.party.type,
        partyPhone: row.party.phone,
        type: row.type,
        amount: serializeMoney(amount),
        paymentMode: row.paymentMode,
        billNumber: row.billNumber,
        note: row.note,
        createdByName: row.creator.name,
      };
    });

    return ok({
      summary: {
        totalGave: serializeMoney(totalGave),
        totalGot: serializeMoney(totalGot),
        netBalance: serializeMoney(subMoney(totalGave, totalGot)),
        count: data.length,
      },
      rows: data,
    });
  } catch (error) {
    return handleApiError(error, "GET /api/reports/export");
  }
}
