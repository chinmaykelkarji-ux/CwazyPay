import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listLeaveTypes } from "@/server/services/leave.service";
import { PageHeader } from "@/components/ui/page-header";
import { LeaveTypesManager } from "@/components/leave/leave-types-manager";

export const metadata: Metadata = { title: "Leave types" };

export default async function LeaveTypesPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.LEAVE_MANAGE_TYPES);
  const leaveTypes = await listLeaveTypes(ctx.companyId);

  return (
    <div className="space-y-6">
      <PageHeader title="Leave types" description="Configure the leave types available to your employees." />
      <LeaveTypesManager
        leaveTypes={leaveTypes.map((t) => ({
          id: t.id,
          name: t.name,
          code: t.code,
          annualAllocationDays: Number(t.annualAllocationDays),
          isPaid: t.isPaid,
          allowHalfDay: t.allowHalfDay,
          carryForwardEnabled: t.carryForwardEnabled,
          requiresHrApproval: t.requiresHrApproval,
        }))}
      />
    </div>
  );
}
