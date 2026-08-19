import type { Metadata } from "next";
import Link from "next/link";
import {
  Users, UserCheck, UserX, CalendarCheck, Clock, ClipboardList,
  Wallet, Receipt, Gift, ArrowRight, ClipboardPen,
} from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getAdminDashboard, getEmployeeDashboard } from "@/server/services/dashboard.service";
import { getLeaveBalances } from "@/server/services/leave.service";
import { getTodayAttendance } from "@/server/services/attendance.service";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/money";
import { formatDisplayDate, monthLabel, minutesToHoursLabel } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ButtonLink } from "@/components/ui/button-link";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckInCard } from "@/components/attendance/check-in-card";
import {
  AttendanceTrendChart,
  DepartmentDistributionChart,
  LeaveDistributionChart,
  ChartLegend,
  CATEGORICAL_COLORS,
} from "@/components/dashboard/dashboard-charts";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await requireCompanyContext();
  const company = await db.company.findUnique({
    where: { id: ctx.companyId },
    select: { name: true, currency: true },
  });
  const currency = company?.currency ?? "INR";
  const isAdminView = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.ATTENDANCE_READ_ALL);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome to ${company?.name ?? "CwazyPay"}`}
        description={isAdminView ? "Today's activity across your organization." : "Your workday at a glance."}
      />

      {ctx.employeeId && <EmployeeSection companyId={ctx.companyId} employeeId={ctx.employeeId} currency={currency} />}
      {isAdminView && <AdminSection companyId={ctx.companyId} currency={currency} />}
    </div>
  );
}

async function EmployeeSection({ companyId, employeeId, currency }: { companyId: string; employeeId: string; currency: string }) {
  const [today, dashboard, balances] = await Promise.all([
    getTodayAttendance(companyId, employeeId),
    getEmployeeDashboard(companyId, employeeId),
    getLeaveBalances(companyId, employeeId),
  ]);

  const totalLeaveAvailable = balances.filter((b) => b.isPaid).reduce((sum, b) => sum + b.available, 0);

  return (
    <div className="space-y-6">
      <CheckInCard
        checkInAt={today?.checkInAt?.toISOString() ?? null}
        checkOutAt={today?.checkOutAt?.toISOString() ?? null}
        workedMinutes={today?.workedMinutes ?? null}
        status={today?.status ?? null}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Hours today"
          value={today?.workedMinutes ? minutesToHoursLabel(today.workedMinutes) : "—"}
          icon={Clock}
          tone="info"
        />
        <StatCard label="Paid leave available" value={`${totalLeaveAvailable} days`} icon={CalendarCheck} tone="positive" />
        <StatCard
          label="Latest payslip"
          value={dashboard.latestPayslip ? formatCurrency(dashboard.latestPayslip.netSalary, currency) : "—"}
          hint={dashboard.latestPayslip ? monthLabel(dashboard.latestPayslip.periodMonth, dashboard.latestPayslip.periodYear) : "No payslips yet"}
          icon={Receipt}
        />
        <StatCard
          label="Next holiday"
          value={dashboard.upcomingHolidays[0]?.name ?? "—"}
          hint={dashboard.upcomingHolidays[0] ? formatDisplayDate(dashboard.upcomingHolidays[0].date) : "None scheduled"}
          icon={Gift}
          tone="warning"
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Your recent leave</CardTitle>
            <ButtonLink href="/leave" variant="ghost" size="sm">
              View all <ArrowRight className="size-3.5" />
            </ButtonLink>
          </CardHeader>
          <CardContent className={dashboard.recentLeave.length === 0 ? "p-0" : undefined}>
            {dashboard.recentLeave.length === 0 ? (
              <EmptyState icon={CalendarCheck} title="No leave requests" description="Your leave history will appear here." />
            ) : (
              <ul className="divide-y">
                {dashboard.recentLeave.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <p className="font-medium">{l.leaveTypeName}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDisplayDate(l.startDate)}
                        {l.startDate.getTime() !== l.endDate.getTime() && ` – ${formatDisplayDate(l.endDate)}`} · {l.totalDays} day(s)
                      </p>
                    </div>
                    <StatusBadge status={l.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quick actions</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <ButtonLink href="/leave" variant="outline" className="justify-start">
              <CalendarCheck className="size-4" /> Apply for leave
            </ButtonLink>
            <ButtonLink href="/attendance" variant="outline" className="justify-start">
              <Clock className="size-4" /> View attendance
            </ButtonLink>
            <ButtonLink href="/payslips" variant="outline" className="justify-start">
              <Receipt className="size-4" /> Download payslip
            </ButtonLink>
            <ButtonLink href="/attendance/corrections" variant="outline" className="justify-start">
              <ClipboardPen className="size-4" /> Request correction
            </ButtonLink>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function AdminSection({ companyId, currency }: { companyId: string; currency: string }) {
  const data = await getAdminDashboard(companyId);

  return (
    <div className="space-y-6">
      <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Organization</h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Employees" value={data.totalEmployees} icon={Users} />
        <StatCard label="Present today" value={data.present} icon={UserCheck} tone="positive" />
        <StatCard label="Absent today" value={data.absent} icon={UserX} tone="critical" />
        <StatCard label="On leave" value={data.onLeave} icon={CalendarCheck} tone="info" />
        <StatCard label="Late today" value={data.late} icon={Clock} tone="warning" />
        <StatCard
          label="Pending requests"
          value={data.pendingLeave + data.pendingCorrections}
          hint={`${data.pendingLeave} leave · ${data.pendingCorrections} corrections`}
          icon={ClipboardList}
          tone={data.pendingLeave + data.pendingCorrections > 0 ? "warning" : "default"}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Attendance — last 14 days</CardTitle>
          </CardHeader>
          <CardContent>
            <AttendanceTrendChart data={data.attendanceTrend} />
            <ChartLegend
              items={[
                { label: "Present", color: "var(--chart-present)" },
                { label: "Absent", color: "var(--chart-absent)" },
              ]}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Current payroll</CardTitle>
          </CardHeader>
          <CardContent>
            {data.latestRun ? (
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-muted-foreground">{monthLabel(data.latestRun.periodMonth, data.latestRun.periodYear)}</p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums">{formatCurrency(data.latestRun.netPayroll, currency)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{data.latestRun.totalEmployees} employee(s)</p>
                </div>
                <StatusBadge status={data.latestRun.status} />
                <ButtonLink href={`/payroll/runs/${data.latestRun.id}`} variant="outline" size="sm" className="w-full">
                  Open payroll run
                </ButtonLink>
              </div>
            ) : (
              <EmptyState
                icon={Wallet}
                title="No payroll yet"
                description="Create your first monthly run."
                action={<ButtonLink href="/payroll/runs" size="sm">Go to payroll</ButtonLink>}
              />
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Headcount by department</CardTitle>
          </CardHeader>
          <CardContent>
            <DepartmentDistributionChart data={data.departmentDistribution} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Leave taken this month</CardTitle>
          </CardHeader>
          <CardContent>
            <LeaveDistributionChart data={data.leaveDistribution} />
            {data.leaveDistribution.length > 0 && (
              <ChartLegend
                items={data.leaveDistribution.map((d, i) => ({
                  label: `${d.name} (${d.days}d)`,
                  color: CATEGORICAL_COLORS[i % CATEGORICAL_COLORS.length],
                }))}
              />
            )}
          </CardContent>
        </Card>
      </div>

      {(data.pendingLeave > 0 || data.pendingCorrections > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Needs your attention</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            {data.pendingLeave > 0 && (
              <Link
                href="/leave/requests"
                className="flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors hover:bg-muted"
              >
                <CalendarCheck className="size-4 text-amber-600" />
                <span className="text-sm font-medium">{data.pendingLeave} leave request(s) awaiting approval</span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </Link>
            )}
            {data.pendingCorrections > 0 && (
              <Link
                href="/attendance/corrections"
                className="flex items-center gap-3 rounded-lg border px-4 py-3 transition-colors hover:bg-muted"
              >
                <ClipboardPen className="size-4 text-amber-600" />
                <span className="text-sm font-medium">{data.pendingCorrections} attendance correction(s) pending</span>
                <ArrowRight className="size-3.5 text-muted-foreground" />
              </Link>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
