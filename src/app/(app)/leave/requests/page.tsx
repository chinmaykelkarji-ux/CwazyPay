import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listLeaveRequests, listLeaveTypes } from "@/server/services/leave.service";
import { PageHeader } from "@/components/ui/page-header";
import { LeaveRequestsPanel, type LeaveRequestRow } from "@/components/leave/leave-requests-panel";

export const metadata: Metadata = { title: "Leave requests" };

export default async function LeaveRequestsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.LEAVE_READ_ALL);

  const [requests, leaveTypes] = await Promise.all([
    listLeaveRequests(ctx, ctx.companyId, { status: params.status }),
    listLeaveTypes(ctx.companyId),
  ]);

  const rows: LeaveRequestRow[] = requests.map((r) => ({
    id: r.id,
    employeeName: `${r.employee.firstName} ${r.employee.lastName}`,
    employeeCode: r.employee.employeeCode,
    leaveTypeName: r.leaveType.name,
    startDate: r.startDate.toISOString(),
    endDate: r.endDate.toISOString(),
    unit: r.unit,
    totalDays: Number(r.totalDays),
    reason: r.reason,
    status: r.status,
    isMine: r.employee.id === ctx.employeeId,
  }));

  const pendingCount = rows.filter((r) => r.status.startsWith("PENDING")).length;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave requests"
        description={`${pendingCount} awaiting your decision. Approving updates the employee's balance immediately.`}
      />
      <LeaveRequestsPanel
        requests={rows}
        leaveTypes={leaveTypes.map((t) => ({ id: t.id, name: t.name, allowHalfDay: t.allowHalfDay }))}
        canReview
        showEmployeeColumn
      />
    </div>
  );
}
