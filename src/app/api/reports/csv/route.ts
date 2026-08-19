import { NextResponse } from "next/server";
import { requireCompanyContext } from "@/server/authorization/context";
import {
  attendanceSummaryReport,
  lateArrivalsReport,
  leaveBalanceReport,
  payrollRegisterReport,
  departmentPayrollReport,
  toCsv,
  type ReportResult,
} from "@/server/services/report.service";
import { toSafeError } from "@/lib/errors";

export async function GET(request: Request) {
  try {
    const ctx = await requireCompanyContext();
    const url = new URL(request.url);

    const reportId = url.searchParams.get("report") ?? "attendance-summary";
    const year = Number(url.searchParams.get("year")) || new Date().getUTCFullYear();
    const month = Number(url.searchParams.get("month")) || new Date().getUTCMonth() + 1;
    const runId = url.searchParams.get("runId") ?? undefined;

    // Each branch re-checks reports:read inside the service, so a crafted
    // query string cannot export data the caller isn't entitled to.
    let report: ReportResult;
    switch (reportId) {
      case "late-arrivals":
        report = await lateArrivalsReport(ctx, ctx.companyId, year, month);
        break;
      case "leave-balances":
        report = await leaveBalanceReport(ctx, ctx.companyId);
        break;
      case "payroll-register":
        if (!runId) return NextResponse.json({ error: "A payroll run is required." }, { status: 400 });
        report = await payrollRegisterReport(ctx, ctx.companyId, runId);
        break;
      case "department-payroll":
        if (!runId) return NextResponse.json({ error: "A payroll run is required." }, { status: 400 });
        report = await departmentPayrollReport(ctx, ctx.companyId, runId);
        break;
      default:
        report = await attendanceSummaryReport(ctx, ctx.companyId, year, month);
    }

    const filename = `${reportId}-${year}-${String(month).padStart(2, "0")}.csv`;

    return new NextResponse(toCsv(report), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    const safe = toSafeError(err);
    return NextResponse.json({ error: safe.message }, { status: safe.status });
  }
}
