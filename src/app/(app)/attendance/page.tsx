import type { Metadata } from "next";
import { CalendarDays, ClipboardPen, Users, UserCheck, UserX, Clock } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getTodayAttendance, getMonthlyAttendance, getTodaySummary } from "@/server/services/attendance.service";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckInCard } from "@/components/attendance/check-in-card";
import { AttendanceCalendar } from "@/components/attendance/attendance-calendar";
import { minutesToHoursLabel, monthLabel } from "@/lib/time";

export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  const canSeeAll = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.ATTENDANCE_READ_ALL);

  const now = new Date();
  const year = Number(params.year) || now.getUTCFullYear();
  const month = Number(params.month) || now.getUTCMonth() + 1;

  const [today, myMonth] = await Promise.all([
    ctx.employeeId ? getTodayAttendance(ctx.companyId, ctx.employeeId) : Promise.resolve(null),
    ctx.employeeId ? getMonthlyAttendance(ctx.companyId, ctx.employeeId, year, month) : Promise.resolve([]),
  ]);

  const monthPresent = myMonth.filter((d) => d.status === "PRESENT").length;
  const monthAbsent = myMonth.filter((d) => d.status === "ABSENT").length;
  const monthLate = myMonth.filter((d) => d.isLate).length;
  const monthMinutes = myMonth.reduce((sum, d) => sum + (d.workedMinutes ?? 0), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance"
        description="Your daily attendance, hours and monthly history."
        actions={
          <>
            <ButtonLink href="/attendance/corrections" variant="outline" size="sm">
              <ClipboardPen className="size-4" /> Corrections
            </ButtonLink>
            {canSeeAll && (
              <ButtonLink href="/attendance/team" variant="outline" size="sm">
                <Users className="size-4" /> Team attendance
              </ButtonLink>
            )}
          </>
        }
      />

      {ctx.employeeId ? (
        <>
          <CheckInCard
            checkInAt={today?.checkInAt?.toISOString() ?? null}
            checkOutAt={today?.checkOutAt?.toISOString() ?? null}
            workedMinutes={today?.workedMinutes ?? null}
            status={today?.status ?? null}
          />

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Present this month" value={monthPresent} icon={UserCheck} tone="positive" />
            <StatCard label="Absent this month" value={monthAbsent} icon={UserX} tone="critical" />
            <StatCard label="Late arrivals" value={monthLate} icon={Clock} tone="warning" />
            <StatCard label="Hours logged" value={minutesToHoursLabel(monthMinutes)} icon={CalendarDays} tone="info" />
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between space-y-0">
              <CardTitle className="text-base">{monthLabel(month, year)}</CardTitle>
              <div className="flex gap-2">
                <ButtonLink
                  href={`/attendance?year=${month === 1 ? year - 1 : year}&month=${month === 1 ? 12 : month - 1}`}
                  variant="outline"
                  size="sm"
                >
                  Previous
                </ButtonLink>
                <ButtonLink
                  href={`/attendance?year=${month === 12 ? year + 1 : year}&month=${month === 12 ? 1 : month + 1}`}
                  variant="outline"
                  size="sm"
                >
                  Next
                </ButtonLink>
              </div>
            </CardHeader>
            <CardContent>
              <AttendanceCalendar days={myMonth} />
            </CardContent>
          </Card>
        </>
      ) : (
        <Card>
          <EmptyState
            icon={Users}
            title="No employee record linked"
            description="Your login isn't linked to an employee profile yet, so personal attendance isn't available."
          />
        </Card>
      )}

      {canSeeAll && <TodayCompanySnapshot companyId={ctx.companyId} />}
    </div>
  );
}

async function TodayCompanySnapshot({ companyId }: { companyId: string }) {
  const summary = await getTodaySummary(companyId);

  return (
    <div className="space-y-4">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Company today</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total employees" value={summary.totalEmployees} icon={Users} />
        <StatCard label="Present" value={summary.present} icon={UserCheck} tone="positive" />
        <StatCard label="On leave" value={summary.onLeave} icon={CalendarDays} tone="info" />
        <StatCard label="Absent" value={summary.absent} icon={UserX} tone="critical" />
      </div>
    </div>
  );
}
