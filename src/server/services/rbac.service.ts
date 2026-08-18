import "server-only";

import { db } from "@/lib/db";
import { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS, ROLE_LABELS } from "@/server/authorization/permissions";
import type { CompanyRoleCode } from "@prisma/client";

/**
 * Idempotently ensures the system role/permission catalog exists in the
 * database. Roles and permissions are platform-wide (not per-company), so
 * this only needs to run once, but it's cheap and safe to call repeatedly —
 * called defensively before role assignment (e.g. on signup) so the app
 * works correctly even if `prisma/seed.ts` was never run.
 */
export async function ensureSystemRbacSeeded() {
  await db.$transaction(async (tx) => {
    for (const code of ALL_PERMISSIONS) {
      await tx.permission.upsert({
        where: { code },
        update: {},
        create: { code },
      });
    }

    for (const roleCode of Object.keys(DEFAULT_ROLE_PERMISSIONS) as CompanyRoleCode[]) {
      const role = await tx.role.upsert({
        where: { code: roleCode },
        update: { name: ROLE_LABELS[roleCode] },
        create: { code: roleCode, name: ROLE_LABELS[roleCode], isSystem: true },
      });

      const permissionCodes = DEFAULT_ROLE_PERMISSIONS[roleCode];
      const permissions = await tx.permission.findMany({ where: { code: { in: permissionCodes } } });

      for (const permission of permissions) {
        await tx.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
          update: {},
          create: { roleId: role.id, permissionId: permission.id },
        });
      }
    }
  });
}

export async function assignCompanyRole(userId: string, companyId: string, roleCode: CompanyRoleCode) {
  const role = await db.role.findUnique({ where: { code: roleCode } });
  if (!role) throw new Error(`Role ${roleCode} is not seeded. Call ensureSystemRbacSeeded() first.`);

  return db.userRole.upsert({
    where: { userId_roleId_companyId: { userId, roleId: role.id, companyId } },
    update: {},
    create: { userId, roleId: role.id, companyId },
  });
}

export async function removeCompanyRole(userId: string, companyId: string, roleCode: CompanyRoleCode) {
  const role = await db.role.findUnique({ where: { code: roleCode } });
  if (!role) return;
  await db.userRole.deleteMany({ where: { userId, companyId, roleId: role.id } });
}
