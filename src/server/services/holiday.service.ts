import "server-only";

import { db } from "@/lib/db";
import { ConflictError, NotFoundError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { toDateOnly } from "@/lib/time";
import { writeAuditLog } from "./audit.service";
import type { HolidayInput } from "@/lib/validation/leave";

export async function listHolidays(companyId: string, year?: number) {
  const where = year
    ? { companyId, deletedAt: null, date: { gte: new Date(Date.UTC(year, 0, 1)), lte: new Date(Date.UTC(year, 11, 31)) } }
    : { companyId, deletedAt: null };

  return db.holiday.findMany({ where, orderBy: { date: "asc" } });
}

export async function createHoliday(ctx: AuthContext, companyId: string, input: HolidayInput) {
  requirePermission(ctx, PERMISSIONS.HOLIDAY_WRITE);

  const date = toDateOnly(new Date(input.date));
  const existing = await db.holiday.findFirst({ where: { companyId, date, name: input.name, deletedAt: null } });
  if (existing) throw new ConflictError("This holiday already exists on that date.");

  const holiday = await db.holiday.create({
    data: { companyId, name: input.name, date, type: input.type, description: input.description || null },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "holiday.created", entityType: "Holiday", entityId: holiday.id, newValue: input });
  return holiday;
}

export async function deleteHoliday(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.HOLIDAY_WRITE);

  const before = await db.holiday.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Holiday");
  assertTenantMatch(ctx, before.companyId);

  await db.holiday.update({ where: { id }, data: { deletedAt: new Date() } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "holiday.deleted", entityType: "Holiday", entityId: id, oldValue: { name: before.name, date: before.date } });
}

export async function getUpcomingHolidays(companyId: string, limit = 5) {
  return db.holiday.findMany({
    where: { companyId, deletedAt: null, date: { gte: toDateOnly(new Date()) } },
    orderBy: { date: "asc" },
    take: limit,
  });
}
