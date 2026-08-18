import "server-only";

import { db } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { toDateOnly, eachDayOfInterval } from "@/lib/time";
import { financialYearLabel } from "@/lib/financial-year";
import { writeAuditLog } from "./audit.service";
import { notify } from "./notification.service";
import type { LeaveTypeInput, LeaveRequestInput } from "@/lib/validation/leave";
import type { LeaveUnit, Prisma } from "@prisma/client";

// ---------------------------------------------------------------------------
// Leave types
// ---------------------------------------------------------------------------

export async function listLeaveTypes(companyId: string) {
  return db.leaveType.findMany({ where: { companyId, deletedAt: null }, orderBy: { name: "asc" } });
}

export async function createLeaveType(ctx: AuthContext, companyId: string, input: LeaveTypeInput) {
  requirePermission(ctx, PERMISSIONS.LEAVE_MANAGE_TYPES);

  const existing = await db.leaveType.findFirst({ where: { companyId, code: input.code, deletedAt: null } });
  if (existing) throw new ConflictError("A leave type with this code already exists.");

  const leaveType = await db.leaveType.create({
    data: {
      companyId,
      name: input.name,
      code: input.code,
      annualAllocationDays: input.annualAllocationDays,
      carryForwardEnabled: input.carryForwardEnabled ?? false,
      maxCarryForwardDays: input.maxCarryForwardDays ?? 0,
      isPaid: input.isPaid ?? true,
      allowHalfDay: input.allowHalfDay ?? true,
      requiresHrApproval: input.requiresHrApproval ?? false,
    },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "leave_type.created", entityType: "LeaveType", entityId: leaveType.id, newValue: input });
  return leaveType;
}

export async function deleteLeaveType(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.LEAVE_MANAGE_TYPES);
  const before = await db.leaveType.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Leave type");
  assertTenantMatch(ctx, before.companyId);

  await db.leaveType.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "leave_type.deleted", entityType: "LeaveType", entityId: id, oldValue: { name: before.name } });
}

// ---------------------------------------------------------------------------
// Balances
// ---------------------------------------------------------------------------

async function currentFinancialYear(companyId: string): Promise<string> {
  const config = await db.payrollConfig.findUnique({ where: { companyId } });
  return financialYearLabel(new Date(), config?.financialYearStartMonth ?? 4);
}

export async function getLeaveBalances(companyId: string, employeeId: string, financialYear?: string) {
  const fy = financialYear ?? (await currentFinancialYear(companyId));

  const [types, balances] = await Promise.all([
    db.leaveType.findMany({ where: { companyId, deletedAt: null, isActive: true }, orderBy: { name: "asc" } }),
    db.leaveBalance.findMany({ where: { companyId, employeeId, financialYear: fy } }),
  ]);

  const byType = new Map(balances.map((b) => [b.leaveTypeId, b]));

  return types.map((type) => {
    const balance = byType.get(type.id);
    const allocated = Number(balance?.allocatedDays ?? type.annualAllocationDays);
    const carried = Number(balance?.carriedForwardDays ?? 0);
    const used = Number(balance?.usedDays ?? 0);
    const pending = Number(balance?.pendingDays ?? 0);
    return {
      leaveTypeId: type.id,
      name: type.name,
      code: type.code,
      isPaid: type.isPaid,
      allocated,
      carried,
      used,
      pending,
      available: allocated + carried - used - pending,
    };
  });
}

/**
 * Counts the leave days actually consumed by a request, excluding weekly
 * offs and holidays so a Friday-to-Monday request over a weekend doesn't
 * wrongly burn 4 days of balance.
 */
export async function countLeaveDays(companyId: string, startDate: Date, endDate: Date, unit: LeaveUnit): Promise<number> {
  if (unit !== "FULL_DAY") return 0.5;

  const [config, holidays] = await Promise.all([
    db.attendanceConfig.findUnique({ where: { companyId } }),
    db.holiday.findMany({
      where: { companyId, deletedAt: null, date: { gte: toDateOnly(startDate), lte: toDateOnly(endDate) }, type: { in: ["COMPANY", "REGIONAL"] } },
    }),
  ]);

  const weeklyOffDays = config?.weeklyOffDays ?? [0, 6];
  const holidayTimes = new Set(holidays.map((h) => toDateOnly(h.date).getTime()));

  return eachDayOfInterval(startDate, endDate).filter(
    (day) => !weeklyOffDays.includes(day.getUTCDay()) && !holidayTimes.has(day.getTime()),
  ).length;
}

// ---------------------------------------------------------------------------
// Leave requests
// ---------------------------------------------------------------------------

