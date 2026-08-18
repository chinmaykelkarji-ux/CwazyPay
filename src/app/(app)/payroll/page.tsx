import type { Metadata } from "next";
import { Wallet, Banknote, ClipboardList, Users } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listPayrollRuns } from "@/server/services/payroll.service";
import { db } from "@/lib/db";
import { toNumber, formatCurrency } from "@/lib/money";
import { monthLabel } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { ButtonLink } from "@/components/ui/button-link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = { title: "Payroll" };

export default async function PayrollOverviewPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.PAYROLL_READ);

  const [runs, company, employeeCount, assignedCount] = await Promise.all([
    listPayrollRuns(ctx.companyId),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } }),
    db.employee.count({ where: { companyId: ctx.companyId, deletedAt: null } }),
    db.employeeSalaryAssignment.count({ where: { companyId: ctx.companyId, effectiveTo: null } }),
  ]);

  const currency = company?.currency ?? "INR";
  const latest = runs[0];
  const paidRuns = runs.filter((r) => r.status === "PAID");
  const lastPaid = paidRuns[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payroll"
        description="Monthly payroll processing, salary structures and payslips."
        actions={
          <>
            <ButtonLink href="/payroll/salary-structures" variant="outline" size="sm">
              <Banknote className="size-4" /> Salary structures
            </ButtonLink>
            <ButtonLink href="/payroll/runs" size="sm">
              <ClipboardList className="size-4" /> Payroll runs
            </ButtonLink>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Employees" value={employeeCount} icon={Users} />
        <StatCard
          label="With salary assigned"
          value={assignedCount}
          hint={assignedCount < employeeCount ? `${employeeCount - assignedCount} still need a salary` : "All employees covered"}
          icon={Banknote}
          tone={assignedCount < employeeCount ? "warning" : "positive"}
        />
        <StatCard
          label="Latest run"
          value={latest ? monthLabel(latest.periodMonth, latest.periodYear) : "None"}
          hint={latest ? latest.status.toLowerCase() : "Create your first run"}
          icon={ClipboardList}
          tone="info"
        />
        <StatCard
          label="Last net payroll"
          value={lastPaid ? formatCurrency(toNumber(lastPaid.netPayroll), currency) : "—"}
          icon={Wallet}
          tone="positive"
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent payroll runs</CardTitle>
        </CardHeader>
        <CardContent className={runs.length === 0 ? "p-0" : undefined}>
          {runs.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payroll runs yet"
              description="Assign salary structures to your employees, then create your first monthly run."
              action={<ButtonLink href="/payroll/runs" size="sm">Go to payroll runs</ButtonLink>}
            />
          ) : (
            <ul className="divide-y">
              {runs.slice(0, 6).map((run) => (
                <li key={run.id} className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-medium">{monthLabel(run.periodMonth, run.periodYear)}</p>
                    <p className="text-xs text-muted-foreground">{run.totalEmployees} employee(s)</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="tabular-nums">{formatCurrency(toNumber(run.netPayroll), currency)}</span>
                    <StatusBadge status={run.status} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
