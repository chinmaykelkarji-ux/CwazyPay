import type { Metadata } from "next";
import { ClipboardList, Settings } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getLeaveBalances, listLeaveRequests, listLeaveTypes } from "@/server/services/leave.service";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button-link";
import { LeaveBalanceCards } from "@/components/leave/leave-balance-cards";
import { LeaveRequestsPanel, type LeaveRequestRow } from "@/components/leave/leave-requests-panel";

export const metadata: Metadata = { title: "Leave" };

export default async function LeavePage() {
  const ctx = await requireCompanyContext();
  const canManageTypes = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.LEAVE_MANAGE_TYPES);
  const canReview =
    ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.LEAVE_APPROVE_MANAGER) || ctx.permissions.has(PERMISSIONS.LEAVE_APPROVE_HR);

  const [balances, requests, leaveTypes] = await Promise.all([
    ctx.employeeId ? getLeaveBalances(ctx.companyId, ctx.employeeId) : Promise.resolve([]),
    listLeaveRequests(ctx, ctx.companyId, { mineOnly: true }),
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
    isMine: true,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leave"
        description="Your leave balance and requests."
        actions={
          <>
            {canReview && (
              <ButtonLink href="/leave/requests" variant="outline" size="sm">
                <ClipboardList className="size-4" /> All requests
              </ButtonLink>
            )}
            {canManageTypes && (
              <ButtonLink href="/leave/types" variant="outline" size="sm">
                <Settings className="size-4" /> Leave types
              </ButtonLink>
            )}
          </>
        }
      />

      <div className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Your balance</h2>
        <LeaveBalanceCards balances={balances} />
      </div>

      <div className="space-y-3">
        <h2 className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">Your requests</h2>
        <LeaveRequestsPanel
          requests={rows}
          leaveTypes={leaveTypes.map((t) => ({ id: t.id, name: t.name, allowHalfDay: t.allowHalfDay }))}
          canReview={false}
          showEmployeeColumn={false}
        />
      </div>
    </div>
  );
}
