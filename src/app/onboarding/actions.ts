"use server";

import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { requireCompanyContext } from "@/server/authorization/context";
import * as companyService from "@/server/services/company.service";
import {
  companyDetailsSchema,
  attendanceConfigSchema,
  leavePolicyStepSchema,
  payrollConfigSchema,
} from "@/lib/validation/company";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

function fieldErrorsFromZod(err: ZodError): Record<string, string[]> {
  return err.flatten().fieldErrors as Record<string, string[]>;
}

export async function saveCompanyDetailsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = companyDetailsSchema.safeParse({
    name: formData.get("name"),
    legalName: formData.get("legalName"),
    industry: formData.get("industry"),
    companySize: formData.get("companySize"),
    country: formData.get("country"),
    state: formData.get("state"),
    timezone: formData.get("timezone"),
    currency: formData.get("currency"),
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    const ctx = await requireCompanyContext();
    await companyService.updateCompanyDetails(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message };
  }
  return { success: "step-1-done" };
}

export async function saveAttendanceConfigAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const weeklyOffDays = formData.getAll("weeklyOffDays").map(String);
  const parsed = attendanceConfigSchema.safeParse({
    workStartTime: formData.get("workStartTime"),
    workEndTime: formData.get("workEndTime"),
    standardWorkHours: formData.get("standardWorkHours"),
    halfDayThresholdHours: formData.get("halfDayThresholdHours"),
    lateGraceMinutes: formData.get("lateGraceMinutes"),
    weeklyOffDays,
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    const ctx = await requireCompanyContext();
    await companyService.updateAttendanceConfig(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message };
  }
  return { success: "step-2-done" };
}

export async function saveLeavePolicyAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = leavePolicyStepSchema.safeParse({
    casualLeaveDays: formData.get("casualLeaveDays"),
    sickLeaveDays: formData.get("sickLeaveDays"),
    earnedLeaveDays: formData.get("earnedLeaveDays"),
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    const ctx = await requireCompanyContext();
    await companyService.applyLeavePolicy(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message };
  }
  return { success: "step-3-done" };
}

export async function skipOnboardingAction(): Promise<void> {
  const ctx = await requireCompanyContext();
  const company = await companyService.getCompany(ctx.companyId);
  await companyService.updatePayrollConfigAndFinish(ctx, ctx.companyId, {
    payDay: company.payrollConfig?.payDay ?? 1,
    financialYearStartMonth: company.payrollConfig?.financialYearStartMonth ?? 4,
  });
  redirect("/dashboard");
}

export async function savePayrollConfigAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = payrollConfigSchema.safeParse({
    payDay: formData.get("payDay"),
    financialYearStartMonth: formData.get("financialYearStartMonth"),
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: fieldErrorsFromZod(parsed.error) };

  try {
    const ctx = await requireCompanyContext();
    await companyService.updatePayrollConfigAndFinish(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    const safe = toSafeError(err);
    return { error: safe.message };
  }
  redirect("/dashboard");
}
