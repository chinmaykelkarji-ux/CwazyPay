import "server-only";

import { db } from "@/lib/db";
import { ConflictError, NotFoundError, PayrollCalculationError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { startOfMonth, endOfMonth, eachDayOfInterval, toDateOnly } from "@/lib/time";
import { financialYearLabel } from "@/lib/financial-year";
import { toNumber, round2 } from "@/lib/money";
import { calculatePayroll, type EngineComponent, type EngineAdjustment } from "@/server/payroll/engine";
import { getRuleSet } from "@/server/payroll/statutory-rules";
import { getApplicableAssignment } from "./salary.service";
import { writeAuditLog } from "./audit.service";
import { notify } from "./notification.service";
import type { RoundingMode } from "@/lib/money";
import type { PayrollRunStatus } from "@prisma/client";

/**
 * Statuses in which a payroll run is immutable to normal operations.
 * Once LOCKED, historical payroll must remain reproducible — later salary
 * changes, attendance edits or employee updates must not alter it.
 */
const IMMUTABLE_STATUSES: PayrollRunStatus[] = ["LOCKED", "PAID"];

export async function listPayrollRuns(companyId: string) {
  return db.payrollRun.findMany({
    where: { companyId },
    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
    include: { _count: { select: { items: true } } },
  });
}

export async function getPayrollRun(companyId: string, runId: string) {
  const run = await db.payrollRun.findUnique({
    where: { id: runId },
    include: {
      items: {
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true, department: { select: { name: true } } },
          },
        },
        orderBy: { employee: { firstName: "asc" } },
      },
      adjustments: true,
    },
  });
  if (!run || run.companyId !== companyId) throw new NotFoundError("Payroll run");
  return run;
}

export async function createPayrollRun(ctx: AuthContext, companyId: string, periodMonth: number, periodYear: number) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_RUN);

  const existing = await db.payrollRun.findFirst({ where: { companyId, periodMonth, periodYear } });
  if (existing) throw new ConflictError("A payroll run already exists for this period.");

  const run = await db.payrollRun.create({
    data: { companyId, periodMonth, periodYear, status: "DRAFT", createdById: ctx.userId },
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "payroll_run.created",
    entityType: "PayrollRun",
    entityId: run.id,
    newValue: { periodMonth, periodYear },
  });

  return run;
}

/**
 * Computes the payable-day picture for one employee in a period.
 * Unpaid leave becomes loss of pay; paid leave, holidays and weekly offs
 * remain payable. Absent days with no approved leave are also loss of pay.
 */
async function buildAttendanceContext(companyId: string, employeeId: string, periodStart: Date, periodEnd: Date) {
  const [config, holidays, attendance, leaves] = await Promise.all([
    db.attendanceConfig.findUnique({ where: { companyId } }),
    db.holiday.findMany({
      where: { companyId, deletedAt: null, date: { gte: periodStart, lte: periodEnd }, type: { in: ["COMPANY", "REGIONAL"] } },
    }),
    db.attendance.findMany({ where: { companyId, employeeId, date: { gte: periodStart, lte: periodEnd } } }),
    db.leaveRequest.findMany({
      where: { companyId, employeeId, status: "APPROVED", startDate: { lte: periodEnd }, endDate: { gte: periodStart } },
      include: { leaveType: { select: { isPaid: true } } },
    }),
  ]);

  const weeklyOffDays = config?.weeklyOffDays ?? [0, 6];
  const holidayTimes = new Set(holidays.map((h) => toDateOnly(h.date).getTime()));
  const attendanceByDay = new Map(attendance.map((a) => [toDateOnly(a.date).getTime(), a]));

  const allDays = eachDayOfInterval(periodStart, periodEnd);
  const workingDayList = allDays.filter((d) => !weeklyOffDays.includes(d.getUTCDay()) && !holidayTimes.has(d.getTime()));

  let lopDays = 0;
  for (const day of workingDayList) {
    const record = attendanceByDay.get(day.getTime());
    const leave = leaves.find((l) => toDateOnly(l.startDate) <= day && toDateOnly(l.endDate) >= day);

    if (leave) {
      const fraction = leave.unit === "FULL_DAY" ? 1 : 0.5;
      if (!leave.leaveType.isPaid) lopDays += fraction;
      continue;
    }
    if (!record || record.status === "ABSENT") {
      lopDays += 1;
    } else if (record.status === "HALF_DAY") {
      lopDays += 0.5;
    }
  }

  const workingDays = workingDayList.length;
  const overtimeMinutes = attendance.reduce((sum, a) => sum + (a.overtimeMinutes ?? 0), 0);

  return {
    workingDays,
    paidDays: round2(Math.max(0, workingDays - lopDays)),
    lopDays: round2(lopDays),
    overtimeMinutes,
  };
}

