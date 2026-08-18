import "server-only";

import crypto from "crypto";
import { db } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession, destroyCurrentSession, destroyAllSessionsForUser } from "@/lib/auth/session";
import { slugify, randomSuffix } from "@/lib/slug";
import { AuthenticationError, ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import type { SignupInput, LoginInput, ResetPasswordInput } from "@/lib/validation/auth";
import { ensureSystemRbacSeeded, assignCompanyRole } from "./rbac.service";
import { writeAuditLog } from "./audit.service";

async function uniqueCompanySlug(name: string): Promise<string> {
  const base = slugify(name) || "company";
  let candidate = base;
  for (let attempt = 0; attempt < 10; attempt++) {
    const existing = await db.company.findUnique({ where: { slug: candidate } });
    if (!existing) return candidate;
    candidate = `${base}-${randomSuffix()}`;
  }
  throw new ConflictError("Could not generate a unique company identifier. Try a different company name.");
}

/**
 * Creates a brand-new tenant: the Company row, the first employee record
 * (the signer-up), the User+password, and grants them COMPANY_ADMIN — all
 * inside one transaction so a partial company/user pair can never exist.
 */
export async function signup(input: SignupInput) {
  const existingUser = await db.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    throw new ValidationError("An account with this email already exists.", { email: ["Email already in use"] });
  }

  await ensureSystemRbacSeeded();

  const passwordHash = await hashPassword(input.password);
  const slug = await uniqueCompanySlug(input.companyName);
  const [firstName, ...rest] = input.fullName.trim().split(/\s+/);
  const lastName = rest.join(" ") || firstName;

  const { userId, companyId } = await db.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: input.companyName,
        slug,
        onboardingStep: 0,
        onboardingDone: false,
      },
    });

    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        companyId: company.id,
      },
    });

    await tx.employee.create({
      data: {
        companyId: company.id,
        userId: user.id,
        employeeCode: "EMP-0001",
        firstName,
        lastName,
        workEmail: input.email,
        joiningDate: new Date(),
        employmentStatus: "ACTIVE",
        employmentType: "FULL_TIME",
      },
    });

    await tx.attendanceConfig.create({ data: { companyId: company.id } });
    await tx.payrollConfig.create({ data: { companyId: company.id } });

    return { userId: user.id, companyId: company.id };
  });

  await assignCompanyRole(userId, companyId, "COMPANY_ADMIN");

  await writeAuditLog({
    companyId,
    actorId: userId,
    action: "company.created",
    entityType: "Company",
    entityId: companyId,
    newValue: { name: input.companyName, slug },
  });

  await createSession(userId);

  return { companyId };
}

export async function login(input: LoginInput) {
  const user = await db.user.findUnique({ where: { email: input.email } });
  if (!user) throw new AuthenticationError("Invalid email or password.");

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) throw new AuthenticationError("Invalid email or password.");

  if (!user.isActive) throw new AuthenticationError("This account has been deactivated.");

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await createSession(user.id);

  return { userId: user.id, companyId: user.companyId };
}

export async function logout() {
  await destroyCurrentSession();
}

const RESET_TOKEN_TTL_MS = 1000 * 60 * 60; // 1 hour

function hashResetToken(token: string) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Always succeeds from the caller's perspective (no user enumeration) even
 * when the email doesn't exist — the raw token is only returned when a user
 * was actually found, and it is the caller's responsibility to email it
 * rather than display it.
 */
export async function requestPasswordReset(email: string): Promise<{ rawToken: string; userId: string } | null> {
  const user = await db.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user) return null;

  const rawToken = crypto.randomBytes(32).toString("base64url");
  await db.passwordResetToken.create({
    data: {
      userId: user.id,
      companyId: user.companyId,
      tokenHash: hashResetToken(rawToken),
      expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
    },
  });

  return { rawToken, userId: user.id };
}

export async function resetPassword(input: ResetPasswordInput) {
  const tokenHash = hashResetToken(input.token);
  const record = await db.passwordResetToken.findUnique({ where: { tokenHash } });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw new ValidationError("This password reset link is invalid or has expired.");
  }

  const passwordHash = await hashPassword(input.password);

  await db.$transaction([
    db.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    db.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
  ]);

  // Invalidate every existing session so a stolen session cookie can't
  // survive a password reset.
  await destroyAllSessionsForUser(record.userId);
}

export async function getUserOrThrow(userId: string) {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("User");
  return user;
}
