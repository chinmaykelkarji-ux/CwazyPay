import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listAttendance } from "@/server/services/attendance.service";
import { listDepartments } from "@/server/services/org.service";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatClockTime, formatDisplayDate, minutesToHoursLabel, parseDateInput, formatDateInput } from "@/lib/time";
import type { AttendanceStatus } from "@prisma/client";

export const metadata: Metadata = { title: "Team attendance" };

const STATUSES: AttendanceStatus[] = ["PRESENT", "ABSENT", "HALF_DAY", "LATE", "ON_LEAVE", "HOLIDAY", "WEEKLY_OFF"];

export default async function TeamAttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.ATTENDANCE_READ_ALL);

  const page = Number(params.page) || 1;
  const dateParam = params.date || formatDateInput(new Date());

  const [{ records, total, pageCount }, departments] = await Promise.all([
    listAttendance(ctx, ctx.companyId, {
      page,
      date: dateParam ? parseDateInput(dateParam) : undefined,
      departmentId: params.departmentId || undefined,
      status: (params.status as AttendanceStatus) || undefined,
    }),
    listDepartments(ctx.companyId),
  ]);

  function pageHref(p: number) {
    const sp = new URLSearchParams(params as Record<string, string>);
    sp.set("page", String(p));
    return `/attendance/team?${sp.toString()}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Team attendance" description={`${total} record${total === 1 ? "" : "s"} for the selected filters.`} />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor="date" className="text-xs font-medium text-muted-foreground">Date</label>
          <Input id="date" name="date" type="date" defaultValue={dateParam} className="w-44" />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="departmentId" className="text-xs font-medium text-muted-foreground">Department</label>
          <select
            id="departmentId"
            name="departmentId"
            defaultValue={params.departmentId ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
          >
            <option value="">All departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="status" className="text-xs font-medium text-muted-foreground">Status</label>
          <select
            id="status"
            name="status"
            defaultValue={params.status ?? ""}
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
          >
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
            ))}
          </select>
        </div>
        <Button type="submit" variant="secondary">Apply filters</Button>
      </form>

      <Card>
        <CardContent className="p-0">
          {records.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No attendance records"
              description="Nothing matches these filters. Try a different date or clear the filters."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Check in</TableHead>
                  <TableHead>Check out</TableHead>
                  <TableHead>Hours</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Link href={`/employees/${r.employee.id}`} className="font-medium hover:underline">
                        {r.employee.firstName} {r.employee.lastName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {r.employee.employeeCode}
                        {r.employee.department ? ` · ${r.employee.department.name}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="tabular-nums">{formatDisplayDate(r.date)}</TableCell>
                    <TableCell className="tabular-nums">{formatClockTime(r.checkInAt)}</TableCell>
                    <TableCell className="tabular-nums">{formatClockTime(r.checkOutAt)}</TableCell>
                    <TableCell className="tabular-nums">{r.workedMinutes ? minutesToHoursLabel(r.workedMinutes) : "—"}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <StatusBadge status={r.status} />
                        {r.isLate && <StatusBadge status="LATE" />}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {pageCount > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
            <ButtonLink key={p} href={pageHref(p)} size="sm" variant={p === page ? "default" : "outline"}>
              {p}
            </ButtonLink>
          ))}
        </div>
      )}
    </div>
  );
}
