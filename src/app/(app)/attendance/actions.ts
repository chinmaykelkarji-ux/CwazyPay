"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { requireCompanyContext } from "@/server/authorization/context";
import * as attendanceService from "@/server/services/attendance.service";
import { toSafeError } from "@/lib/errors";
import { parseDateInput } from "@/lib/time";
import type { ActionState } from "@/types/action-state";

async function clientIp(): Promise<string | undefined> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
}

export async function checkInAction(): Promise<ActionState> {
  try {
    const ctx = await requireCompanyContext();
    if (!ctx.employeeId) return { error: "Your account is not linked to an employee record." };
    await attendanceService.checkIn(ctx, ctx.companyId, ctx.employeeId, await clientIp());
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/attendance");
  revalidatePath("/dashboard");
  return { success: "checked-in" };
}

export async function checkOutAction(): Promise<ActionState> {
  try {
    const ctx = await requireCompanyContext();
    if (!ctx.employeeId) return { error: "Your account is not linked to an employee record." };
    await attendanceService.checkOut(ctx, ctx.companyId, ctx.employeeId, await clientIp());
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/attendance");
  revalidatePath("/dashboard");
  return { success: "checked-out" };
}

const correctionSchema = z.object({
  date: z.string().min(1, "Pick a date"),
  fieldChanged: z.enum(["checkInAt", "checkOutAt"]),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Enter a valid time"),
  reason: z.string().trim().min(5, "Give a short reason (at least 5 characters)").max(500),
});

export async function requestCorrectionAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = correctionSchema.safeParse({
    date: formData.get("date"),
    fieldChanged: formData.get("fieldChanged"),
    time: formData.get("time"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  try {
    const ctx = await requireCompanyContext();
    const date = parseDateInput(parsed.data.date);
    const [h, m] = parsed.data.time.split(":").map(Number);
    const newValue = new Date(date);
    newValue.setUTCHours(h, m, 0, 0);

    await attendanceService.requestAttendanceCorrection(ctx, ctx.companyId, {
      date,
      fieldChanged: parsed.data.fieldChanged,
      newValue: newValue.toISOString(),
      reason: parsed.data.reason,
    });
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/attendance/corrections");
  return { success: "requested" };
}

export async function reviewCorrectionAction(correctionId: string, decision: "APPROVED" | "REJECTED", notes?: string) {
  const ctx = await requireCompanyContext();
  await attendanceService.reviewAttendanceCorrection(ctx, ctx.companyId, correctionId, decision, notes);
  revalidatePath("/attendance/corrections");
  revalidatePath("/attendance");
}