/**
 * Calculates (or recalculates) every payroll item in a run.
 * Locked and paid runs are refused outright so historical payroll can never
 * be silently rewritten by a recalculation.
 */
export async function calculatePayrollRun(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_RUN);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (IMMUTABLE_STATUSES.includes(run.status)) {
    throw new ConflictError(`This payroll run is ${run.status.toLowerCase()} and can no longer be recalculated.`);
  }
  if (run.status === "APPROVED") {
    throw new ConflictError("Approved payroll must be reverted to review before recalculating.");
  }

  const periodStart = startOfMonth(run.periodYear, run.periodMonth);
  const periodEnd = endOfMonth(run.periodYear, run.periodMonth);

  const [company, payrollConfig, employees] = await Promise.all([
    db.company.findUnique({ where: { id: companyId } }),
    db.payrollConfig.findUnique({ where: { companyId } }),
    db.employee.findMany({
      where: {
        companyId,
        deletedAt: null,
        joiningDate: { lte: periodEnd },
        employmentStatus: { in: ["ACTIVE", "ON_LEAVE", "NOTICE_PERIOD"] },
      },
      select: { id: true, employeeCode: true, userId: true },
    }),
  ]);

  const roundingMode = (payrollConfig?.roundingMode ?? "NEAREST_RUPEE") as RoundingMode;
  const fyLabel = financialYearLabel(periodStart, payrollConfig?.financialYearStartMonth ?? 4);
  const statutoryRules = getRuleSet(company?.country ?? "IN", fyLabel, company?.state ?? undefined);

  await db.payrollRun.update({ where: { id: runId }, data: { status: "CALCULATING" } });

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;
  let processed = 0;
  const skipped: string[] = [];

  for (const employee of employees) {
    const assignment = await getApplicableAssignment(companyId, employee.id, periodEnd);
    if (!assignment) {
      // An employee with no salary assigned for this period is skipped
      // rather than being silently paid zero.
      skipped.push(employee.employeeCode);
      continue;
    }

    const attendanceContext = await buildAttendanceContext(companyId, employee.id, periodStart, periodEnd);

    const components: EngineComponent[] = assignment.salaryStructure.components.map((line) => ({
      code: line.salaryComponent.code,
      name: line.salaryComponent.name,
      type: line.salaryComponent.type,
      calcType: line.salaryComponent.calcType === "PERCENTAGE" ? "PERCENTAGE" : "FIXED",
      amount: line.amount ? toNumber(line.amount) : 0,
      percentage: line.percentage ? toNumber(line.percentage) : 0,
      percentageOf: line.salaryComponent.percentageOf ?? undefined,
      sortOrder: line.salaryComponent.sortOrder,
    }));

    const adjustmentRows = await db.payrollAdjustment.findMany({ where: { payrollRunId: runId, employeeId: employee.id } });
    const adjustments: EngineAdjustment[] = adjustmentRows.map((a) => ({
      label: a.label,
      type: a.type as EngineAdjustment["type"],
      amount: toNumber(a.amount),
    }));

    // Overtime rate derives from the monthly basic and the standard working
    // pattern, so it scales with the employee's own salary.
    const basicLine = components.find((c) => c.code === "BASIC");
    const monthlyBasic = basicLine?.amount ?? 0;
    const standardDailyHours = toNumber((await db.attendanceConfig.findUnique({ where: { companyId } }))?.standardWorkHours ?? 8);
    const overtimeHourlyRate =
      attendanceContext.workingDays > 0 && standardDailyHours > 0
        ? round2(monthlyBasic / attendanceContext.workingDays / standardDailyHours)
        : 0;

    const result = calculatePayroll({
      employeeCode: employee.employeeCode,
      periodMonth: run.periodMonth,
      periodYear: run.periodYear,
      components,
      workingDays: attendanceContext.workingDays,
      paidDays: attendanceContext.paidDays,
      lopDays: attendanceContext.lopDays,
      overtimeMinutes: attendanceContext.overtimeMinutes,
      overtimeHourlyRate,
      adjustments,
      statutoryRules,
      roundingMode,
    });

    await db.payrollItem.upsert({
      where: { payrollRunId_employeeId: { payrollRunId: runId, employeeId: employee.id } },
      update: {
        salaryAssignmentId: assignment.id,
        grossEarnings: result.grossEarnings,
        totalDeductions: result.totalDeductions,
        netSalary: result.netSalary,
        workingDays: result.workingDays,
        paidDays: result.paidDays,
        lopDays: result.lopDays,
        breakdown: result.breakdown,
      },
      create: {
        companyId,
        payrollRunId: runId,
        employeeId: employee.id,
        salaryAssignmentId: assignment.id,
        grossEarnings: result.grossEarnings,
        totalDeductions: result.totalDeductions,
        netSalary: result.netSalary,
        workingDays: result.workingDays,
        paidDays: result.paidDays,
        lopDays: result.lopDays,
        breakdown: result.breakdown,
      },
    });

    totalGross = round2(totalGross + result.grossEarnings);
    totalDeductions = round2(totalDeductions + result.totalDeductions);
    totalNet = round2(totalNet + result.netSalary);
    processed += 1;
  }

  if (processed === 0) {
    await db.payrollRun.update({ where: { id: runId }, data: { status: "DRAFT" } });
    throw new PayrollCalculationError(
      "No employees have a salary structure assigned for this period. Assign salaries before running payroll.",
    );
  }

  const updated = await db.payrollRun.update({
    where: { id: runId },
    data: {
      status: "REVIEW",
      calculatedAt: new Date(),
      totalEmployees: processed,
      grossPayroll: totalGross,
      totalDeductions,
      netPayroll: totalNet,
    },
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "payroll_run.calculated",
    entityType: "PayrollRun",
    entityId: runId,
    newValue: { processed, skipped, totalGross, totalDeductions, totalNet },
  });

  return { run: updated, processed, skipped };
}

