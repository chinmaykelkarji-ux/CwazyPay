import "server-only";

import { cookies } from "next/headers";
import crypto from "crypto";
import { db } from "@/lib/db";

const SESSION_COOKIE_NAME = "cwazypay_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const SESSION_RENEW_THRESHOLD_MS = 1000 * 60 * 60 * 24 * 15; // renew when < 15 days left

/**
 * Session tokens are random and stored hashed (sha256) in the database — the
 * raw token only ever lives in the httpOnly cookie, so a database leak alone
 * cannot be used to hijack sessions.
 */
function generateRawToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const rawToken = generateRawToken();
  const expires = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: {
      sessionToken: hashToken(rawToken),
      userId,
      expires,
    },
  });

  await setSessionCookie(rawToken, expires);
  return rawToken;
}

async function setSessionCookie(rawToken: string, expires: Date) {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export type SessionUser = {
  sessionId: string;
  userId: string;
  email: string;
  platformRole: "SUPER_ADMIN" | "USER";
  companyId: string | null;
  isActive: boolean;
};

/**
 * Validates the session cookie against the database, enforcing expiry and
 * transparently sliding the expiration forward on active use. Returns null
 * when there is no valid session — callers must not assume authentication.
 */
export async function getCurrentSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const hashed = hashToken(rawToken);
  const session = await db.session.findUnique({
    where: { sessionToken: hashed },
    include: { user: true },
  });

  if (!session) return null;

  if (session.expires < new Date()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  if (!session.user.isActive) return null;

  const timeLeft = session.expires.getTime() - Date.now();
  if (timeLeft < SESSION_RENEW_THRESHOLD_MS) {
    const newExpires = new Date(Date.now() + SESSION_TTL_MS);
    await db.session.update({ where: { id: session.id }, data: { expires: newExpires } });
    await setSessionCookie(rawToken, newExpires);
  }

  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    platformRole: session.user.platformRole,
    companyId: session.user.companyId,
    isActive: session.user.isActive,
  };
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await db.session.deleteMany({ where: { sessionToken: hashToken(rawToken) } });
  }
  await clearSessionCookie();
}

export async function destroyAllSessionsForUser(userId: string) {
  await db.session.deleteMany({ where: { userId } });
}
