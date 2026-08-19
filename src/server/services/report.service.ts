import "server-only";

import { db } from "@/lib/db";
import { requirePermission, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { startOfMonth, endOfMonth, toDateOnly, formatDateInput } from "@/lib/time";
import { toNumber } from "@/lib/money";

export type ReportRow = Record<string, string | number>;

export type ReportResult = {
  title: string;
  columns: { key: string; label: string; numeric?: boolean }[];
  rows: ReportRow[];
};

/** Monthly attendance summary per employee. */
export async function attendanceSummaryReport(ctx: AuthContext, companyId: string, year: number, month: number): Promise<ReportResult> {
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const from = startOfMonth(year, month);
  const to = endOfMonth(year, month);

  const employees = await db.employee.findMany({
    where: { companyId, deletedAt: null },
    select: {
      id: true, employeeCode: true, firstName: true, lastName: true,
      department: { select: { name: true } },
      attendanceRecords: { where: { date: { gte: from, lte: to } }, select: { status: true, isLate: true, workedMinutes: true, overtimeMinutes: true } },
    },
    orderBy: { firstName: "asc" },
  });

  return {
    title: `Attendance summary — ${month}/${year}`,
    columns: [
      { key: "employeeCode", label: "Employee ID" },
      { key: "name", label: "Name" },
      { key: "department", label: "Department" },
      { key: "present", label: "Present", numeric: true },
      { key: "halfDay", label: "Half day", numeric: true },
      { key: "absent", label: "Absent", numeric: true },
      { key: "late", label: "Late", numeric: true },
      { key: "hours", label: "Hours worked", numeric: true },
      { key: "overtimeHours", label: "Overtime hours", numeric: true },
    ],
    rows: employees.map((e) => {
      const records = e.attendanceRecords;
      const minutes = records.reduce((s, r) => s + (r.workedMinutes ?? 0), 0);
      const otMinutes = records.reduce((s, r) => s + (r.overtimeMinutes ?? 0), 0);
      return {
        employeeCode: e.employeeCode,
        name: `${e.firstName} ${e.lastName}`,
        department: e.department?.name ?? "—",
        present: records.filter((r) => r.status === "PRESENT").length,
        halfDay: records.filter((r) => r.status === "HALF_DAY").length,
        absent: records.filter((r) => r.status === "ABSENT").length,
        late: records.filter((r) => r.isLate).length,
        hours: Math.round((minutes / 60) * 10) / 10,
        overtimeHours: Math.round((otMinutes / 60) * 10) / 10,
      };
    }),
  };
}

/** Late arrivals for a period, one row per occurrence. */
export async function lateArrivalsReport(ctx: AuthContext, companyId: string, year: number, month: number): Promise<ReportResult> {
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const records = await db.attendance.findMany({
    where: { companyId, isLate: true, date: { gte: startOfMonth(year, month), lte: endOfMonth(year, month) } },
    include: { employee: { select: { employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } } } },
    orderBy: [{ date: "asc" }],
  });

  return {
    title: `Late arrivals — ${month}/${year}`,
    columns: [
      { key: "date", label: "Date" },
      { key: "employeeCode", label: "Employee ID" },
      { key: "name", label: "Name" },
      { key: "department", label: "Department" },
      { key: "checkIn", label: "Check-in time" },
    ],
    rows: records.map((r) => ({
      date: formatDateInput(toDateOnly(r.date)),
      employeeCode: r.employee.employeeCode,
      name: `${r.employee.firstName} ${r.employee.lastName}`,
      department: r.employee.department?.name ?? "—",
      checkIn: r.checkInAt ? r.checkInAt.toISOString().slice(11, 16) : "—",
    })),
  };
}

/** Leave balance and usage per employee, per leave type. */
export async function leaveBalanceReport(ctx: AuthContext, companyId: string): Promise<ReportResult> {
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const balances = await db.leaveBalance.findMany({
    where: { companyId },
    include: {
      employee: { select: { employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } } },
      leaveType: { select: { name: true } },
    },
    orderBy: [{ employee: { firstName: "asc" } }],
  });

  return {
    title: "Leave balances",
    columns: [
      { key: "employeeCode", label: "Employee ID" },
      { key: "name", label: "Name" },
      { key: "department", label: "Department" },
      { key: "leaveType", label: "Leave type" },
      { key: "allocated", label: "Allocated", numeric: true },
      { key: "used", label: "Used", numeric: true },
      { key: "pending", label: "Pending", numeric: true },
      { key: "available", label: "Available", numeric: true },
    ],
    rows: balances.map((b) => {
      const allocated = toNumber(b.allocatedDays) + toNumber(b.carriedForwardDays);
      const used = toNumber(b.usedDays);
      const pending = toNumber(b.pendingDays);
      return {
        employeeCode: b.employee.employeeCode,
        name: `${b.employee.firstName} ${b.employee.lastName}`,
        department: b.employee.department?.name ?? "—",
        leaveType: b.leaveType.name,
        allocated,
        used,
        pending,
        available: allocated - used - pending,
      };
    }),
  };
}

