import { z } from "zod";

export const leaveTypeSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  code: z.string().trim().min(1, "Code is required").max(10).toUpperCase(),
  annualAllocationDays: z.coerce.number().min(0).max(365),
  carryForwardEnabled: z.coerce.boolean().optional(),
  maxCarryForwardDays: z.coerce.number().min(0).max(365).optional(),
  isPaid: z.coerce.boolean().optional(),
  allowHalfDay: z.coerce.boolean().optional(),
  requiresHrApproval: z.coerce.boolean().optional(),
});
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

export const leaveRequestSchema = z
  .object({
    leaveTypeId: z.string().min(1, "Choose a leave type"),
    startDate: z.string().min(1, "Choose a start date"),
    endDate: z.string().min(1, "Choose an end date"),
    unit: z.enum(["FULL_DAY", "HALF_DAY_FIRST", "HALF_DAY_SECOND"]),
    reason: z.string().trim().min(5, "Give a short reason (at least 5 characters)").max(500),
  })
  .refine((data) => new Date(data.endDate) >= new Date(data.startDate), {
    message: "End date cannot be before the start date",
    path: ["endDate"],
  })
  .refine((data) => data.unit === "FULL_DAY" || data.startDate === data.endDate, {
    message: "A half day must start and end on the same date",
    path: ["unit"],
  });
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;

export const holidaySchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  date: z.string().min(1, "Choose a date"),
  type: z.enum(["COMPANY", "OPTIONAL", "REGIONAL"]),
  description: z.string().trim().max(300).optional().or(z.literal("")),
});
export type HolidayInput = z.infer<typeof holidaySchema>;
