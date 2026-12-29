import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { requireBusinessAccess } from "@/lib/tenant";
import { handleApiError, ok } from "@/lib/api-response";
import { auditLogQuerySchema } from "@/lib/validators/report";

export async function GET(request: NextRequest) {
  try {
    const user = await requireAuth();
    const rawParams = Object.fromEntries(request.nextUrl.searchParams.entries());
    const query = auditLogQuerySchema.parse(rawParams);

    await requireBusinessAccess(user.id, query.businessId, ["OWNER", "MANAGER"]);

    const where = {
      businessId: query.businessId,
      ...(query.entityType ? { entityType: query.entityType } : {}),
      ...(query.entityId ? { entityId: query.entityId } : {}),
      ...(query.action ? { action: query.action } : {}),
    };

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        select: {
          id: true,
          businessId: true,
          entityType: true,
          entityId: true,
          action: true,
          oldValue: true,
          newValue: true,
          ipAddress: true,
          performedBy: true,
          createdAt: true,
          actor: { select: { name: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
    ]);

    return ok(
      logs.map((log) => ({
        id: log.id,
        businessId: log.businessId,
        entityType: log.entityType,
        entityId: log.entityId,
        action: log.action,
        oldValue: log.oldValue,
        newValue: log.newValue,
        ipAddress: log.ipAddress,
        performedBy: log.performedBy,
        actorName: log.actor.name,
        createdAt: log.createdAt.toISOString(),
      })),
      {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      }
    );
  } catch (error) {
    return handleApiError(error, "GET /api/audit-logs");
  }
}
