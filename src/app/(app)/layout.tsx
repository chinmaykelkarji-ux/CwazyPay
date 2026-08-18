import { redirect } from "next/navigation";
import { getAuthContext } from "@/server/authorization/context";
import { db } from "@/lib/db";
import { AppShell } from "@/components/layout/app-shell";
import { ROLE_LABELS } from "@/server/authorization/permissions";
import { unreadNotificationCount } from "@/server/services/notification.service";
import type { CompanyRoleCode } from "@prisma/client";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await getAuthContext();
  if (!ctx) redirect("/login");
  if (!ctx.companyId) redirect("/login");

  const company = await db.company.findUnique({ where: { id: ctx.companyId }, select: { name: true, onboardingDone: true } });
  if (!company) redirect("/login");
  if (!company.onboardingDone) redirect("/onboarding");

  const employee = ctx.employeeId
    ? await db.employee.findUnique({ where: { id: ctx.employeeId }, select: { firstName: true, lastName: true } })
    : null;

  const unreadCount = await unreadNotificationCount(ctx.companyId, ctx.userId);

  return (
    <AppShell
      permissions={Array.from(ctx.permissions)}
      isSuperAdmin={ctx.isSuperAdmin}
      unreadCount={unreadCount}
      user={{
        name: employee ? `${employee.firstName} ${employee.lastName}` : ctx.email,
        email: ctx.email,
        companyName: company.name,
        roleLabels: ctx.roles.map((r) => ROLE_LABELS[r as CompanyRoleCode]),
      }}
    >
      {children}
    </AppShell>
  );
}
