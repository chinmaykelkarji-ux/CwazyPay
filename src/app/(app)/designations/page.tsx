import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listDesignations } from "@/server/services/org.service";
import { DesignationManager } from "@/components/employees/designation-manager";

export const metadata: Metadata = { title: "Designations" };

export default async function DesignationsPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.DESIGNATION_READ);
  const designations = await listDesignations(ctx.companyId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Designations</h1>
        <p className="text-muted-foreground">Job titles used across your organization.</p>
      </div>
      <DesignationManager designations={designations} />
    </div>
  );
}
