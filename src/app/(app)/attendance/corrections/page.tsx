import type { Metadata } from "next";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listAttendanceCorrections } from "@/server/services/attendance.service";
import { PageHeader } from "@/components/ui/page-header";
import { CorrectionsPanel, type CorrectionRow } from "@/components/attendance/corrections-panel";

export const metadata: Metadata = { title: "Attendance corrections" };

export default async function CorrectionsPage() {
  const ctx = await requireCompanyContext();
  const canReview = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.ATTENDANCE_CORRECTION_APPROVE);
  const corrections = await listAttendanceCorrections(ctx, ctx.companyId);

  const rows: CorrectionRow[] = corrections.map((c) => ({
    id: c.id,
    date: c.attendance.date.toISOString(),
    employeeName: `${c.employee.firstName} ${c.employee.lastName}`,
    employeeCode: c.employee.employeeCode,
    fieldChanged: c.fieldChanged,
    oldValue: c.oldValue,
    newValue: c.newValue,
    reason: c.reason,
    status: c.status,
    reviewedBy: c.reviewedByEmployee ? `${c.reviewedByEmployee.firstName} ${c.reviewedByEmployee.lastName}` : null,
    reviewNotes: c.reviewNotes,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Attendance corrections"
        description={
          canReview
            ? "Review correction requests. Approving amends the record and keeps the original values in the audit trail."
            : "Raise a request if your check-in or check-out time is wrong."
        }
      />
      <CorrectionsPanel corrections={rows} canReview={canReview} />
    </div>
  );
}
