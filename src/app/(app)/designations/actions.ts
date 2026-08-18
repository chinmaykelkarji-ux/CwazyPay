"use server";

import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/server/authorization/context";
import * as orgService from "@/server/services/org.service";
import { designationSchema } from "@/lib/validation/org";
import { toSafeError } from "@/lib/errors";
import type { ActionState } from "@/types/action-state";

export async function createDesignationAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = designationSchema.safeParse({
    title: formData.get("title"),
    level: formData.get("level") || undefined,
  });
  if (!parsed.success) return { error: "Please fix the errors below.", fieldErrors: parsed.error.flatten().fieldErrors as Record<string, string[]> };

  try {
    const ctx = await requireCompanyContext();
    await orgService.createDesignation(ctx, ctx.companyId, parsed.data);
  } catch (err) {
    return { error: toSafeError(err).message };
  }
  revalidatePath("/designations");
  return { success: "created" };
}

export async function deleteDesignationAction(id: string) {
  const ctx = await requireCompanyContext();
  await orgService.deleteDesignation(ctx, ctx.companyId, id);
  revalidatePath("/designations");
}
