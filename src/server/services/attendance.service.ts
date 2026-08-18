import "server-only";

import { db } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { toDateOnly, parseTimeToMinutes, eachDayOfInterval, startOfMonth, endOfMonth } from "@/lib/time";
import { writeAuditLog } from "./audit.service";
import { notify } from "./notification.service";
import type { AttendanceStatus, Prisma } from "@prisma/client";

export type DayContext = {
  isWeeklyOff: boolean;
  isHoliday: boolean;
  holidayName?: string;
  isOnLeave: boolean;
  leaveFraction: number; // 1 = full day leave, 0.5 = half day
  isPaidLeave: boolean;
};

/**
 * Resolves the calendar context for a single day: weekly off, holiday, and
 * approved leave. This is the single source of truth used by both the
 * attendance UI and the payroll engine, so the two can never disagree about
 * whether a given day was payable.
 */
export async function getDayContext(
  companyId: string,
  employeeId: string,
  date: Date,
  cache?: { weeklyOffDays: number[]; holidays: Map<number, string> },
): Promise<DayContext> {
  const day = toDateOnly(date);

  let weeklyOffDays = cache?.weeklyOffDays;
  if (!weeklyOffDays) {
    const config = await db.attendanceConfig.findUnique({ where: { companyId } });
    weeklyOffDays = config?.weeklyOffDays ?? [0, 6];
  }

  let holidayName: string | undefined;
  if (cache?.holidays) {
    holidayName = cache.holidays.get(day.getTime());
  } else {
    const holiday = await db.holiday.findFirst({
      where: { companyId, date: day, deletedAt: null, type: { in: ["COMPANY", "REGIONAL"] } },
    });
    holidayName = holiday?.name;
  }

  const leave = await db.leaveRequest.findFirst({
    where: {
      companyId,
      employeeId,
      status: "APPROVED",
      startDate: { lte: day },
      endDate: { gte: day },
    },
    include: { leaveType: { select: { isPaid: true } } },
  });

  return {
    isWeeklyOff: weeklyOffDays.includes(day.getUTCDay()),
    isHoliday: Boolean(holidayName),
    holidayName,
    isOnLeave: Boolean(leave),
    leaveFraction: leave ? (leave.unit === "FULL_DAY" ? 1 : 0.5) : 0,
    isPaidLeave: leave?.leaveType.isPaid ?? false,
  };
}

/**
 * Derives the attendance status from worked minutes and the day context.
 * Pure function — no I/O — so it is directly unit-testable and guarantees
 * the same inputs always produce the same status.
 */
export function deriveAttendanceStatus(params: {
  checkInAt: Date | null;
  workedMinutes: number | null;
  dayContext: DayContext;
  halfDayThresholdMinutes: number;
}): { status: AttendanceStatus; isLate: boolean } {
  const { checkInAt, workedMinutes, dayContext } = params;

  // A worked day always wins over calendar context: someone who actually
  // came in on a holiday or weekly off is marked present (and their
  // overtime is captured), not silently erased.
  if (checkInAt) {
    const worked = workedMinutes ?? 0;
    if (worked > 0 && worked < params.halfDayThresholdMinutes) {
      return { status: "HALF_DAY", isLate: false };
    }
    return { status: "PRESENT", isLate: false };
  }

  if (dayContext.isHoliday) return { status: "HOLIDAY", isLate: false };
  if (dayContext.isWeeklyOff) return { status: "WEEKLY_OFF", isLate: false };
  if (dayContext.isOnLeave) {
    return { status: dayContext.leaveFraction === 0.5 ? "HALF_DAY" : "ON_LEAVE", isLate: false };
  }
  return { status: "ABSENT", isLate: false };
}

export async function getTodayAttendance(companyId: string, employeeId: string) {
  const today = toDateOnly(new Date());
  return db.attendance.findUnique({
    where: { employeeId_date: { employeeId, date: today } },
    include: { logs: { orderBy: { at: "asc" } } },
  });
}

