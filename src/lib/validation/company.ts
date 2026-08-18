import { z } from "zod";

export const companyDetailsSchema = z.object({
  name: z.string().trim().min(2).max(120),
  legalName: z.string().trim().max(160).optional().or(z.literal("")),
  industry: z.string().trim().max(80).optional().or(z.literal("")),
  companySize: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().min(2).max(2),
  state: z.string().trim().max(80).optional().or(z.literal("")),
  timezone: z.string().trim().min(1).max(60),
  currency: z.string().trim().length(3),
});
export type CompanyDetailsInput = z.infer<typeof companyDetailsSchema>;

export const attendanceConfigSchema = z.object({
  workStartTime: z.string().regex(/^\d{2}:\d{2}$/),
  workEndTime: z.string().regex(/^\d{2}:\d{2}$/),
  standardWorkHours: z.coerce.number().min(1).max(24),
  halfDayThresholdHours: z.coerce.number().min(0).max(24),
  lateGraceMinutes: z.coerce.number().int().min(0).max(120),
  weeklyOffDays: z.array(z.coerce.number().int().min(0).max(6)).max(7),
});
export type AttendanceConfigInput = z.infer<typeof attendanceConfigSchema>;

export const leavePolicyStepSchema = z.object({
  casualLeaveDays: z.coerce.number().min(0).max(60),
  sickLeaveDays: z.coerce.number().min(0).max(60),
  earnedLeaveDays: z.coerce.number().min(0).max(60),
});
export type LeavePolicyStepInput = z.infer<typeof leavePolicyStepSchema>;

export const payrollConfigSchema = z.object({
  payDay: z.coerce.number().int().min(1).max(28),
  financialYearStartMonth: z.coerce.number().int().min(1).max(12),
});
export type PayrollConfigInput = z.infer<typeof payrollConfigSchema>;