export async function submitLeaveRequest(ctx: AuthContext, companyId: string, input: LeaveRequestInput) {
  requirePermission(ctx, PERMISSIONS.LEAVE_REQUEST);
  if (!ctx.employeeId) throw new ConflictError("Your user account is not linked to an employee record.");

  const startDate = toDateOnly(new Date(input.startDate));
  const endDate = toDateOnly(new Date(input.endDate));

  const leaveType = await db.leaveType.findUnique({ where: { id: input.leaveTypeId } });
  if (!leaveType) throw new NotFoundError("Leave type");
  assertTenantMatch(ctx, leaveType.companyId);
  if (input.unit !== "FULL_DAY" && !leaveType.allowHalfDay) {
    throw new ValidationError("This leave type does not allow half days.");
  }

  const overlapping = await db.leaveRequest.findFirst({
    where: {
      companyId,
      employeeId: ctx.employeeId,
      status: { in: ["PENDING_MANAGER", "PENDING_HR", "APPROVED"] },
      startDate: { lte: endDate },
      endDate: { gte: startDate },
    },
  });
  if (overlapping) throw new ConflictError("You already have a leave request covering these dates.");

  const totalDays = await countLeaveDays(companyId, startDate, endDate, input.unit);
  if (totalDays <= 0) throw new ValidationError("The selected dates contain no working days.");

  const fy = await currentFinancialYear(companyId);
  const balances = await getLeaveBalances(companyId, ctx.employeeId, fy);
  const balance = balances.find((b) => b.leaveTypeId === input.leaveTypeId);

  // Unpaid leave intentionally has no balance ceiling.
  if (leaveType.isPaid && balance && totalDays > balance.available) {
    throw new ValidationError(
      `Insufficient balance: you have ${balance.available} day(s) of ${leaveType.name} available but requested ${totalDays}.`,
    );
  }

  const employee = await db.employee.findUnique({
    where: { id: ctx.employeeId },
    select: { managerId: true, firstName: true, lastName: true, manager: { select: { userId: true } } },
  });

  const request = await db.$transaction(async (tx) => {
    const created = await tx.leaveRequest.create({
      data: {
        companyId,
        employeeId: ctx.employeeId!,
        leaveTypeId: input.leaveTypeId,
        startDate,
        endDate,
        unit: input.unit,
        totalDays,
        reason: input.reason,
        // With no assigned manager the request goes straight to HR rather
        // than getting stuck in a queue nobody owns.
        status: employee?.managerId ? "PENDING_MANAGER" : "PENDING_HR",
      },
    });

    // Balance is reserved as *pending*, not deducted — the deduction only
    // happens on final approval, per the spec's explicit rule.
    await tx.leaveBalance.upsert({
      where: { employeeId_leaveTypeId_financialYear: { employeeId: ctx.employeeId!, leaveTypeId: input.leaveTypeId, financialYear: fy } },
      update: { pendingDays: { increment: totalDays } },
      create: {
        companyId,
        employeeId: ctx.employeeId!,
        leaveTypeId: input.leaveTypeId,
        financialYear: fy,
        allocatedDays: leaveType.annualAllocationDays,
        pendingDays: totalDays,
      },
    });

    return created;
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "leave_request.submitted",
    entityType: "LeaveRequest",
    entityId: request.id,
    newValue: { leaveType: leaveType.name, startDate, endDate, totalDays },
  });

  if (employee?.manager?.userId) {
    await notify({
      companyId,
      userId: employee.manager.userId,
      type: "LEAVE_SUBMITTED",
      title: `${employee.firstName} ${employee.lastName} requested leave`,
      body: `${leaveType.name} · ${totalDays} day(s)`,
      link: "/leave/requests",
    });
  }

  return request;
}

