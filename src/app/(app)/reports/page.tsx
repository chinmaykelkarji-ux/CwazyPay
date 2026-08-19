import type { Metadata } from "next";
import { Download, BarChart3 } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import {
  attendanceSummaryReport,
  lateArrivalsReport,
  leaveBalanceReport,
  payrollRegisterReport,
  departmentPayrollReport,
  type ReportResult,
} from "@/server/services/report.service";
import { listPayrollRuns } from "@/server/services/payroll.service";
import { db } from "@/lib/db";
import { formatCurrency } from "@/lib/money";
import { MONTH_NAMES, monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import Link from "next/link";

export const metadata: Metadata = { title: "Reports" };

const REPORTS = [
  { id: "attendance-summary", label: "Attendance summary", group: "Attendance" },
  { id: "late-arrivals", label: "Late arrivals", group: "Attendance" },
  { id: "leave-balances", label: "Leave balances", group: "Leave" },
  { id: "payroll-register", label: "Payroll register", group: "Payroll" },
  { id: "department-payroll", label: "Payroll by department", group: "Payroll" },
];

const CURRENCY_COLUMNS = new Set(["gross", "deductions", "net"]);

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.REPORTS_READ);

  const reportId = params.report ?? "attendance-summary";
  const now = new Date();
  const year = Number(params.year) || now.getUTCFullYear();
  const month = Number(params.month) || now.getUTCMonth() + 1;

  const [runs, company] = await Promise.all([
    listPayrollRuns(ctx.companyId),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } }),
  ]);
  const currency = company?.currency ?? "INR";
  const runId = params.runId ?? runs[0]?.id;

  let report: ReportResult;
  switch (reportId) {
    case "late-arrivals":
      report = await lateArrivalsReport(ctx, ctx.companyId, year, month);
      break;
    case "leave-balances":
      report = await leaveBalanceReport(ctx, ctx.companyId);
      break;
    case "payroll-register":
      report = runId
        ? await payrollRegisterReport(ctx, ctx.companyId, runId)
        : { title: "Payroll register", columns: [], rows: [] };
      break;
    case "department-payroll":
      report = runId
        ? await departmentPayrollReport(ctx, ctx.companyId, runId)
        : { title: "Payroll by department", columns: [], rows: [] };
      break;
    default:
      report = await attendanceSummaryReport(ctx, ctx.companyId, year, month);
  }

  const needsPeriod = reportId === "attendance-summary" || reportId === "late-arrivals";
  const needsRun = reportId === "payroll-register" || reportId === "department-payroll";

  const csvParams = new URLSearchParams({ report: reportId, year: String(year), month: String(month) });
  if (runId) csvParams.set("runId", runId);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        description="Attendance, leave and payroll reporting. Every report can be exported to CSV."
        actions={
          report.rows.length > 0 ? (
            <a
              href={`/api/reports/csv?${csvParams.toString()}`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Download className="size-4" /> Export CSV
            </a>
          ) : undefined
        }
      />

      <div className="flex flex-wrap gap-2">
        {REPORTS.map((r) => {
          const sp = new URLSearchParams({ report: r.id, year: String(year), month: String(month) });
          if (runId) sp.set("runId", runId);
          return (
            <Link
              key={r.id}
              href={`/reports?${sp.toString()}`}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors",
                r.id === reportId ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {r.label}
            </Link>
          );
        })}
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="report" value={reportId} />
        {needsPeriod && (
          <>
            <div className="space-y-1.5">
              <label htmlFor="month" className="text-xs font-medium text-muted-foreground">Month</label>
              <select id="month" name="month" defaultValue={month} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                {MONTH_NAMES.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="year" className="text-xs font-medium text-muted-foreground">Year</label>
              <select id="year" name="year" defaultValue={year} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                {[year - 1, year, year + 1].map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </>
        )}
        {needsRun && (
          <div className="space-y-1.5">
            <label htmlFor="runId" className="text-xs font-medium text-muted-foreground">Payroll run</label>
            <select id="runId" name="runId" defaultValue={runId} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
              {runs.map((r) => (
                <option key={r.id} value={r.id}>{monthLabel(r.periodMonth, r.periodYear)}</option>
              ))}
            </select>
          </div>
        )}
        {(needsPeriod || needsRun) && <Button type="submit" variant="secondary">Apply</Button>}
      </form>

      <Card>
        <CardContent className="p-0">
          {report.rows.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No data for this report"
              description="Try a different period, or check that the underlying records exist."
            />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {report.columns.map((c) => (
                      <TableHead key={c.key} className={c.numeric ? "text-right" : undefined}>
                        {c.label}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.rows.map((row, i) => (
                    <TableRow key={i}>
                      {report.columns.map((c) => (
                        <TableCell key={c.key} className={c.numeric ? "text-right tabular-nums" : undefined}>
                          {CURRENCY_COLUMNS.has(c.key) ? formatCurrency(Number(row[c.key]), currency) : row[c.key]}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {report.rows.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {report.rows.length} row{report.rows.length === 1 ? "" : "s"} · {report.title}
        </p>
      )}
    </div>
  );
}
