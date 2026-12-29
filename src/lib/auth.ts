import "server-only";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { Language, UserRole } from "@prisma/client";
import { getEnv } from "./env";
import { prisma } from "./prisma";
import {
  getSessionCookieName,
  parseExpiresInSeconds,
  signSessionToken,
  verifySessionToken,
} from "./session-token";
import { AppError } from "./api-response";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  preferredLanguage: Language;
}

export function attachSessionCookie(response: NextResponse, token: string): void {
  const env = getEnv();
  const maxAge = parseExpiresInSeconds(env.JWT_EXPIRES_IN);

  response.cookies.set({
    name: getSessionCookieName(),
    value: token,
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  const env = getEnv();
  response.cookies.set({
    name: getSessionCookieName(),
    value: "",
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function createSessionForUser(
  user: Pick<AuthenticatedUser, "id" | "role">
): Promise<string> {
  const env = getEnv();
  return signSessionToken(
    { userId: user.id, role: user.role },
    env.JWT_EXPIRES_IN
  );
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(getSessionCookieName())?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      preferredLanguage: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
  };
}

export async function requireAuth(): Promise<AuthenticatedUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }
  return user;
}
