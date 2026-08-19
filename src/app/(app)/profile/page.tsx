import type { Metadata } from "next";
import { requireCompanyContext } from "@/server/authorization/context";
import { db } from "@/lib/db";
import { ROLE_LABELS } from "@/server/authorization/permissions";
import { formatDisplayDate } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { UserRound } from "lucide-react";
import type { CompanyRoleCode } from "@prisma/client";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const ctx = await requireCompanyContext();

  const employee = ctx.employeeId
    ? await db.employee.findUnique({
        where: { id: ctx.employeeId },
        include: {
          department: { select: { name: true } },
          designation: { select: { title: true } },
          workLocation: { select: { name: true } },
          manager: { select: { firstName: true, lastName: true } },
        },
      })
    : null;

  if (!employee) {
    return (
      <div className="space-y-6">
        <PageHeader title="Profile" />
        <Card>
          <EmptyState
            icon={UserRound}
            title="No employee record linked"
            description="Your login isn't linked to an employee profile yet. Ask your HR team to link it."
          />
        </Card>
      </div>
    );
  }

  const fields: [string, string][] = [
    ["Employee ID", employee.employeeCode],
    ["Work email", employee.workEmail ?? "—"],
    ["Personal email", employee.personalEmail ?? "—"],
    ["Phone", employee.phone ?? "—"],
    ["Date of birth", employee.dateOfBirth ? formatDisplayDate(employee.dateOfBirth) : "—"],
    ["Joining date", formatDisplayDate(employee.joiningDate)],
    ["Department", employee.department?.name ?? "—"],
    ["Designation", employee.designation?.title ?? "—"],
    ["Work location", employee.workLocation?.name ?? "—"],
    ["Manager", employee.manager ? `${employee.manager.firstName} ${employee.manager.lastName}` : "—"],
    ["Employment type", employee.employmentType.replaceAll("_", " ").toLowerCase()],
  ];

  const address = [employee.addressLine1, employee.addressLine2, employee.city, employee.state, employee.postalCode]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Profile" description="Your personal and employment details." />

      <Card>
        <CardContent className="flex flex-wrap items-center gap-4 pt-6">
          <Avatar className="size-16">
            <AvatarFallback className="text-lg">
              {employee.firstName[0]}
              {employee.lastName[0]}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">
              {employee.firstName} {employee.lastName}
            </h2>
            <p className="text-sm text-muted-foreground">
              {employee.designation?.title ?? "No designation"} · {employee.department?.name ?? "No department"}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{ctx.roles.map((r) => ROLE_LABELS[r as CompanyRoleCode]).join(", ")}</p>
          </div>
          <StatusBadge status={employee.employmentStatus} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Details</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            {fields.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 border-b pb-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium capitalize">{value}</dd>
              </div>
            ))}
          </dl>
          {address && (
            <div className="mt-4 border-t pt-4">
              <p className="text-xs text-muted-foreground">Address</p>
              <p className="mt-1 text-sm font-medium">{address}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        To correct any of these details, contact your HR team — employee records are managed centrally.
      </p>
    </div>
  );
}
