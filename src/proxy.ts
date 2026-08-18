import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "cwazypay_session";

const APP_PATH_PREFIXES = [
  "/dashboard",
  "/onboarding",
  "/employees",
  "/departments",
  "/designations",
  "/attendance",
  "/leave",
  "/holidays",
  "/payroll",
  "/payslips",
  "/reports",
  "/settings",
  "/profile",
];

/**
 * Lightweight UX redirect only — this does NOT validate the session against
 * the database (that would add a DB round-trip to every request) and it is
 * NOT the security boundary. Every server action and service call performs
 * its own requireAuthContext()/requirePermission() check regardless of
 * whether this proxy ran, per Next.js guidance that proxy coverage can be
 * silently bypassed by routing changes.
 *
 * Deliberately one-directional: it sends cookie-less visitors to /login, but
 * never redirects away FROM /login on cookie presence alone. A stale or
 * revoked cookie would otherwise bounce between /login and /dashboard
 * forever, since only the server layout can tell that the session is
 * actually invalid. Redirecting an already-signed-in user away from /login
 * is handled there, against a validated session.
 */
export function proxy(request: NextRequest) {
  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const { pathname } = request.nextUrl;

  const isAppPath = APP_PATH_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (isAppPath && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
