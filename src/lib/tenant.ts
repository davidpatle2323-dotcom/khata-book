import "server-only";
import type { MemberRole } from "@prisma/client";
import type { NextRequest } from "next/server";
import { prisma } from "./prisma";
import { AppError } from "./api-response";

export interface BusinessAccess {
  businessId: string;
  businessName: string;
  currency: string;
  upiId: string | null;
  role: MemberRole;
  isOwner: boolean;
}

export async function requireBusinessAccess(
  userId: string,
  businessId: string,
  allowedRoles: readonly MemberRole[] = ["OWNER", "MANAGER", "VIEWER"]
): Promise<BusinessAccess> {
  const business = await prisma.business.findFirst({
    where: {
      id: businessId,
      isArchived: false,
      OR: [
        { ownerId: userId },
        {
          members: {
            some: {
              userId,
              isActive: true,
            },
          },
        },
      ],
    },
    select: {
      id: true,
      name: true,
      currency: true,
      upiId: true,
      ownerId: true,
      members: {
        where: { userId, isActive: true },
        select: { role: true },
        take: 1,
      },
    },
  });

  if (!business) {
    throw new AppError(404, "BUSINESS_NOT_FOUND", "Business not found.");
  }

  const isOwner = business.ownerId === userId;
  const effectiveRole: MemberRole = isOwner
    ? "OWNER"
    : (business.members[0]?.role ?? "VIEWER");

  if (!allowedRoles.includes(effectiveRole)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      "You do not have permission to perform this action."
    );
  }

  return {
    businessId: business.id,
    businessName: business.name,
    currency: business.currency,
    upiId: business.upiId,
    role: effectiveRole,
    isOwner,
  };
}

export function getClientMeta(request: NextRequest): {
  ipAddress: string;
  userAgent: string;
} {
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const ipAddress = (
    forwarded?.split(",")[0]?.trim() ||
    realIp ||
    "unknown"
  ).slice(0, 64);
  const userAgent = (request.headers.get("user-agent") || "unknown").slice(
    0,
    512
  );
  return { ipAddress, userAgent };
}
