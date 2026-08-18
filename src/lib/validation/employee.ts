import { z } from "zod";

const optionalString = (max: number) => z.string().trim().max(max).optional().or(z.literal(""));

export const employeeSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  personalEmail: z.string().trim().email().optional().or(z.literal("")),
  workEmail: z.string().trim().email().optional().or(z.literal("")),
  phone: optionalString(30),
  dateOfBirth: optionalString(10),
  gender: z.enum(["MALE", "FEMALE", "OTHER", "UNDISCLOSED"]).optional(),
  joiningDate: z.string().min(1, "Joining date is required"),
  employmentStatus: z.enum(["ACTIVE", "ON_LEAVE", "NOTICE_PERIOD", "INACTIVE", "TERMINATED"]),
  employmentType: z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"]),
  departmentId: optionalString(40),
  designationId: optionalString(40),
  workLocationId: optionalString(40),
  managerId: optionalString(40),

  bankAccountName: optionalString(120),
  bankAccountNumber: optionalString(40),
  bankIfsc: optionalString(20),
  bankName: optionalString(120),
  panNumber: optionalString(20),

  emergencyContactName: optionalString(120),
  emergencyContactPhone: optionalString(30),
  emergencyContactRelation: optionalString(60),

  addressLine1: optionalString(200),
  addressLine2: optionalString(200),
  city: optionalString(80),
  state: optionalString(80),
  postalCode: optionalString(20),
  country: optionalString(2),

  createLogin: z.coerce.boolean().optional(),
});
export type EmployeeInput = z.infer<typeof employeeSchema>;

export const employeeFilterSchema = z.object({
  search: z.string().trim().max(120).optional(),
  departmentId: z.string().optional(),
  designationId: z.string().optional(),
  workLocationId: z.string().optional(),
  employmentType: z.string().optional(),
  employmentStatus: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
});
export type EmployeeFilterInput = z.infer<typeof employeeFilterSchema>;
