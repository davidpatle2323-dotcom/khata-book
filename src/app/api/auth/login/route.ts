import { type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { attachSessionCookie, createSessionForUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getClientMeta } from "@/lib/tenant";
import { normalizePhone } from "@/lib/sanitize";
import { AppError, handleApiError, ok } from "@/lib/api-response";
import { loginSchema } from "@/lib/validators/auth";

// Pre-hashed bcrypt (cost 12) dummy string to equalize response timing when user is absent
const DUMMY_PASSWORD_HASH =
  "$2a$12$R9h/cIPz0gi.URNNX3kh2OPST9/PgBkqquzi.Ss7KIUgO2t0jWMUW";

export async function POST(request: NextRequest) {
  try {
    const meta = getClientMeta(request);
    await enforceRateLimit("auth", `login:ip:${meta.ipAddress}`);

    const body = await request.json();
    const input = loginSchema.parse(body);

    const identifier = input.identifier.trim();
    const isEmail = identifier.includes("@");
    const normalizedIdentifier = isEmail
      ? identifier.toLowerCase()
      : normalizePhone(identifier);

    // Secondary per-account rate limit prevents distributed IP brute-forcing
    await enforceRateLimit("auth", `login:id:${normalizedIdentifier}`);

    const whereClause = isEmail
      ? { email: normalizedIdentifier }
      : { phone: normalizedIdentifier };

    const user = await prisma.user.findUnique({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        preferredLanguage: true,
        passwordHash: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email/phone or password."
      );
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(
        401,
        "INVALID_CREDENTIALS",
        "Invalid email/phone or password."
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const safeUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      preferredLanguage: user.preferredLanguage,
    };

    const token = await createSessionForUser(safeUser);
    const response = ok({ user: safeUser });
    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    return handleApiError(error, "POST /api/auth/login");
  }
}
