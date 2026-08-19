"use server";

import { revalidatePath } from "next/cache";
import { requireCompanyContext } from "@/server/authorization/context";
import { markNotificationRead, markAllNotificationsRead } from "@/server/services/notification.service";

export async function markNotificationReadAction(notificationId: string) {
  const ctx = await requireCompanyContext();
  await markNotificationRead(ctx.companyId, ctx.userId, notificationId);
  revalidatePath("/notifications");
}

export async function markAllReadAction() {
  const ctx = await requireCompanyContext();
  await markAllNotificationsRead(ctx.companyId, ctx.userId);
  revalidatePath("/notifications");
}