export async function listLeaveRequests(ctx: AuthContext, companyId: string, opts: { mineOnly?: boolean; status?: string } = {}) {
  const canSeeAll = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.LEAVE_READ_ALL);
  const mineOnly = opts.mineOnly || !canSeeAll;

  const where: Prisma.LeaveRequestWhereInput = {
    companyId,
    ...(mineOnly && ctx.employeeId ? { employeeId: ctx.employeeId } : {}),
    ...(opts.status ? { status: opts.status as never } : {}),
  };

  // A manager who is not HR/admin only sees their own direct reports.
  if (!mineOnly && !ctx.isSuperAdmin && !ctx.permissions.has(PERMISSIONS.LEAVE_APPROVE_HR) && ctx.employeeId) {
    where.employee = { managerId: ctx.employeeId };
  }

  return db.leaveRequest.findMany({
    where,
    include: {
      employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true } },
      leaveType: { select: { name: true, isPaid: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/**
 * Advances a leave request through the approval chain. Balance movement
 * (pending -> used, or pending released) happens in the same transaction as
 * the status change so a partially-applied approval is impossible.
 */
export async function decideLeaveRequest(
  ctx: AuthContext,
  companyId: string,
  requestId: string,
  decision: "APPROVE" | "REJECT",
  notes?: string,
) {
  const request = await db.leaveRequest.findUnique({
    where: { id: requestId },
    include: {
      leaveType: true,
      employee: { select: { userId: true, managerId: true, firstName: true, lastName: true } },
    },
  });
  if (!request) throw new NotFoundError("Leave request");
  assertTenantMatch(ctx, request.companyId);

  // Separation of duties: nobody approves their own leave, regardless of how
  // senior their role is. Enforced here rather than only in the UI, since a
  // server action can be invoked directly by POST.
  if (request.employeeId === ctx.employeeId) {
    throw new ConflictError("You cannot approve or reject your own leave request.");
  }

  const isHr = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.LEAVE_APPROVE_HR);
  const isManager = ctx.permissions.has(PERMISSIONS.LEAVE_APPROVE_MANAGER);

  if (request.status === "PENDING_MANAGER") {
    const isAssignedManager = ctx.employeeId === request.employee.managerId;
    if (!isHr && !(isManager && isAssignedManager)) {
      throw new ConflictError("Only this employee's manager or HR can action this request.");
    }
  } else if (request.status === "PENDING_HR") {
    if (!isHr) throw new ConflictError("Only HR can action this request.");
  } else {
    throw new ConflictError("This request has already been decided.");
  }

  const fy = await currentFinancialYear(companyId);
  const totalDays = Number(request.totalDays);
  const now = new Date();

  // Manager approval on a type requiring HR sign-off moves to PENDING_HR
  // rather than completing — the balance stays reserved meanwhile.
  const nextStatus =
    decision === "REJECT"
      ? "REJECTED"
      : request.status === "PENDING_MANAGER" && request.leaveType.requiresHrApproval
        ? "PENDING_HR"
        : "APPROVED";

  await db.$transaction(async (tx) => {
    await tx.leaveRequest.update({
      where: { id: requestId },
      data: {
        status: nextStatus,
        ...(request.status === "PENDING_MANAGER"
          ? { managerApproverId: ctx.employeeId, managerActedAt: now, managerNotes: notes ?? null }
          : { hrApproverId: ctx.employeeId, hrActedAt: now, hrNotes: notes ?? null }),
      },
    });

    if (nextStatus === "APPROVED") {
      await tx.leaveBalance.update({
        where: { employeeId_leaveTypeId_financialYear: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, financialYear: fy } },
        data: { pendingDays: { decrement: totalDays }, usedDays: { increment: totalDays } },
      });
    } else if (nextStatus === "REJECTED") {
      await tx.leaveBalance.update({
        where: { employeeId_leaveTypeId_financialYear: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, financialYear: fy } },
        data: { pendingDays: { decrement: totalDays } },
      });
    }
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: `leave_request.${nextStatus.toLowerCase()}`,
    entityType: "LeaveRequest",
    entityId: requestId,
    oldValue: { status: request.status },
    newValue: { status: nextStatus, notes },
  });

  if (request.employee.userId && (nextStatus === "APPROVED" || nextStatus === "REJECTED")) {
    await notify({
      companyId,
      userId: request.employee.userId,
      type: nextStatus === "APPROVED" ? "LEAVE_APPROVED" : "LEAVE_REJECTED",
      title: `Leave ${nextStatus.toLowerCase()}`,
      body: `${request.leaveType.name} · ${totalDays} day(s)`,
      link: "/leave",
    });
  }

  return nextStatus;
}

export async function cancelLeaveRequest(ctx: AuthContext, companyId: string, requestId: string) {
  const request = await db.leaveRequest.findUnique({ where: { id: requestId } });
  if (!request) throw new NotFoundError("Leave request");
  assertTenantMatch(ctx, request.companyId);
  if (request.employeeId !== ctx.employeeId) throw new ConflictError("You can only cancel your own requests.");
  if (request.status === "APPROVED" || request.status === "REJECTED" || request.status === "CANCELLED") {
    throw new ConflictError("This request can no longer be cancelled.");
  }

  const fy = await currentFinancialYear(companyId);

  await db.$transaction(async (tx) => {
    await tx.leaveRequest.update({ where: { id: requestId }, data: { status: "CANCELLED" } });
    await tx.leaveBalance.update({
      where: { employeeId_leaveTypeId_financialYear: { employeeId: request.employeeId, leaveTypeId: request.leaveTypeId, financialYear: fy } },
      data: { pendingDays: { decrement: Number(request.totalDays) } },
    });
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "leave_request.cancelled", entityType: "LeaveRequest", entityId: requestId });
}

export async function countPendingLeaveRequests(companyId: string) {
  return db.leaveRequest.count({ where: { companyId, status: { in: ["PENDING_MANAGER", "PENDING_HR"] } } });
}