/** Payroll register for a run — one row per employee. */
export async function payrollRegisterReport(ctx: AuthContext, companyId: string, runId: string): Promise<ReportResult> {
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const run = await db.payrollRun.findUnique({
    where: { id: runId },
    include: {
      items: {
        include: { employee: { select: { employeeCode: true, firstName: true, lastName: true, department: { select: { name: true } } } } },
        orderBy: { employee: { firstName: "asc" } },
      },
    },
  });
  if (!run || run.companyId !== companyId) {
    return { title: "Payroll register", columns: [], rows: [] };
  }

  return {
    title: `Payroll register — ${run.periodMonth}/${run.periodYear}`,
    columns: [
      { key: "employeeCode", label: "Employee ID" },
      { key: "name", label: "Name" },
      { key: "department", label: "Department" },
      { key: "workingDays", label: "Working days", numeric: true },
      { key: "paidDays", label: "Paid days", numeric: true },
      { key: "lopDays", label: "LOP days", numeric: true },
      { key: "gross", label: "Gross", numeric: true },
      { key: "deductions", label: "Deductions", numeric: true },
      { key: "net", label: "Net", numeric: true },
    ],
    rows: run.items.map((i) => ({
      employeeCode: i.employee.employeeCode,
      name: `${i.employee.firstName} ${i.employee.lastName}`,
      department: i.employee.department?.name ?? "—",
      workingDays: toNumber(i.workingDays),
      paidDays: toNumber(i.paidDays),
      lopDays: toNumber(i.lopDays),
      gross: toNumber(i.grossEarnings),
      deductions: toNumber(i.totalDeductions),
      net: toNumber(i.netSalary),
    })),
  };
}

/** Department-level payroll cost for a run. */
export async function departmentPayrollReport(ctx: AuthContext, companyId: string, runId: string): Promise<ReportResult> {
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const items = await db.payrollItem.findMany({
    where: { companyId, payrollRunId: runId },
    include: { employee: { select: { department: { select: { name: true } } } } },
  });

  const byDept = new Map<string, { employees: number; gross: number; deductions: number; net: number }>();
  for (const item of items) {
    const key = item.employee.department?.name ?? "Unassigned";
    const bucket = byDept.get(key) ?? { employees: 0, gross: 0, deductions: 0, net: 0 };
    bucket.employees += 1;
    bucket.gross += toNumber(item.grossEarnings);
    bucket.deductions += toNumber(item.totalDeductions);
    bucket.net += toNumber(item.netSalary);
    byDept.set(key, bucket);
  }

  return {
    title: "Payroll by department",
    columns: [
      { key: "department", label: "Department" },
      { key: "employees", label: "Employees", numeric: true },
      { key: "gross", label: "Gross", numeric: true },
      { key: "deductions", label: "Deductions", numeric: true },
      { key: "net", label: "Net", numeric: true },
    ],
    rows: Array.from(byDept.entries()).map(([department, v]) => ({
      department,
      employees: v.employees,
      gross: Math.round(v.gross * 100) / 100,
      deductions: Math.round(v.deductions * 100) / 100,
      net: Math.round(v.net * 100) / 100,
    })),
  };
}

/**
 * Serializes a report to CSV. Values are quoted and internal quotes doubled
 * so commas, quotes and newlines in names can't break the file, and any
 * value starting with a formula character is prefixed to prevent CSV
 * injection when opened in a spreadsheet.
 */
export function toCsv(report: ReportResult): string {
  const escape = (value: string | number): string => {
    let str = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
    return `"${str.replace(/"/g, '""')}"`;
  };

  const header = report.columns.map((c) => escape(c.label)).join(",");
  const body = report.rows.map((row) => report.columns.map((c) => escape(row[c.key] ?? "")).join(",")).join("\n");
  return `${header}\n${body}`;
}
