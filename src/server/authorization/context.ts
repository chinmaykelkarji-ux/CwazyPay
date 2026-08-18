import "server-only";

import type { CompanyRoleCode } from "@prisma/client";
import { db } from "@/lib/db";
import { getCurrentSession } from "@/lib/auth/session";
import { AuthenticationError, AuthorizationError, TenantAccessError } from "@/lib/errors";
import { DEFAULT_ROLE_PERMISSIONS, type PermissionCode } from "./permissions";

export type AuthContext = {
  userId: string;
  email: string;
  companyId: string | null;
  employeeId: string | null;
  isSuperAdmin: boolean;
  roles: CompanyRoleCode[];
  permissions: Set<PermissionCode>;
};

/**
 * Loads the full authorization context for the current request: who the
 * user is, which company they belong to, and the union of permissions
 * granted by all of their assigned roles. Returns null when unauthenticated.
 *
 * Permissions are computed from role_permissions in the database (not
 * trusted from the client or from a cached JWT claim), so a permission
 * revoked mid-session takes effect on the very next request.
 */
export async function getAuthContext(): Promise<AuthContext | null> {
  const session = await getCurrentSession();
  if (!session) return null;

  const [userRoles, employee] = await Promise.all([
    db.userRole.findMany({
      where: { userId: session.userId },
      include: { role: { include: { rolePermissions: { include: { permission: true } } } } },
    }),
    db.employee.findUnique({ where: { userId: session.userId }, select: { id: true } }),
  ]);

  const roles = userRoles.map((ur) => ur.role.code);
  const permissions = new Set<PermissionCode>();
  for (const ur of userRoles) {
    for (const rp of ur.role.rolePermissions) {
      permissions.add(rp.permission.code as PermissionCode);
    }
    // Defensive fallback: if role_permissions hasn't been seeded for a role
    // yet, fall back to the in-code default so authorization never silently
    // grants zero access for a legitimately assigned role.
    if (ur.role.rolePermissions.length === 0) {
      for (const code of DEFAULT_ROLE_PERMISSIONS[ur.role.code]) permissions.add(code);
    }
  }

  return {
    userId: session.userId,
    email: session.email,
    companyId: session.companyId,
    employeeId: employee?.id ?? null,
    isSuperAdmin: session.platformRole === "SUPER_ADMIN",
    roles,
    permissions,
  };
}

export async function requireAuthContext(): Promise<AuthContext> {
  const ctx = await getAuthContext();
  if (!ctx) throw new AuthenticationError();
  return ctx;
}

/** For routes that operate on tenant data — guarantees ctx.companyId is set. */
export async function requireCompanyContext(): Promise<AuthContext & { companyId: string }> {
  const ctx = await requireAuthContext();
  if (!ctx.companyId) {
    throw new AuthorizationError("This action requires an active company membership.");
  }
  return ctx as AuthContext & { companyId: string };
}

export function requirePermission(ctx: AuthContext, code: PermissionCode) {
  if (ctx.isSuperAdmin) return;
  if (!ctx.permissions.has(code)) {
    throw new AuthorizationError();
  }
}

/**
 * The core multi-tenancy guardrail: every fetch of a tenant-owned row must
 * pass its companyId through this check before the row is used or returned.
 * Never rely on frontend filtering to withhold another tenant's data.
 */
export function assertTenantMatch(ctx: AuthContext, resourceCompanyId: string | null | undefined) {
  if (ctx.isSuperAdmin) return;
  if (!resourceCompanyId || resourceCompanyId !== ctx.companyId) {
    throw new TenantAccessError();
  }
}
