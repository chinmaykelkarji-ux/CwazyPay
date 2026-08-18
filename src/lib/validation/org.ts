import { z } from "zod";

export const departmentSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  code: z.string().trim().max(20).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});
export type DepartmentInput = z.infer<typeof departmentSchema>;

export const designationSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  level: z.coerce.number().int().min(0).max(50).optional(),
});
export type DesignationInput = z.infer<typeof designationSchema>;

export const workLocationSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  address: z.string().trim().max(300).optional().or(z.literal("")),
});
export type WorkLocationInput = z.infer<typeof workLocationSchema>;
