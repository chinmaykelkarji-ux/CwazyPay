import type { Metadata } from "next";
import { Building2, Clock, CalendarCheck, Wallet, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS, ROLE_LABELS } from "@/server/authorization/permissions";
import { getCompany } from "@/server/services/company.service";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CompanyRoleCode } from "@prisma/client";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.COMPANY_MANAGE);

  const [company, roleAssignments] = await Promise.all([
    getCompany(ctx.companyId),
    db.userRole.findMany({
      where: { companyId: ctx.companyId },
      include: { user: { select: { email: true } }, role: { select: { code: true } } },
    }),
  ]);

  const summary = [
    {
      icon: Building2,
      title: "Company",
      items: [
        ["Name", company.name],
        ["Legal name", company.legalName ?? "—"],
        ["Country / state", `${company.country}${company.state ? ` · ${company.state}` : ""}`],
        ["Currency", company.currency],
        ["Timezone", company.timezone],
      ] as const,
    },
    {
      icon: Clock,
      title: "Attendance",
      items: [
        ["Work hours", `${company.attendanceConfig?.workStartTime ?? "—"} – ${company.attendanceConfig?.workEndTime ?? "—"}`],
        ["Standard day", `${Number(company.attendanceConfig?.standardWorkHours ?? 0)} hours`],
        ["Half-day threshold", `${Number(company.attendanceConfig?.halfDayThresholdHours ?? 0)} hours`],
        ["Late grace", `${company.attendanceConfig?.lateGraceMinutes ?? 0} minutes`],
        [
          "Weekly offs",
          (company.attendanceConfig?.weeklyOffDays ?? [])
            .map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d])
            .join(", ") || "None",
        ],
      ] as const,
    },
    {
      icon: Wallet,
      title: "Payroll",
      items: [
        ["Pay day", `Day ${company.payrollConfig?.payDay ?? 1} of each month`],
        [
          "Financial year starts",
          ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][
            (company.payrollConfig?.financialYearStartMonth ?? 4) - 1
          ],
        ],
        ["Rounding", company.payrollConfig?.roundingMode === "NEAREST_RUPEE" ? "Nearest rupee" : "Two decimals"],
      ] as const,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description="Company configuration, roles and the audit trail." />

      <div className="grid gap-4 lg:grid-cols-3">
        {summary.map((section) => {
          const Icon = section.icon;
          return (
            <Card key={section.title}>
              <CardHeader className="flex-row items-center gap-2 space-y-0">
                <Icon className="size-4 text-muted-foreground" />
                <CardTitle className="text-base">{section.title}</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2 text-sm">
                  {section.items.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-3 border-b pb-2 last:border-0 last:pb-0">
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="text-right font-medium">{value}</dd>
                    </div>
                  ))}
                </dl>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0">
            <Users className="size-4 text-muted-foreground" />
            <CardTitle className="text-base">Roles &amp; access</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roleAssignments.map((ur) => (
                  <TableRow key={ur.id}>
                    <TableCell>{ur.user.email}</TableCell>
                    <TableCell>{ROLE_LABELS[ur.role.code as CompanyRoleCode]}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center gap-2 space-y-0">
            <ShieldCheck className="size-4 text-muted-foreground" />
            <CardTitle className="text-base">Security &amp; compliance</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="text-muted-foreground">
              Sensitive operations — salary changes, payroll approval and locking, leave decisions, attendance corrections
              and permission changes — are written to an append-only audit log.
            </p>
            <Link href="/settings/audit" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
              <ShieldCheck className="size-4" /> View audit log
            </Link>
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-800 dark:text-amber-300">
              <p className="font-medium">Statutory configuration</p>
              <p className="mt-1">
                Payroll statutory rules (PF, ESI, professional tax) are versioned configuration, not verified legal advice.
                Have a qualified payroll professional review them before running real payroll.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
