import "server-only";

import { db } from "@/lib/db";
import { financialYearLabel } from "@/lib/financial-year";
import { NotFoundError } from "@/lib/errors";
import type { AuthContext } from "@/server/authorization/context";
import { requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { writeAuditLog } from "./audit.service";
import type {
  CompanyDetailsInput,
  AttendanceConfigInput,
  LeavePolicyStepInput,
  PayrollConfigInput,
} from "@/lib/validation/company";

export async function getCompany(companyId: string) {
  const company = await db.company.findUnique({
    where: { id: companyId },
    include: { attendanceConfig: true, payrollConfig: true },
  });
  if (!company) throw new NotFoundError("Company");
  return company;
}

export async function updateCompanyDetails(ctx: AuthContext, companyId: string, input: CompanyDetailsInput) {
  requirePermission(ctx, PERMISSIONS.COMPANY_MANAGE);

  const before = await getCompany(companyId);
  const company = await db.company.update({
    where: { id: companyId },
    data: {
      name: input.name,
      legalName: input.legalName || null,
      industry: input.industry || null,
      companySize: input.companySize || null,
      country: input.country,
      state: input.state || null,
      timezone: input.timezone,
      currency: input.currency,
      onboardingStep: Math.max(before.onboardingStep, 1),
    },
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "company.details.updated",
    entityType: "Company",
    entityId: companyId,
    oldValue: { name: before.name, currency: before.currency },
    newValue: { name: company.name, currency: company.currency },
  });

  return company;
}

export async function updateAttendanceConfig(ctx: AuthContext, companyId: string, input: AttendanceConfigInput) {
  requirePermission(ctx, PERMISSIONS.COMPANY_MANAGE);

  const config = await db.attendanceConfig.upsert({
    where: { companyId },
    update: {
      workStartTime: input.workStartTime,
      workEndTime: input.workEndTime,
      standardWorkHours: input.standardWorkHours,
      halfDayThresholdHours: input.halfDayThresholdHours,
      lateGraceMinutes: input.lateGraceMinutes,
      weeklyOffDays: input.weeklyOffDays,
    },
    create: {
      companyId,
      workStartTime: input.workStartTime,
      workEndTime: input.workEndTime,
      standardWorkHours: input.standardWorkHours,
      halfDayThresholdHours: input.halfDayThresholdHours,
      lateGraceMinutes: input.lateGraceMinutes,
      weeklyOffDays: input.weeklyOffDays,
    },
  });

  await db.company.update({ where: { id: companyId }, data: { onboardingStep: 2 } });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "company.attendance_config.updated",
    entityType: "AttendanceConfig",
    entityId: config.id,
    newValue: input,
  });

  return config;
}

const DEFAULT_LEAVE_TYPES: { code: string; name: string; isPaid: boolean; carryForward: boolean }[] = [
  { code: "CL", name: "Casual Leave", isPaid: true, carryForward: false },
  { code: "SL", name: "Sick Leave", isPaid: true, carryForward: false },
  { code: "EL", name: "Earned Leave", isPaid: true, carryForward: true },
  { code: "UL", name: "Unpaid Leave", isPaid: false, carryForward: false },
];

/**
 * Creates the company's starter leave types (idempotent — safe to call again
 * if onboarding is resumed) and allocates the current financial year's
 * balance to every existing employee.
 */
export async function applyLeavePolicy(ctx: AuthContext, companyId: string, input: LeavePolicyStepInput) {
  requirePermission(ctx, PERMISSIONS.COMPANY_MANAGE);

  const allocationByCode: Record<string, number> = {
    CL: input.casualLeaveDays,
    SL: input.sickLeaveDays,
    EL: input.earnedLeaveDays,
    UL: 0,
  };

  const company = await db.company.findUnique({ where: { id: companyId }, include: { payrollConfig: true } });
  if (!company) throw new NotFoundError("Company");
  const fyStartMonth = company.payrollConfig?.financialYearStartMonth ?? 4;
  const fyLabel = financialYearLabel(new Date(), fyStartMonth);

  const leaveTypes = await db.$transaction(
    DEFAULT_LEAVE_TYPES.map((lt) =>
      db.leaveType.upsert({
        where: { companyId_code: { companyId, code: lt.code } },
        update: { annualAllocationDays: allocationByCode[lt.code], isPaid: lt.isPaid, carryForwardEnabled: lt.carryForward },
        create: {
          companyId,
          code: lt.code,
          name: lt.name,
          isPaid: lt.isPaid,
          carryForwardEnabled: lt.carryForward,
          annualAllocationDays: allocationByCode[lt.code],
          allowHalfDay: true,
        },
      }),
    ),
  );

  const employees = await db.employee.findMany({ where: { companyId, deletedAt: null }, select: { id: true } });

  await db.$transaction(
    employees.flatMap((emp) =>
      leaveTypes.map((lt) =>
        db.leaveBalance.upsert({
          where: { employeeId_leaveTypeId_financialYear: { employeeId: emp.id, leaveTypeId: lt.id, financialYear: fyLabel } },
          update: { allocatedDays: lt.annualAllocationDays },
          create: {
            companyId,
            employeeId: emp.id,
            leaveTypeId: lt.id,
            financialYear: fyLabel,
            allocatedDays: lt.annualAllocationDays,
          },
        }),
      ),
    ),
  );

  await db.company.update({ where: { id: companyId }, data: { onboardingStep: 3 } });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "company.leave_policy.applied",
    entityType: "Company",
    entityId: companyId,
    newValue: input,
  });

  return leaveTypes;
}

export async function updatePayrollConfigAndFinish(ctx: AuthContext, companyId: string, input: PayrollConfigInput) {
  requirePermission(ctx, PERMISSIONS.COMPANY_MANAGE);

  const config = await db.payrollConfig.upsert({
    where: { companyId },
    update: { payDay: input.payDay, financialYearStartMonth: input.financialYearStartMonth },
    create: { companyId, payDay: input.payDay, financialYearStartMonth: input.financialYearStartMonth },
  });

  await db.company.update({
    where: { id: companyId },
    data: { onboardingStep: 4, onboardingDone: true },
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "company.onboarding.completed",
    entityType: "Company",
    entityId: companyId,
  });

  return config;
}