export async function approvePayrollRun(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_APPROVE);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (run.status !== "REVIEW") throw new ConflictError("Only a payroll run in review can be approved.");

  const updated = await db.payrollRun.update({
    where: { id: runId },
    data: { status: "APPROVED", approvedById: ctx.userId, approvedAt: new Date() },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "payroll_run.approved", entityType: "PayrollRun", entityId: runId, oldValue: { status: run.status }, newValue: { status: "APPROVED" } });
  return updated;
}

export async function revertPayrollRunToReview(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_APPROVE);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (run.status !== "APPROVED") throw new ConflictError("Only an approved run can be sent back to review.");

  const updated = await db.payrollRun.update({
    where: { id: runId },
    data: { status: "REVIEW", approvedById: null, approvedAt: null },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "payroll_run.reverted", entityType: "PayrollRun", entityId: runId, oldValue: { status: "APPROVED" }, newValue: { status: "REVIEW" } });
  return updated;
}

/**
 * Locking freezes the run and generates a payslip per item, transactionally.
 * After this point the run is immutable to normal users; corrections must go
 * through an adjustment in a later period rather than editing history.
 */
export async function lockPayrollRun(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_LOCK);

  const run = await db.payrollRun.findUnique({ where: { id: runId }, include: { items: true } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (run.status !== "APPROVED") throw new ConflictError("Only an approved payroll run can be locked.");

  const lockedAt = new Date();

  await db.$transaction(async (tx) => {
    await tx.payrollRun.update({ where: { id: runId }, data: { status: "LOCKED", lockedAt } });

    for (const item of run.items) {
      await tx.payslip.upsert({
        where: { payrollRunId_employeeId: { payrollRunId: runId, employeeId: item.employeeId } },
        update: { netSalary: item.netSalary, generatedAt: lockedAt },
        create: {
          companyId,
          payrollRunId: runId,
          employeeId: item.employeeId,
          periodMonth: run.periodMonth,
          periodYear: run.periodYear,
          netSalary: item.netSalary,
          generatedAt: lockedAt,
        },
      });
    }
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "payroll_run.locked",
    entityType: "PayrollRun",
    entityId: runId,
    newValue: { lockedAt, payslipsGenerated: run.items.length },
  });

  // Notify each employee that their payslip is available.
  const employees = await db.employee.findMany({
    where: { id: { in: run.items.map((i) => i.employeeId) } },
    select: { userId: true },
  });
  for (const emp of employees) {
    if (!emp.userId) continue;
    await notify({
      companyId,
      userId: emp.userId,
      type: "PAYSLIP_GENERATED",
      title: "Your payslip is ready",
      body: `Payslip for ${run.periodMonth}/${run.periodYear} has been generated.`,
      link: "/payslips",
    });
  }

  return run;
}

export async function markPayrollRunPaid(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_LOCK);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (run.status !== "LOCKED") throw new ConflictError("Only a locked payroll run can be marked as paid.");

  const updated = await db.payrollRun.update({ where: { id: runId }, data: { status: "PAID", paidAt: new Date() } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "payroll_run.paid", entityType: "PayrollRun", entityId: runId, newValue: { paidAt: updated.paidAt } });
  return updated;
}

