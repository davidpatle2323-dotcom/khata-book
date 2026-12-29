import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookieName, verifySessionToken } from "./lib/session-token";

const PUBLIC_PAGES = new Set(["/login", "/register"]);
const PUBLIC_API_ROUTES = new Set([
  "/api/health",
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/logout",
]);
const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function isSameOriginRequest(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser / same-origin CLI clients
  try {
    const originHost = new URL(origin).host;
    const targetHost = request.headers.get("x-forwarded-host") || request.nextUrl.host;
    return originHost === targetHost;
  } catch {
    return false;
  }
}

function buildCsp(nonce: string, isDev: boolean): string {
  const scriptSrc = isDev
    ? `'self' 'unsafe-inline' 'unsafe-eval'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic'`;

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function applySecurityHeaders(
  response: NextResponse,
  csp: string,
  isProd: boolean
): NextResponse {
  response.headers.set("Content-Security-Policy", csp);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), microphone=(), geolocation=(), payment=()"
  );
  if (isProd) {
    response.headers.set(
      "Strict-Transport-Security",
      "max-age=63072000; includeSubDomains; preload"
    );
  }
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isProd = process.env.NODE_ENV === "production";
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, !isProd);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete("x-user-id");
  requestHeaders.delete("x-user-role");
  requestHeaders.set("x-nonce", nonce);

  const isApiRoute = pathname.startsWith("/api/");
  const isPublicRoute = isApiRoute
    ? PUBLIC_API_ROUTES.has(pathname)
    : PUBLIC_PAGES.has(pathname);

  // Defense-in-depth CSRF check on mutating API calls (pairs with SameSite=Lax cookies)
  if (isApiRoute && MUTATING_METHODS.has(request.method) && !isSameOriginRequest(request)) {
    const csrfRes = NextResponse.json(
      {
        success: false,
        error: {
          code: "CSRF_FORBIDDEN",
          message: "Cross-origin request rejected.",
        },
      },
      { status: 403 }
    );
    return applySecurityHeaders(csrfRes, csp, isProd);
  }

  const token = request.cookies.get(getSessionCookieName())?.value ?? "";
  const session = token ? await verifySessionToken(token) : null;

  if (!isApiRoute && PUBLIC_PAGES.has(pathname) && session) {
    const redirectRes = NextResponse.redirect(new URL("/", request.url));
    return applySecurityHeaders(redirectRes, csp, isProd);
  }

  if (isPublicRoute) {
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    return applySecurityHeaders(res, csp, isProd);
  }

  if (!session) {
    if (isApiRoute) {
      const unauthRes = NextResponse.json(
        {
          success: false,
          error: {
            code: "UNAUTHORIZED",
            message: "Authentication required.",
          },
        },
        { status: 401 }
      );
      return applySecurityHeaders(unauthRes, csp, isProd);
    }

    const loginUrl = new URL("/login", request.url);
    if (pathname !== "/") {
      loginUrl.searchParams.set("next", pathname);
    }
    const redirectRes = NextResponse.redirect(loginUrl);
    return applySecurityHeaders(redirectRes, csp, isProd);
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  return applySecurityHeaders(res, csp, isProd);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|sw.js|offline.html|icons/.*).*)",
  ],
};
