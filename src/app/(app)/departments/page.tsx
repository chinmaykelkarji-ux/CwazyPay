import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listDepartments } from "@/server/services/org.service";
import { DepartmentManager } from "@/components/employees/department-manager";

export const metadata: Metadata = { title: "Departments" };

export default async function DepartmentsPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.DEPARTMENT_READ);
  const departments = await listDepartments(ctx.companyId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Departments</h1>
        <p className="text-muted-foreground">Organize employees into departments.</p>
      </div>
      <DepartmentManager departments={departments} />
    </div>
  );
}
