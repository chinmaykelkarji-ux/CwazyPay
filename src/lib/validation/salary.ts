import { z } from "zod";

export const salaryComponentSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(80),
  code: z.string().trim().min(1, "Code is required").max(20).toUpperCase(),
  type: z.enum(["EARNING", "DEDUCTION"]),
  calcType: z.enum(["FIXED", "PERCENTAGE"]),
  percentageOf: z.string().trim().max(20).optional().or(z.literal("")),
  isTaxable: z.coerce.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).optional(),
});
export type SalaryComponentInput = z.infer<typeof salaryComponentSchema>;

export const salaryStructureSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  lines: z
    .array(
      z.object({
        salaryComponentId: z.string().min(1),
        amount: z.coerce.number().min(0).optional(),
        percentage: z.coerce.number().min(0).max(100).optional(),
      }),
    )
    .min(1, "Add at least one component"),
});
export type SalaryStructureInput = z.infer<typeof salaryStructureSchema>;

export const salaryAssignmentSchema = z.object({
  employeeId: z.string().min(1, "Choose an employee"),
  salaryStructureId: z.string().min(1, "Choose a salary structure"),
  annualCtc: z.coerce.number().min(0, "CTC must be positive"),
  effectiveFrom: z.string().min(1, "Choose an effective date"),
});
export type SalaryAssignmentInput = z.infer<typeof salaryAssignmentSchema>;
