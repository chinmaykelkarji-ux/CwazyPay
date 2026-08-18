"use server";

import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/server/authorization/context";
import * as orgService from "@/server/services/org.service";
import { departmentSchema } from "@/lib/validation/org";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

export async function createDepartmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = departmentSchema.safeParse({
    name: formData.get("name"),
    code: formData.get("code"),
    description: formData.get("description"),
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  try {
    const ctx = await requireCompanyContext();
    await orgService.createDepartment(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/departments");
  return { success: "created" };
}

export async function deleteDepartmentAction(id: string) {
  const ctx = await requireCompanyContext();
  await orgService.deleteDepartment(ctx, ctx.companyId, id);
  revalidatePath("/departments");
}
