import type { Metadata } from "next";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listPayrollRuns } from "@/server/services/payroll.service";
import { db } from "@/lib/db";
import { toNumber, formatCurrency } from "@/lib/money";
import { monthLabel, MONTH_NAMES } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NewPayrollRunForm } from "@/components/payroll/new-payroll-run-form";

export const metadata: Metadata = { title: "Payroll runs" };

export default async function PayrollRunsPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.PAYROLL_READ);

  const [runs, company] = await Promise.all([
    listPayrollRuns(ctx.companyId),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } }),
  ]);
  const currency = company?.currency ?? "INR";
  const canRun = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.PAYROLL_RUN);

  const now = new Date();
  const existingPeriods = new Set(runs.map((r) => `${r.periodYear}-${r.periodMonth}`));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll runs"
        description="Each month is calculated, reviewed, approved, then locked. Locked runs stay reproducible."
        actions={
          canRun ? (
            <NewPayrollRunForm
              defaultMonth={now.getUTCMonth() + 1}
              defaultYear={now.getUTCFullYear()}
              months={MONTH_NAMES}
              existingPeriods={Array.from(existingPeriods)}
            />
          ) : undefined
        }
      />

      <Card>
        <CardContent className="p-0">
          {runs.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payroll runs yet"
              description="Create a run for a month to calculate everyone's pay."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Employees</TableHead>
                  <TableHead className="text-right">Gross</TableHead>
                  <TableHead className="text-right">Deductions</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell>
                      <Link href={`/payroll/runs/${run.id}`} className="font-medium hover:underline">
                        {monthLabel(run.periodMonth, run.periodYear)}
                      </Link>
                    </TableCell>
                    <TableCell><StatusBadge status={run.status} /></TableCell>
                    <TableCell className="tabular-nums">{run.totalEmployees}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatCurrency(toNumber(run.grossPayroll), currency)}</TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {formatCurrency(toNumber(run.totalDeductions), currency)}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatCurrency(toNumber(run.netPayroll), currency)}</TableCell>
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
