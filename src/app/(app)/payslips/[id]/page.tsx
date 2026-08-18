import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Download } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { getPayslipDetail } from "@/server/services/payroll.service";
import { toNumber } from "@/lib/money";
import { NotFoundError } from "@/lib/errors";
import { PageHeader } from "@/components/ui/page-header";
import { PayslipView, type PayslipBreakdownLine } from "@/components/payroll/payslip-view";

export const metadata: Metadata = { title: "Payslip" };

export default async function PayslipDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCompanyContext();

  let detail;
  try {
    detail = await getPayslipDetail(ctx, ctx.companyId, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }

  const { payslip, item, employee, company } = detail;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title="Payslip"
        description="Every line shows how it was calculated."
        actions={
          <a
            href={`/api/payslips/${payslip.id}/pdf`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Download className="size-4" /> Download PDF
          </a>
        }
      />

      <PayslipView
        showFormulas
        data={{
          companyName: company.name,
          companyAddress: company.address,
          currency: company.currency,
          employeeName: `${employee.firstName} ${employee.lastName}`,
          employeeCode: employee.employeeCode,
          department: employee.department?.name ?? null,
          designation: employee.designation?.title ?? null,
          periodMonth: payslip.periodMonth,
          periodYear: payslip.periodYear,
          paymentDate: payslip.payrollRun.paidAt,
          workingDays: toNumber(item.workingDays),
          paidDays: toNumber(item.paidDays),
          lopDays: toNumber(item.lopDays),
          grossEarnings: toNumber(item.grossEarnings),
          totalDeductions: toNumber(item.totalDeductions),
          netSalary: toNumber(item.netSalary),
          breakdown: (item.breakdown as unknown as PayslipBreakdownLine[]) ?? [],
        }}
      />
    </div>
  );
}
