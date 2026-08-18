import "server-only";

import { db } from "@/lib/db";
import type { NotificationType } from "@prisma/client";

type CreateNotificationInput = {
  companyId: string;
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
};

/**
 * Central notification fan-out point. In-app notifications are written to
 * the database immediately (read by the notification bell). Email delivery
 * is a no-op in this build (no SMTP provider configured) but is wired
 * through a single function so a real email provider can be dropped in here
 * without touching call sites in leave/attendance/payroll services.
 */
export async function notify(input: CreateNotificationInput) {
  const notification = await db.notification.create({
    data: {
      companyId: input.companyId,
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body,
      link: input.link,
    },
  });

  await sendEmailNotification(input);

  return notification;
}

async function sendEmailNotification(input: CreateNotificationInput) {
  if (!process.env.SMTP_HOST) {
    // Email-ready architecture: without SMTP configured we log instead of
    // silently dropping the notification, so the "email would have been
    // sent" path is still observable in development.
    console.info(`[email:not-configured] would send "${input.title}" to user ${input.userId}`);
    return;
  }
  // A real SMTP/provider integration would be implemented here, reusing the
  // same CreateNotificationInput shape.
}

export async function listNotifications(companyId: string, userId: string, opts: { take?: number; unreadOnly?: boolean } = {}) {
  return db.notification.findMany({
    where: { companyId, userId, readAt: opts.unreadOnly ? null : undefined },
    orderBy: { createdAt: "desc" },
    take: opts.take ?? 20,
  });
}

export async function unreadNotificationCount(companyId: string, userId: string) {
  return db.notification.count({ where: { companyId, userId, readAt: null } });
}

export async function markNotificationRead(companyId: string, userId: string, notificationId: string) {
  await db.notification.updateMany({
    where: { id: notificationId, companyId, userId },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(companyId: string, userId: string) {
  await db.notification.updateMany({
    where: { companyId, userId, readAt: null },
    data: { readAt: new Date() },
  });
}