export async function checkIn(ctx: AuthContext, companyId: string, employeeId: string, ipAddress?: string) {
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_WRITE_SELF);

  // Employees may only check themselves in; HR/admin use the manage flow.
  if (ctx.employeeId !== employeeId && !ctx.permissions.has(PERMISSIONS.ATTENDANCE_MANAGE) && !ctx.isSuperAdmin) {
    throw new ConflictError("You can only check in for yourself.");
  }

  const today = toDateOnly(new Date());
  const now = new Date();

  const config = await db.attendanceConfig.findUnique({ where: { companyId } });
  const graceMinutes = config?.lateGraceMinutes ?? 10;
  const startMinutes = parseTimeToMinutes(config?.workStartTime ?? "09:30");
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const isLate = nowMinutes > startMinutes + graceMinutes;

  const existing = await db.attendance.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
  if (existing?.checkInAt) {
    throw new ConflictError("You have already checked in today.");
  }

  const attendance = await db.$transaction(async (tx) => {
    const record = existing
      ? await tx.attendance.update({
          where: { id: existing.id },
          data: { checkInAt: now, status: "PRESENT", isLate },
        })
      : await tx.attendance.create({
          data: { companyId, employeeId, date: today, checkInAt: now, status: "PRESENT", isLate },
        });

    await tx.attendanceLog.create({
      data: { attendanceId: record.id, type: "CHECK_IN", at: now, ipAddress: ipAddress ?? null },
    });

    return record;
  });

  return attendance;
}

export async function checkOut(ctx: AuthContext, companyId: string, employeeId: string, ipAddress?: string) {
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_WRITE_SELF);

  if (ctx.employeeId !== employeeId && !ctx.permissions.has(PERMISSIONS.ATTENDANCE_MANAGE) && !ctx.isSuperAdmin) {
    throw new ConflictError("You can only check out for yourself.");
  }

  const today = toDateOnly(new Date());
  const now = new Date();

  const existing = await db.attendance.findUnique({ where: { employeeId_date: { employeeId, date: today } } });
  if (!existing?.checkInAt) throw new ConflictError("You need to check in before checking out.");
  if (existing.checkOutAt) throw new ConflictError("You have already checked out today.");

  const config = await db.attendanceConfig.findUnique({ where: { companyId } });
  const standardMinutes = Number(config?.standardWorkHours ?? 8) * 60;
  const halfDayMinutes = Number(config?.halfDayThresholdHours ?? 4) * 60;
  const endMinutes = parseTimeToMinutes(config?.workEndTime ?? "18:30");

  const workedMinutes = Math.max(0, Math.round((now.getTime() - existing.checkInAt.getTime()) / 60000));
  const overtimeMinutes = Math.max(0, workedMinutes - standardMinutes);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const isEarlyDeparture = nowMinutes < endMinutes;

  const dayContext = await getDayContext(companyId, employeeId, today);
  const { status } = deriveAttendanceStatus({
    checkInAt: existing.checkInAt,
    workedMinutes,
    dayContext,
    halfDayThresholdMinutes: halfDayMinutes,
  });

  return db.$transaction(async (tx) => {
    const record = await tx.attendance.update({
      where: { id: existing.id },
      data: { checkOutAt: now, workedMinutes, overtimeMinutes, isEarlyDeparture, status },
    });
    await tx.attendanceLog.create({
      data: { attendanceId: record.id, type: "CHECK_OUT", at: now, ipAddress: ipAddress ?? null },
    });
    return record;
  });
}

export type AttendanceFilters = {
  date?: Date;
  employeeId?: string;
  departmentId?: string;
  status?: AttendanceStatus;
  page: number;
};

const PAGE_SIZE = 25;

