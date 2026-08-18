"use server";

import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/server/authorization/context";
import * as leaveService from "@/server/services/leave.service";
import * as holidayService from "@/server/services/holiday.service";
import { leaveRequestSchema, leaveTypeSchema, holidaySchema } from "@/lib/validation/leave";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

export async function submitLeaveRequestAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = leaveRequestSchema.safeParse({
    leaveTypeId: formData.get("leaveTypeId"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    unit: formData.get("unit"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await leaveService.submitLeaveRequest(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/leave");
  revalidatePath("/leave/requests");
  return { success: "submitted" };
}

export async function decideLeaveRequestAction(requestId: string, decision: "APPROVE" | "REJECT", notes?: string) {
  const ctx = await requireCompanyContext();
  await leaveService.decideLeaveRequest(ctx, ctx.companyId, requestId, decision, notes);
  revalidatePath("/leave");
  revalidatePath("/leave/requests");
}

export async function cancelLeaveRequestAction(requestId: string) {
  const ctx = await requireCompanyContext();
  await leaveService.cancelLeaveRequest(ctx, ctx.companyId, requestId);
  revalidatePath("/leave");
  revalidatePath("/leave/requests");
}

export async function createLeaveTypeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = leaveTypeSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code"),
    annualAllocationDays: formData.get("annualAllocationDays"),
    carryForwardEnabled: formData.get("carryForwardEnabled") === "on",
    maxCarryForwardDays: formData.get("maxCarryForwardDays") || 0,
    isPaid: formData.get("isPaid") === "on",
    allowHalfDay: formData.get("allowHalfDay") === "on",
    requiresHrApproval: formData.get("requiresHrApproval") === "on",
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await leaveService.createLeaveType(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/leave/types");
  return { success: "created" };
}

export async function deleteLeaveTypeAction(id: string) {
  const ctx = await requireCompanyContext();
  await leaveService.deleteLeaveType(ctx, ctx.companyId, id);
  revalidatePath("/leave/types");
}

export async function createHolidayAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = holidaySchema.safeParse({
    name: formData.get("name"),
    date: formData.get("date"),
    type: formData.get("type"),
    description: formData.get("description"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    await holidayService.createHoliday(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/holidays");
  return { success: "created" };
}

export async function deleteHolidayAction(id: string) {
  const ctx = await requireCompanyContext();
  await holidayService.deleteHoliday(ctx, ctx.companyId, id);
  revalidatePath("/holidays");
}
