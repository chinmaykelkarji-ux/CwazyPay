import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listDepartments, listDesignations, listWorkLocations } from "@/server/services/org.service";
import { listEmployeesForSelect } from "@/server/services/employee.service";
import { EmployeeForm } from "@/components/employees/employee-form";
import { createEmployeeAction } from "../actions";

export const metadata: Metadata = { title: "Add employee" };

export default async function NewEmployeePage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_WRITE);

  const [departments, designations, workLocations, employees] = await Promise.all([
    listDepartments(ctx.companyId),
    listDesignations(ctx.companyId),
    listWorkLocations(ctx.companyId),
    listEmployeesForSelect(ctx.companyId),
  ]);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Add employee</h1>
        <p className="text-muted-foreground">Create a new employee record.</p>
      </div>
      <EmployeeForm
        action={createEmployeeAction}
        departments={departments.map((d) => ({ id: d.id, label: d.name }))}
        designations={designations.map((d) => ({ id: d.id, label: d.title }))}
        workLocations={workLocations.map((w) => ({ id: w.id, label: w.name }))}
        managers={employees.map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
        submitLabel="Create employee"
        showInviteOption
        canSeeSensitive={ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.EMPLOYEE_READ_SENSITIVE)}
      />
    </div>
  );
}
