"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/server/authorization/context";
import * as employeeService from "@/server/services/employee.service";
import * as documentService from "@/server/services/document.service";
import { employeeSchema } from "@/lib/validation/employee";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";
import type { DocumentType } from "@prisma/client";

function parseEmployeeForm(formData: FormData) {
  return employeeSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    personalEmail: formData.get("personalEmail"),
    workEmail: formData.get("workEmail"),
    phone: formData.get("phone"),
    dateOfBirth: formData.get("dateOfBirth"),
    gender: formData.get("gender") || undefined,
    joiningDate: formData.get("joiningDate"),
    employmentStatus: formData.get("employmentStatus"),
    employmentType: formData.get("employmentType"),
    departmentId: formData.get("departmentId"),
    designationId: formData.get("designationId"),
    workLocationId: formData.get("workLocationId"),
    managerId: formData.get("managerId"),
    bankAccountName: formData.get("bankAccountName"),
    bankAccountNumber: formData.get("bankAccountNumber"),
    bankIfsc: formData.get("bankIfsc"),
    bankName: formData.get("bankName"),
    panNumber: formData.get("panNumber"),
    emergencyContactName: formData.get("emergencyContactName"),
    emergencyContactPhone: formData.get("emergencyContactPhone"),
    emergencyContactRelation: formData.get("emergencyContactRelation"),
    addressLine1: formData.get("addressLine1"),
    addressLine2: formData.get("addressLine2"),
    city: formData.get("city"),
    state: formData.get("state"),
    postalCode: formData.get("postalCode"),
    country: formData.get("country"),
    createLogin: formData.get("createLogin") === "on",
  });
}

export async function createEmployeeAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseEmployeeForm(formData);
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  let employeeId: string;
  try {
    const ctx = await requireCompanyContext();
    const employee = await employeeService.createEmployee(ctx, ctx.companyId, parsed.data);
    employeeId = employee.id;
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/employees");
  redirect(`/employees/${employeeId}`);
}

export async function updateEmployeeAction(id: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = parseEmployeeForm(formData);
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  try {
    const ctx = await requireCompanyContext();
    await employeeService.updateEmployee(ctx, ctx.companyId, id, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/employees");
  revalidatePath(`/employees/${id}`);
  return { success: "saved" };
}

export async function deleteEmployeeAction(id: string) {
  const ctx = await requireCompanyContext();
  await employeeService.deleteEmployee(ctx, ctx.companyId, id);
  revalidatePath("/employees");
  redirect("/employees");
}

export async function uploadDocumentAction(employeeId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const file = formData.get("file");
  const title = String(formData.get("title") || "");
  const type = String(formData.get("type") || "OTHER") as DocumentType;

  if (!(file instanceof File) || !title) {
    return { error: "Please choose a file and provide a title." };
  }

  try {
    const ctx = await requireCompanyContext();
    await documentService.uploadEmployeeDocument(ctx, ctx.companyId, employeeId, { type, title, file });
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath(`/employees/${employeeId}`);
  return { success: "uploaded" };
}

export async function deleteDocumentAction(employeeId: string, documentId: string) {
  const ctx = await requireCompanyContext();
  await documentService.deleteEmployeeDocument(ctx, ctx.companyId, documentId);
  revalidatePath(`/employees/${employeeId}`);
}
