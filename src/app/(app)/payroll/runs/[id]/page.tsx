import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Users, TrendingUp, TrendingDown, Wallet } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getPayrollRun } from "@/server/services/payroll.service";
import { db } from "@/lib/db";
import { toNumber, formatCurrency } from "@/lib/money";
import { monthLabel, formatDisplayDate } from "@/lib/time";
import { NotFoundError } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PayrollRunActions } from "@/components/payroll/payroll-run-actions";

export const metadata: Metadata = { title: "Payroll run" };

export default async function PayrollRunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.PAYROLL_READ);

  let run;
  try {
    run = await getPayrollRun(ctx.companyId, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }

  const company = await db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } });
  const currency = company?.currency ?? "INR";

  const canRun = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.PAYROLL_RUN);
  const canApprove = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.PAYROLL_APPROVE);
  const canLock = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.PAYROLL_LOCK);

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Payroll — ${monthLabel(run.periodMonth, run.periodYear)}`}
        description="Review each employee's calculated pay before approving and locking this run."
        actions={<StatusBadge status={run.status} className="text-sm" />}
      />

      <PayrollRunActions runId={run.id} status={run.status} canRun={canRun} canApprove={canApprove} canLock={canLock} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Employees" value={run.totalEmployees} icon={Users} />
        <StatCard label="Gross payroll" value={formatCurrency(toNumber(run.grossPayroll), currency)} icon={TrendingUp} tone="info" />
        <StatCard label="Total deductions" value={formatCurrency(toNumber(run.totalDeductions), currency)} icon={TrendingDown} tone="warning" />
        <StatCard label="Net payroll" value={formatCurrency(toNumber(run.netPayroll), currency)} icon={Wallet} tone="positive" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Audit trail</CardTitle>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <AuditRow label="Calculated at" value={run.calculatedAt ? formatDisplayDate(run.calculatedAt) : "Not yet calculated"} />
            <AuditRow label="Approved at" value={run.approvedAt ? formatDisplayDate(run.approvedAt) : "Not approved"} />
            <AuditRow label="Locked at" value={run.lockedAt ? formatDisplayDate(run.lockedAt) : "Not locked"} />
            <AuditRow label="Paid at" value={run.paidAt ? formatDisplayDate(run.paidAt) : "Not paid"} />
            <AuditRow label="Total employees" value={String(run.totalEmployees)} />
            <AuditRow label="Period" value={monthLabel(run.periodMonth, run.periodYear)} />
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Employee breakdown</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {run.items.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Not calculated yet"
              description="Run the calculation to generate each employee's pay for this period."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Paid days</TableHead>
                  <TableHead>LOP</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Deductions</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {run.items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>
                      <Link href={`/employees/${item.employee.id}`} className="font-medium hover:underline">
                        {item.employee.firstName} {item.employee.lastName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {item.employee.employeeCode}
                        {item.employee.department ? ` · ${item.employee.department.name}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {toNumber(item.paidDays)} / {toNumber(item.workingDays)}
                    </TableCell>
                    <TableCell className="tabular-nums">{toNumber(item.lopDays) || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(toNumber(item.grossEarnings), currency)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {formatCurrency(toNumber(item.totalDeductions), currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatCurrency(toNumber(item.netSalary), currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function AuditRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3 border-b py-1.5 last:border-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
