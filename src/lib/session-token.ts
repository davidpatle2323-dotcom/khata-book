import { SignJWT, jwtVerify } from "jose";

export const JWT_ISSUER = "khata-book";
export const JWT_AUDIENCE = "khata-book-web";

export type SessionRole = "OWNER" | "STAFF";

export interface SessionPayload {
  userId: string;
  role: SessionRole;
  iat?: number;
  exp?: number;
}

export function getSessionCookieName(): string {
  return process.env.SESSION_COOKIE_NAME || "khata_session";
}

const WEAK_SECRET_PATTERNS = [
  "replace-with",
  "changeme",
  "change-me",
  "your-secret",
  "your_secret",
  "example",
  "placeholder",
  "dev-secret",
  "test-secret",
  "secret-key",
];

export function validateJwtSecretStrength(
  secret: string | undefined,
  isProd: boolean
): { valid: true } | { valid: false; reason: string } {
  if (!secret || secret.length < 32) {
    return {
      valid: false,
      reason: "JWT_SECRET must be at least 32 characters long.",
    };
  }

  const lower = secret.toLowerCase();
  for (const pattern of WEAK_SECRET_PATTERNS) {
    if (lower.includes(pattern)) {
      return {
        valid: false,
        reason: `JWT_SECRET contains placeholder text ("${pattern}"). Generate a random secret.`,
      };
    }
  }

  if (isProd) {
    const uniqueChars = new Set(secret).size;
    if (uniqueChars < 12) {
      return {
        valid: false,
        reason: "JWT_SECRET has insufficient entropy (too few unique characters).",
      };
    }
  }

  return { valid: true };
}

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  const isProd = process.env.NODE_ENV === "production";
  const check = validateJwtSecretStrength(secret, isProd);
  if (!check.valid) {
    throw new Error(check.reason);
  }
  return new TextEncoder().encode(secret);
}

export function parseExpiresInSeconds(expiresIn: string): number {
  const match = /^(\d+)([smhd])$/.exec(expiresIn.trim());
  if (!match) return 7 * 24 * 60 * 60;
  const value = Number(match[1]);
  const unit = match[2];
  switch (unit) {
    case "s":
      return value;
    case "m":
      return value * 60;
    case "h":
      return value * 60 * 60;
    case "d":
      return value * 24 * 60 * 60;
    default:
      return 7 * 24 * 60 * 60;
  }
}

export async function signSessionToken(
  payload: Pick<SessionPayload, "userId" | "role">,
  expiresIn = process.env.JWT_EXPIRES_IN || "7d"
): Promise<string> {
  const ttlSeconds = parseExpiresInSeconds(expiresIn);

  return new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(payload.userId)
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      algorithms: ["HS256"],
    });

    const userId = payload.sub;
    const role = payload.role;

    if (
      typeof userId !== "string" ||
      userId.length === 0 ||
      (role !== "OWNER" && role !== "STAFF")
    ) {
      return null;
    }

    return {
      userId,
      role,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}
