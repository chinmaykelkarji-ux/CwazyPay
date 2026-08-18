import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "cwazypay_session";
const PUBLIC_ONLY_PATHS = ["/login", "/signup", "/forgot-password", "/reset-password"];

/**
 * Lightweight UX redirect only — this does NOT validate the session against
 * the database (that would add a DB round-trip to every request) and it is
 * NOT the security boundary. Every server action and service call performs
 * its own requireAuthContext()/requirePermission() check regardless of
 * whether this proxy ran, per Next.js guidance that proxy coverage can be
 * silently bypassed by routing changes.
 */
export function proxy(request: NextRequest) {
  const hasSessionCookie = Boolean(request.cookies.get(SESSION_COOKIE_NAME)?.value);
  const { pathname } = request.nextUrl;

  const isPublicOnlyPath = PUBLIC_ONLY_PATHS.some((p) => pathname.startsWith(p));
  const isAppPath = pathname.startsWith("/dashboard") || pathname.startsWith("/app") || pathname.startsWith("/onboarding");

  if (isAppPath && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isPublicOnlyPath && hasSessionCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
