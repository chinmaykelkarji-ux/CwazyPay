import { NextResponse } from "next/server";
import { requireCompanyContext } from "@/server/authorization/context";
import { getPayslipDetail } from "@/server/services/payroll.service";
import { renderPayslipPdf } from "@/server/payroll/payslip-pdf";
import { toNumber } from "@/lib/money";
import { toSafeError } from "@/lib/errors";
import type { PayslipBreakdownLine } from "@/components/payroll/payslip-view";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const ctx = await requireCompanyContext();

    // getPayslipDetail enforces that the caller either owns this payslip or
    // holds payslip:read_all — so a guessed id cannot leak another
    // employee's pay.
    const { payslip, item, employee, company } = await getPayslipDetail(ctx, ctx.companyId, id);

    const pdf = await renderPayslipPdf({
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
    });

    const filename = `payslip-${employee.employeeCode}-${payslip.periodYear}-${String(payslip.periodMonth).padStart(2, "0")}.pdf`;

    return new NextResponse(new Uint8Array(pdf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const safe = toSafeError(err);
    return NextResponse.json({ error: safe.message }, { status: safe.status });
  }
}
