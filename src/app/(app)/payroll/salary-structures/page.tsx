import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listSalaryComponents, listSalaryStructures, ensureDefaultComponents, getApplicableAssignment } from "@/server/services/salary.service";
import { listEmployeesForSelect } from "@/server/services/employee.service";
import { db } from "@/lib/db";
import { toNumber } from "@/lib/money";
import { PageHeader } from "@/components/ui/page-header";
import { SalaryStructuresManager } from "@/components/payroll/salary-structures-manager";

export const metadata: Metadata = { title: "Salary structures" };

export default async function SalaryStructuresPage() {
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.SALARY_STRUCTURE_READ);

  // Seed the starter component catalog on first visit so the structure
  // builder is immediately usable rather than showing an empty screen.
  await ensureDefaultComponents(ctx.companyId);

  const [components, structures, employees, company] = await Promise.all([
    listSalaryComponents(ctx.companyId),
    listSalaryStructures(ctx.companyId),
    listEmployeesForSelect(ctx.companyId),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } }),
  ]);

  const employeeOptions = await Promise.all(
    employees.map(async (e) => {
      const assignment = await getApplicableAssignment(ctx.companyId, e.id, new Date());
      return {
        id: e.id,
        label: `${e.firstName} ${e.lastName} (${e.employeeCode})`,
        currentCtc: assignment ? toNumber(assignment.annualCtc) : null,
        currentStructure: assignment?.salaryStructure.name ?? null,
      };
    }),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Salary structures"
        description="Define reusable pay structures and assign them to employees. Salary history is versioned, never overwritten."
      />
      <SalaryStructuresManager
        currency={company?.currency ?? "INR"}
        components={components.map((c) => ({
          id: c.id,
          name: c.name,
          code: c.code,
          type: c.type,
          calcType: c.calcType,
          percentageOf: c.percentageOf,
          isTaxable: c.isTaxable,
        }))}
        structures={structures.map((s) => ({
          id: s.id,
          name: s.name,
          description: s.description,
          assignmentCount: s._count.assignments,
          lines: s.components.map((l) => ({
            code: l.salaryComponent.code,
            name: l.salaryComponent.name,
            type: l.salaryComponent.type,
            amount: l.amount ? toNumber(l.amount) : null,
            percentage: l.percentage ? toNumber(l.percentage) : null,
          })),
        }))}
        employees={employeeOptions}
      />
    </div>
  );
}
