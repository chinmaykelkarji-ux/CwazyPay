import "server-only";

import { db } from "@/lib/db";
import { toDateOnly, startOfMonth, endOfMonth, addDays, eachDayOfInterval } from "@/lib/time";
import { toNumber } from "@/lib/money";
import { getTodaySummary } from "./attendance.service";

export async function getAdminDashboard(companyId: string) {
  const today = toDateOnly(new Date());
  const monthStart = startOfMonth(today.getUTCFullYear(), today.getUTCMonth() + 1);

  const [summary, pendingLeave, pendingCorrections, departments, latestRun, headcountByType] = await Promise.all([
    getTodaySummary(companyId),
    db.leaveRequest.count({ where: { companyId, status: { in: ["PENDING_MANAGER", "PENDING_HR"] } } }),
    db.attendanceCorrection.count({ where: { companyId, status: "PENDING" } }),
    db.department.findMany({
      where: { companyId, deletedAt: null },
      select: { name: true, _count: { select: { employees: true } } },
      orderBy: { name: "asc" },
    }),
    db.payrollRun.findFirst({ where: { companyId }, orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }] }),
    db.employee.groupBy({
      by: ["employmentType"],
      where: { companyId, deletedAt: null },
      _count: { _all: true },
    }),
  ]);

  // Attendance trend across the last 14 days.
  const trendStart = addDays(today, -13);
  const attendanceRows = await db.attendance.findMany({
    where: { companyId, date: { gte: trendStart, lte: today } },
    select: { date: true, status: true },
  });

  const byDay = new Map<number, { present: number; absent: number }>();
  for (const day of eachDayOfInterval(trendStart, today)) {
    byDay.set(day.getTime(), { present: 0, absent: 0 });
  }
  for (const row of attendanceRows) {
    const bucket = byDay.get(toDateOnly(row.date).getTime());
    if (!bucket) continue;
    if (row.status === "PRESENT" || row.status === "HALF_DAY") bucket.present += 1;
    else if (row.status === "ABSENT") bucket.absent += 1;
  }

  const attendanceTrend = Array.from(byDay.entries()).map(([time, counts]) => ({
    date: new Date(time).toISOString().slice(5, 10),
    present: counts.present,
    absent: counts.absent,
  }));

  // Leave taken this month, grouped by leave type.
  const leaveRows = await db.leaveRequest.findMany({
    where: { companyId, status: "APPROVED", startDate: { lte: endOfMonth(today.getUTCFullYear(), today.getUTCMonth() + 1) }, endDate: { gte: monthStart } },
    include: { leaveType: { select: { name: true } } },
  });
  const leaveByType = new Map<string, number>();
  for (const row of leaveRows) {
    leaveByType.set(row.leaveType.name, (leaveByType.get(row.leaveType.name) ?? 0) + toNumber(row.totalDays));
  }

  return {
    ...summary,
    pendingLeave,
    pendingCorrections,
    attendanceTrend,
    departmentDistribution: departments.map((d) => ({ name: d.name, count: d._count.employees })),
    leaveDistribution: Array.from(leaveByType.entries()).map(([name, days]) => ({ name, days })),
    headcountByType: headcountByType.map((h) => ({ type: h.employmentType, count: h._count._all })),
    latestRun: latestRun
      ? {
          id: latestRun.id,
          periodMonth: latestRun.periodMonth,
          periodYear: latestRun.periodYear,
          status: latestRun.status,
          netPayroll: toNumber(latestRun.netPayroll),
          totalEmployees: latestRun.totalEmployees,
        }
      : null,
  };
}

export async function getEmployeeDashboard(companyId: string, employeeId: string) {
  const today = toDateOnly(new Date());

  const [attendanceToday, latestPayslip, upcomingHolidays, recentLeave, recentNotifications] = await Promise.all([
    db.attendance.findUnique({ where: { employeeId_date: { employeeId, date: today } } }),
    db.payslip.findFirst({ where: { companyId, employeeId }, orderBy: [{ periodYear: "desc" }, { periodMonth: "desc" }] }),
    db.holiday.findMany({
      where: { companyId, deletedAt: null, date: { gte: today } },
      orderBy: { date: "asc" },
      take: 3,
    }),
    db.leaveRequest.findMany({
      where: { companyId, employeeId },
      include: { leaveType: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    }),
    db.notification.findMany({
      where: { companyId, userId: { not: undefined } },
      orderBy: { createdAt: "desc" },
      take: 0,
    }),
  ]);

  void recentNotifications;

  return {
    attendanceToday,
    latestPayslip: latestPayslip
      ? {
          id: latestPayslip.id,
          periodMonth: latestPayslip.periodMonth,
          periodYear: latestPayslip.periodYear,
          netSalary: toNumber(latestPayslip.netSalary),
        }
      : null,
    upcomingHolidays,
    recentLeave: recentLeave.map((l) => ({
      id: l.id,
      leaveTypeName: l.leaveType.name,
      startDate: l.startDate,
      endDate: l.endDate,
      status: l.status,
      totalDays: toNumber(l.totalDays),
    })),
  };
}