export async function listAttendance(ctx: AuthContext, companyId: string, filters: AttendanceFilters) {
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_READ_ALL);

  const where: Prisma.AttendanceWhereInput = {
    companyId,
    ...(filters.date ? { date: toDateOnly(filters.date) } : {}),
    ...(filters.employeeId ? { employeeId: filters.employeeId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.departmentId ? { employee: { departmentId: filters.departmentId } } : {}),
  };

  const [total, records] = await Promise.all([
    db.attendance.count({ where }),
    db.attendance.findMany({
      where,
      include: {
        employee: {
          select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } },
        },
      },
      orderBy: [{ date: "desc" }, { employee: { firstName: "asc" } }],
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return { records, total, page: filters.page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

/** Day-by-day attendance for one employee for a month — powers the calendar. */
export async function getMonthlyAttendance(companyId: string, employeeId: string, year: number, month: number) {
  const from = startOfMonth(year, month);
  const to = endOfMonth(year, month);

  const [records, config, holidays, leaves] = await Promise.all([
    db.attendance.findMany({ where: { companyId, employeeId, date: { gte: from, lte: to } } }),
    db.attendanceConfig.findUnique({ where: { companyId } }),
    db.holiday.findMany({ where: { companyId, deletedAt: null, date: { gte: from, lte: to } } }),
    db.leaveRequest.findMany({
      where: { companyId, employeeId, status: "APPROVED", startDate: { lte: to }, endDate: { gte: from } },
      include: { leaveType: { select: { name: true, isPaid: true } } },
    }),
  ]);

  const weeklyOffDays = config?.weeklyOffDays ?? [0, 6];
  const holidayMap = new Map(holidays.map((h) => [toDateOnly(h.date).getTime(), h.name]));
  const recordMap = new Map(records.map((r) => [toDateOnly(r.date).getTime(), r]));
  const halfDayMinutes = Number(config?.halfDayThresholdHours ?? 4) * 60;
  const today = toDateOnly(new Date());

  return eachDayOfInterval(from, to).map((date) => {
    const key = date.getTime();
    const record = recordMap.get(key);
    const leave = leaves.find((l) => toDateOnly(l.startDate) <= date && toDateOnly(l.endDate) >= date);

    const dayContext: DayContext = {
      isWeeklyOff: weeklyOffDays.includes(date.getUTCDay()),
      isHoliday: holidayMap.has(key),
      holidayName: holidayMap.get(key),
      isOnLeave: Boolean(leave),
      leaveFraction: leave ? (leave.unit === "FULL_DAY" ? 1 : 0.5) : 0,
      isPaidLeave: leave?.leaveType.isPaid ?? false,
    };

    // Future dates have no status yet — showing them as "absent" would be
    // misleading, so they render as an empty cell.
    const isFuture = date > today;
    const derived = record
      ? { status: record.status, isLate: record.isLate }
      : isFuture
        ? { status: null, isLate: false }
        : deriveAttendanceStatus({ checkInAt: null, workedMinutes: null, dayContext, halfDayThresholdMinutes: halfDayMinutes });

    return {
      date,
      status: derived.status,
      isLate: record?.isLate ?? false,
      checkInAt: record?.checkInAt ?? null,
      checkOutAt: record?.checkOutAt ?? null,
      workedMinutes: record?.workedMinutes ?? null,
      holidayName: dayContext.holidayName,
      leaveTypeName: leave?.leaveType.name,
      attendanceId: record?.id ?? null,
    };
  });
}

/** Company-wide snapshot for the admin dashboard. */
export async function getTodaySummary(companyId: string) {
  const today = toDateOnly(new Date());

  const [totalEmployees, records] = await Promise.all([
    db.employee.count({ where: { companyId, deletedAt: null, employmentStatus: { in: ["ACTIVE", "ON_LEAVE", "NOTICE_PERIOD"] } } }),
    db.attendance.findMany({ where: { companyId, date: today }, select: { status: true, isLate: true } }),
  ]);

  const present = records.filter((r) => r.status === "PRESENT" || r.status === "HALF_DAY").length;
  const late = records.filter((r) => r.isLate).length;

  const onLeave = await db.leaveRequest.count({
    where: { companyId, status: "APPROVED", startDate: { lte: today }, endDate: { gte: today } },
  });

  return {
    totalEmployees,
    present,
    late,
    onLeave,
    absent: Math.max(0, totalEmployees - present - onLeave),
  };
}

// ---------------------------------------------------------------------------
// Attendance corrections
// ---------------------------------------------------------------------------

export async function requestAttendanceCorrection(
  ctx: AuthContext,
  companyId: string,
  input: { date: Date; fieldChanged: "checkInAt" | "checkOutAt"; newValue: string; reason: string },
) {
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_CORRECTION_REQUEST);
  if (!ctx.employeeId) throw new ConflictError("Your user account is not linked to an employee record.");

  const date = toDateOnly(input.date);
  if (date > toDateOnly(new Date())) throw new ValidationError("You cannot request a correction for a future date.");

  // The original attendance row is never mutated here — a correction is a
  // separate request record that only takes effect on approval.
  let attendance = await db.attendance.findUnique({ where: { employeeId_date: { employeeId: ctx.employeeId, date } } });
  if (!attendance) {
    attendance = await db.attendance.create({
      data: { companyId, employeeId: ctx.employeeId, date, status: "ABSENT" },
    });
  }

  const oldValue = input.fieldChanged === "checkInAt" ? attendance.checkInAt : attendance.checkOutAt;

  const correction = await db.attendanceCorrection.create({
    data: {
      companyId,
      attendanceId: attendance.id,
      employeeId: ctx.employeeId,
      fieldChanged: input.fieldChanged,
      oldValue: oldValue ? oldValue.toISOString() : null,
      newValue: input.newValue,
      reason: input.reason,
      status: "PENDING",
    },
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "attendance_correction.requested",
    entityType: "AttendanceCorrection",
    entityId: correction.id,
    oldValue: { [input.fieldChanged]: oldValue },
    newValue: { [input.fieldChanged]: input.newValue },
  });

  return correction;
}

export async function listAttendanceCorrections(ctx: AuthContext, companyId: string, opts: { mineOnly?: boolean } = {}) {
  const canReview = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.ATTENDANCE_CORRECTION_APPROVE);
  const mineOnly = opts.mineOnly || !canReview;

  return db.attendanceCorrection.findMany({
    where: {
      companyId,
      ...(mineOnly && ctx.employeeId ? { employeeId: ctx.employeeId } : {}),
    },
    include: {
      employee: { select: { firstName: true, lastName: true, employeeCode: true } },
      attendance: { select: { date: true } },
      reviewedByEmployee: { select: { firstName: true, lastName: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/**
 * Approving a correction applies the new value to the attendance record and
 * recomputes derived fields, inside one transaction. The correction row
 * retains old value, new value, requester, reviewer, timestamp and reason —
 * so attendance history is amended, never silently rewritten.
 */
export async function reviewAttendanceCorrection(
  ctx: AuthContext,
  companyId: string,
  correctionId: string,
  decision: "APPROVED" | "REJECTED",
  reviewNotes?: string,
) {
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_CORRECTION_APPROVE);

  const correction = await db.attendanceCorrection.findUnique({
    where: { id: correctionId },
    include: { attendance: true, employee: { select: { userId: true } } },
  });
  if (!correction) throw new NotFoundError("Correction request");
  assertTenantMatch(ctx, correction.companyId);
  if (correction.status !== "PENDING") throw new ConflictError("This request has already been reviewed.");

  const config = await db.attendanceConfig.findUnique({ where: { companyId } });
  const standardMinutes = Number(config?.standardWorkHours ?? 8) * 60;
  const halfDayMinutes = Number(config?.halfDayThresholdHours ?? 4) * 60;

  await db.$transaction(async (tx) => {
    await tx.attendanceCorrection.update({
      where: { id: correctionId },
      data: { status: decision, reviewedById: ctx.employeeId, reviewedAt: new Date(), reviewNotes: reviewNotes ?? null },
    });

    if (decision === "APPROVED") {
      const newDate = new Date(correction.newValue);
      const patch: Prisma.AttendanceUpdateInput =
        correction.fieldChanged === "checkInAt" ? { checkInAt: newDate } : { checkOutAt: newDate };

      const checkInAt = correction.fieldChanged === "checkInAt" ? newDate : correction.attendance.checkInAt;
      const checkOutAt = correction.fieldChanged === "checkOutAt" ? newDate : correction.attendance.checkOutAt;

      if (checkInAt && checkOutAt) {
        const workedMinutes = Math.max(0, Math.round((checkOutAt.getTime() - checkInAt.getTime()) / 60000));
        patch.workedMinutes = workedMinutes;
        patch.overtimeMinutes = Math.max(0, workedMinutes - standardMinutes);
        patch.status = workedMinutes > 0 && workedMinutes < halfDayMinutes ? "HALF_DAY" : "PRESENT";
      } else if (checkInAt) {
        patch.status = "PRESENT";
      }

      await tx.attendance.update({ where: { id: correction.attendanceId }, data: patch });
    }
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: `attendance_correction.${decision.toLowerCase()}`,
    entityType: "AttendanceCorrection",
    entityId: correctionId,
    oldValue: { [correction.fieldChanged]: correction.oldValue },
    newValue: { [correction.fieldChanged]: correction.newValue, decision },
  });

  if (correction.employee.userId) {
    await notify({
      companyId,
      userId: correction.employee.userId,
      type: decision === "APPROVED" ? "ATTENDANCE_CORRECTION_APPROVED" : "ATTENDANCE_CORRECTION_REJECTED",
      title: `Attendance correction ${decision.toLowerCase()}`,
      body: reviewNotes || undefined,
      link: "/attendance/corrections",
    });
  }
}

export async function countPendingCorrections(companyId: string) {
  return db.attendanceCorrection.count({ where: { companyId, status: "PENDING" } });
}
