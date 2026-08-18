"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireCompanyContext } from "@/server/authorization/context";
import * as payrollService from "@/server/services/payroll.service";
import * as salaryService from "@/server/services/salary.service";
import { salaryComponentSchema, salaryStructureSchema, salaryAssignmentSchema } from "@/lib/validation/salary";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

const createRunSchema = z.object({
  periodMonth: z.coerce.number().int().min(1).max(12),
  periodYear: z.coerce.number().int().min(2000).max(2100),
});

export async function createPayrollRunAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = createRunSchema.safeParse({
    periodMonth: formData.get("periodMonth"),
    periodYear: formData.get("periodYear"),
  });
  if (!parsed.success) return { error: "Choose a valid payroll period." };

  let runId: string;
  try {
    const ctx = await requireCompanyContext();
    const run = await payrollService.createPayrollRun(ctx, ctx.companyId, parsed.data.periodMonth, parsed.data.periodYear);
    runId = run.id;
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/payroll/runs");
  redirect(`/payroll/runs/${runId}`);
}

export async function calculatePayrollRunAction(runId: string) {
  const ctx = await requireCompanyContext();
  const result = await payrollService.calculatePayrollRun(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payroll");
  return { processed: result.processed, skipped: result.skipped };
}

export async function approvePayrollRunAction(runId: string) {
  const ctx = await requireCompanyContext();
  await payrollService.approvePayrollRun(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
}

export async function revertPayrollRunAction(runId: string) {
  const ctx = await requireCompanyContext();
  await payrollService.revertPayrollRunToReview(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
}

export async function lockPayrollRunAction(runId: string) {
  const ctx = await requireCompanyContext();
  await payrollService.lockPayrollRun(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payslips");
}

export async function markPaidAction(runId: string) {
  const ctx = await requireCompanyContext();
  await payrollService.markPayrollRunPaid(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
}

export async function cancelPayrollRunAction(runId: string) {
  const ctx = await requireCompanyContext();
  await payrollService.cancelPayrollRun(ctx, ctx.companyId, runId);
  revalidatePath(`/payroll/runs/${runId}`);
  revalidatePath("/payroll/runs");
}

// --- Salary configuration ---------------------------------------------------

export async function createSalaryComponentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = salaryComponentSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code"),
    type: formData.get("type"),
    calcType: formData.get("calcType"),
    percentageOf: formData.get("percentageOf"),
    isTaxable: formData.get("isTaxable") === "on",
    sortOrder: formData.get("sortOrder") || 0,
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await salaryService.createSalaryComponent(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/payroll/salary-structures");
  return { success: "created" };
}

export async function createSalaryStructureAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const componentIds = formData.getAll("componentId").map(String);
  const lines = componentIds
    .map((id) => ({
      salaryComponentId: id,
      amount: Number(formData.get(`amount_${id}`) || 0),
      percentage: Number(formData.get(`percentage_${id}`) || 0),
    }))
    .filter((l) => l.amount > 0 || l.percentage > 0);

  const parsed = salaryStructureSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description"),
    lines,
  });
  if (!parsed.success) {
    return { error: "Add at least one component with a value.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await salaryService.createSalaryStructure(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/payroll/salary-structures");
  return { success: "created" };
}

export async function assignSalaryAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = salaryAssignmentSchema.safeParse({
    employeeId: formData.get("employeeId"),
    salaryStructureId: formData.get("salaryStructureId"),
    annualCtc: formData.get("annualCtc"),
    effectiveFrom: formData.get("effectiveFrom"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await salaryService.assignSalary(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/payroll/salary-structures");
  return { success: "assigned" };
}
