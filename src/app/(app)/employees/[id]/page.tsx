import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { getEmployee, listEmployeesForSelect } from "@/server/services/employee.service";
import { listDepartments, listDesignations, listWorkLocations } from "@/server/services/org.service";
import { EmployeeForm } from "@/components/employees/employee-form";
import { EmployeeDocuments } from "@/components/employees/employee-documents";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NotFoundError } from "@/lib/errors";
import { updateEmployeeAction, uploadDocumentAction, deleteDocumentAction } from "../actions";

export const metadata: Metadata = { title: "Employee profile" };

export default async function EmployeeProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_READ);

  let employee;
  try {
    employee = await getEmployee(ctx, ctx.companyId, id);
  } catch (err) {
    if (err instanceof NotFoundError) notFound();
    throw err;
  }

  const [departments, designations, workLocations, employees] = await Promise.all([
    listDepartments(ctx.companyId),
    listDesignations(ctx.companyId),
    listWorkLocations(ctx.companyId),
    listEmployeesForSelect(ctx.companyId),
  ]);

  const canWrite = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.EMPLOYEE_WRITE);
  const canSeeSensitive = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.EMPLOYEE_READ_SENSITIVE);
  const boundUpdateAction = updateEmployeeAction.bind(null, id);
  const boundUploadAction = uploadDocumentAction.bind(null, id);
  const boundDeleteDocAction = deleteDocumentAction.bind(null, id);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-4">
        <Avatar className="size-14">
          <AvatarFallback className="text-lg">
            {employee.firstName[0]}
            {employee.lastName[0]}
          </AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {employee.firstName} {employee.lastName}
          </h1>
          <p className="text-muted-foreground">
            {employee.employeeCode} · {employee.designation?.title ?? "No designation"} · {employee.department?.name ?? "No department"}
          </p>
        </div>
        <Badge variant="outline" className="ml-auto">
          {employee.employmentStatus.replaceAll("_", " ")}
        </Badge>
      </div>

      <Tabs defaultValue="details">
        <TabsList>
          <TabsTrigger value="details">Details</TabsTrigger>
          <TabsTrigger value="documents">Documents ({employee.documents.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="details" className="pt-4">
          <EmployeeForm
            action={boundUpdateAction}
            defaults={{
              ...employee,
              dateOfBirth: employee.dateOfBirth?.toISOString() ?? null,
              joiningDate: employee.joiningDate.toISOString(),
              gender: employee.gender ?? null,
            }}
            departments={departments.map((d) => ({ id: d.id, label: d.name }))}
            designations={designations.map((d) => ({ id: d.id, label: d.title }))}
            workLocations={workLocations.map((w) => ({ id: w.id, label: w.name }))}
            managers={employees.filter((e) => e.id !== id).map((e) => ({ id: e.id, label: `${e.firstName} ${e.lastName}` }))}
            submitLabel="Save changes"
            showInviteOption={false}
            canSeeSensitive={canSeeSensitive}
          />
        </TabsContent>
        <TabsContent value="documents" className="pt-4">
          <EmployeeDocuments
            documents={employee.documents}
            uploadAction={boundUploadAction}
            deleteAction={boundDeleteDocAction}
            canWrite={canWrite}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
