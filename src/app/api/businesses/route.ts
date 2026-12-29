import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientMeta } from "@/lib/tenant";
import { created, handleApiError, ok } from "@/lib/api-response";
import { createBusinessSchema } from "@/lib/validators/business";

export async function GET() {
  try {
    const user = await requireAuth();

    const businesses = await prisma.business.findMany({
      where: {
        isArchived: false,
        OR: [
          { ownerId: user.id },
          {
            members: {
              some: { userId: user.id, isActive: true },
            },
          },
        ],
      },
      select: {
        id: true,
        ownerId: true,
        name: true,
        phone: true,
        gstin: true,
        upiId: true,
        currency: true,
        address: true,
        isArchived: true,
        createdAt: true,
        members: {
          where: { userId: user.id, isActive: true },
          select: { role: true },
          take: 1,
        },
      },
      orderBy: { createdAt: "asc" },
    });

    const data = businesses.map((biz) => {
      const isOwner = biz.ownerId === user.id;
      return {
        id: biz.id,
        name: biz.name,
        phone: biz.phone,
        gstin: biz.gstin,
        upiId: biz.upiId,
        currency: biz.currency,
        address: biz.address,
        isArchived: biz.isArchived,
        isOwner,
        role: isOwner ? "OWNER" : (biz.members[0]?.role ?? "VIEWER"),
        createdAt: biz.createdAt.toISOString(),
      };
    });

    return ok(data);
  } catch (error) {
    return handleApiError(error, "GET /api/businesses");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireAuth();
    const meta = getClientMeta(request);
    await enforceRateLimit("api", `biz:create:${user.id}`);
    const body = await request.json();
    const input = createBusinessSchema.parse(body);

    const business = await prisma.$transaction(async (tx) => {
      const createdBiz = await tx.business.create({
        data: {
          ownerId: user.id,
          name: input.name,
          phone: input.phone,
          gstin: input.gstin ?? null,
          upiId: input.upiId ?? null,
          currency: input.currency,
          address: input.address ?? null,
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
          businessId: createdBiz.id,
          entityType: "BUSINESS",
          entityId: createdBiz.id,
          action: "CREATE",
          newValue: {
            name: createdBiz.name,
            phone: createdBiz.phone,
            gstin: createdBiz.gstin,
            upiId: createdBiz.upiId,
            currency: createdBiz.currency,
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          performedBy: user.id,
        },
      });

      return createdBiz;
    });

    return created({
      ...business,
      role: "OWNER",
      isOwner: true,
      createdAt: business.createdAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error, "POST /api/businesses");
  }
}