export async function cancelPayrollRun(ctx: AuthContext, companyId: string, runId: string) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_APPROVE);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (IMMUTABLE_STATUSES.includes(run.status)) {
    throw new ConflictError("A locked or paid payroll run cannot be cancelled.");
  }

  const updated = await db.payrollRun.update({ where: { id: runId }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "payroll_run.cancelled", entityType: "PayrollRun", entityId: runId });
  return updated;
}

export async function addPayrollAdjustment(
  ctx: AuthContext,
  companyId: string,
  runId: string,
  input: { employeeId: string; type: "BONUS" | "DEDUCTION" | "REIMBURSEMENT" | "ARREAR" | "OTHER"; label: string; amount: number; notes?: string },
) {
  requirePermission(ctx, PERMISSIONS.PAYROLL_RUN);

  const run = await db.payrollRun.findUnique({ where: { id: runId } });
  if (!run) throw new NotFoundError("Payroll run");
  assertTenantMatch(ctx, run.companyId);
  if (IMMUTABLE_STATUSES.includes(run.status) || run.status === "APPROVED") {
    throw new ConflictError("Adjustments can only be added while the run is in draft or review.");
  }

  const adjustment = await db.payrollAdjustment.create({
    data: {
      companyId,
      payrollRunId: runId,
      employeeId: input.employeeId,
      type: input.type,
      label: input.label,
      amount: input.amount,
      notes: input.notes ?? null,
      createdById: ctx.userId,
    },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "payroll_adjustment.added", entityType: "PayrollAdjustment", entityId: adjustment.id, newValue: input });
  return adjustment;
}

export async function listPayslipsForEmployee(companyId: string, employeeId: string) {
  return db.payslip.findMany({
    where: { companyId, employeeId },
    orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }],
  });
}

export async function getPayslipDetail(ctx: AuthContext, companyId: string, payslipId: string) {
  const payslip = await db.payslip.findUnique({
    where: { id: payslipId },
    include: { payrollRun: true },
  });
  if (!payslip) throw new NotFoundError("Payslip");
  assertTenantMatch(ctx, payslip.companyId);

  // Employees may only read their own payslip; wider access needs the
  // explicit payslip:read_all permission.
  const isOwn = payslip.employeeId === ctx.employeeId;
  if (!isOwn && !ctx.isSuperAdmin && !ctx.permissions.has(PERMISSIONS.PAYSLIP_READ_ALL)) {
    requirePermission(ctx, PERMISSIONS.PAYSLIP_READ_ALL);
  }

  const [item, employee, company] = await Promise.all([
    db.payrollItem.findUnique({ where: { payrollRunId_employeeId: { payrollRunId: payslip.payrollRunId, employeeId: payslip.employeeId } } }),
    db.employee.findUnique({
      where: { id: payslip.employeeId },
      include: { department: { select: { name: true } }, designation: { select: { title: true } } },
    }),
    db.company.findUnique({ where: { id: companyId } }),
  ]);

  if (!item || !employee || !company) throw new NotFoundError("Payslip detail");
  return { payslip, item, employee, company };
}
