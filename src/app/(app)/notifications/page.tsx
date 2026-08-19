import type { Metadata } from "next";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { listNotifications } from "@/server/services/notification.service";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { markAllReadAction } from "./actions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Notifications" };

const RELATIVE = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

function relativeTime(date: Date): string {
  const diffMs = date.getTime() - Date.now();
  const diffMin = Math.round(diffMs / 60000);
  if (Math.abs(diffMin) < 60) return RELATIVE.format(diffMin, "minute");
  const diffHr = Math.round(diffMin / 60);
  if (Math.abs(diffHr) < 24) return RELATIVE.format(diffHr, "hour");
  return RELATIVE.format(Math.round(diffHr / 24), "day");
}

export default async function NotificationsPage() {
  const ctx = await requireCompanyContext();
  const notifications = await listNotifications(ctx.companyId, ctx.userId, { take: 50 });
  const unread = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={unread > 0 ? `${unread} unread` : "You're all caught up."}
        actions={
          unread > 0 ? (
            <form action={markAllReadAction}>
              <Button type="submit" variant="outline" size="sm">
                <CheckCheck className="size-4" /> Mark all as read
              </Button>
            </form>
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-0">
          {notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="No notifications"
              description="Leave decisions, attendance corrections and payslips will show up here."
            />
          ) : (
            <ul className="divide-y">
              {notifications.map((n) => {
                const content = (
                  <div className={cn("flex gap-3 px-4 py-3.5 transition-colors", !n.readAt && "bg-primary/5")}>
                    <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.readAt ? "bg-transparent" : "bg-primary")} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm", !n.readAt && "font-medium")}>{n.title}</p>
                      {n.body && <p className="mt-0.5 text-sm text-muted-foreground">{n.body}</p>}
                      <p className="mt-1 text-xs text-muted-foreground">{relativeTime(n.createdAt)}</p>
                    </div>
                  </div>
                );

                return (
                  <li key={n.id}>
                    {n.link ? (
                      <Link href={n.link} className="block hover:bg-muted/60">
                        {content}
                      </Link>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
