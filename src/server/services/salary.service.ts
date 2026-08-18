import "server-only";

import { db } from "@/lib/db";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { toDateOnly, addDays } from "@/lib/time";
import { writeAuditLog } from "./audit.service";
import type { SalaryComponentInput, SalaryStructureInput, SalaryAssignmentInput } from "@/lib/validation/salary";

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

/**
 * Default component catalog seeded for a new company. These are *examples*
 * of common Indian payroll components, not statutory guarantees — rates and
 * applicability are configurable per company and versioned via
 * StatutoryRuleSet. Nothing here should be treated as tax/legal advice.
 */
export const DEFAULT_COMPONENTS: SalaryComponentInput[] = [
  { name: "Basic Salary", code: "BASIC", type: "EARNING", calcType: "FIXED", isTaxable: true, sortOrder: 10 },
  { name: "House Rent Allowance", code: "HRA", type: "EARNING", calcType: "PERCENTAGE", percentageOf: "BASIC", isTaxable: true, sortOrder: 20 },
  { name: "Special Allowance", code: "SPECIAL", type: "EARNING", calcType: "FIXED", isTaxable: true, sortOrder: 30 },
  { name: "Transport Allowance", code: "TRANSPORT", type: "EARNING", calcType: "FIXED", isTaxable: true, sortOrder: 40 },
  { name: "Medical Allowance", code: "MEDICAL", type: "EARNING", calcType: "FIXED", isTaxable: true, sortOrder: 50 },
  { name: "Provident Fund", code: "PF", type: "DEDUCTION", calcType: "PERCENTAGE", percentageOf: "BASIC", isTaxable: false, sortOrder: 100 },
  { name: "Professional Tax", code: "PT", type: "DEDUCTION", calcType: "FIXED", isTaxable: false, sortOrder: 110 },
  { name: "Income Tax (TDS)", code: "TDS", type: "DEDUCTION", calcType: "FIXED", isTaxable: false, sortOrder: 120 },
];

export async function listSalaryComponents(companyId: string) {
  return db.salaryComponent.findMany({
    where: { companyId, deletedAt: null },
    orderBy: [{ type: "asc" }, { sortOrder: "asc" }],
  });
}

export async function ensureDefaultComponents(companyId: string) {
  const existing = await db.salaryComponent.count({ where: { companyId, deletedAt: null } });
  if (existing > 0) return;

  await db.$transaction(
    DEFAULT_COMPONENTS.map((c) =>
      db.salaryComponent.create({
        data: {
          companyId,
          name: c.name,
          code: c.code,
          type: c.type,
          calcType: c.calcType,
          percentageOf: c.percentageOf || null,
          isTaxable: c.isTaxable ?? true,
          sortOrder: c.sortOrder ?? 0,
        },
      }),
    ),
  );
}

export async function createSalaryComponent(ctx: AuthContext, companyId: string, input: SalaryComponentInput) {
  requirePermission(ctx, PERMISSIONS.SALARY_STRUCTURE_WRITE);

  const existing = await db.salaryComponent.findFirst({ where: { companyId, code: input.code, deletedAt: null } });
  if (existing) throw new ConflictError("A component with this code already exists.");

  if (input.calcType === "PERCENTAGE" && !input.percentageOf) {
    throw new ValidationError("A percentage component needs a base component code (e.g. BASIC).");
  }

  const component = await db.salaryComponent.create({
    data: {
      companyId,
      name: input.name,
      code: input.code,
      type: input.type,
      calcType: input.calcType,
      percentageOf: input.percentageOf || null,
      isTaxable: input.isTaxable ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "salary_component.created", entityType: "SalaryComponent", entityId: component.id, newValue: input });
  return component;
}

export async function deleteSalaryComponent(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.SALARY_STRUCTURE_WRITE);
  const before = await db.salaryComponent.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Salary component");
  assertTenantMatch(ctx, before.companyId);

  await db.salaryComponent.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "salary_component.deleted", entityType: "SalaryComponent", entityId: id, oldValue: { code: before.code } });
}

// ---------------------------------------------------------------------------
// Structures
// ---------------------------------------------------------------------------

export async function listSalaryStructures(companyId: string) {
  return db.salaryStructure.findMany({
    where: { companyId, deletedAt: null },
    include: {
      components: { include: { salaryComponent: true } },
      _count: { select: { assignments: true } },
    },
    orderBy: { name: "asc" },
  });
}

export async function getSalaryStructure(companyId: string, id: string) {
  const structure = await db.salaryStructure.findUnique({
    where: { id },
    include: { components: { include: { salaryComponent: true } } },
  });
  if (!structure || structure.companyId !== companyId) throw new NotFoundError("Salary structure");
  return structure;
}

export async function createSalaryStructure(ctx: AuthContext, companyId: string, input: SalaryStructureInput) {
  requirePermission(ctx, PERMISSIONS.SALARY_STRUCTURE_WRITE);

  const existing = await db.salaryStructure.findFirst({ where: { companyId, name: input.name, deletedAt: null } });
  if (existing) throw new ConflictError("A structure with this name already exists.");

  const structure = await db.$transaction(async (tx) => {
    const created = await tx.salaryStructure.create({
      data: { companyId, name: input.name, description: input.description || null },
    });

    for (const line of input.lines) {
      const component = await tx.salaryComponent.findUnique({ where: { id: line.salaryComponentId } });
      if (!component || component.companyId !== companyId) throw new NotFoundError("Salary component");

      await tx.salaryStructureComponent.create({
        data: {
          salaryStructureId: created.id,
          salaryComponentId: line.salaryComponentId,
          amount: component.calcType === "FIXED" ? (line.amount ?? 0) : null,
          percentage: component.calcType === "PERCENTAGE" ? (line.percentage ?? 0) : null,
        },
      });
    }

    return created;
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "salary_structure.created", entityType: "SalaryStructure", entityId: structure.id, newValue: { name: input.name, lineCount: input.lines.length } });
  return structure;
}

export async function deleteSalaryStructure(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.SALARY_STRUCTURE_WRITE);
  const before = await db.salaryStructure.findUnique({ where: { id }, include: { _count: { select: { assignments: true } } } });
  if (!before) throw new NotFoundError("Salary structure");
  assertTenantMatch(ctx, before.companyId);
  if (before._count.assignments > 0) {
    throw new ConflictError("This structure is assigned to employees and cannot be deleted. Deactivate it instead.");
  }

  await db.salaryStructure.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "salary_structure.deleted", entityType: "SalaryStructure", entityId: id, oldValue: { name: before.name } });
}

// ---------------------------------------------------------------------------
// Effective-dated assignments
// ---------------------------------------------------------------------------

export async function listSalaryAssignments(companyId: string, employeeId: string) {
  return db.employeeSalaryAssignment.findMany({
    where: { companyId, employeeId },
    include: { salaryStructure: { select: { name: true } } },
    orderBy: { effectiveFrom: "desc" },
  });
}

/**
 * Assigns a salary to an employee without ever destroying history: the
 * current open assignment is closed by setting effectiveTo to the day
 * before the new one starts, and a new row is inserted. Payroll always
 * resolves the assignment applicable to the period being run, so a raise
 * today can never retroactively change last month's payslip.
 */
export async function assignSalary(ctx: AuthContext, companyId: string, input: SalaryAssignmentInput) {
  requirePermission(ctx, PERMISSIONS.SALARY_ASSIGNMENT_WRITE);

  const effectiveFrom = toDateOnly(new Date(input.effectiveFrom));

  const employee = await db.employee.findUnique({ where: { id: input.employeeId } });
  if (!employee) throw new NotFoundError("Employee");
  assertTenantMatch(ctx, employee.companyId);

  const structure = await db.salaryStructure.findUnique({ where: { id: input.salaryStructureId } });
  if (!structure) throw new NotFoundError("Salary structure");
  assertTenantMatch(ctx, structure.companyId);

  const current = await db.employeeSalaryAssignment.findFirst({
    where: { companyId, employeeId: input.employeeId, effectiveTo: null },
    orderBy: { effectiveFrom: "desc" },
  });

  if (current && toDateOnly(current.effectiveFrom) >= effectiveFrom) {
    throw new ValidationError("The effective date must be after the current salary's start date.");
  }

  const assignment = await db.$transaction(async (tx) => {
    if (current) {
      await tx.employeeSalaryAssignment.update({
        where: { id: current.id },
        data: { effectiveTo: addDays(effectiveFrom, -1) },
      });
    }

    return tx.employeeSalaryAssignment.create({
      data: {
        companyId,
        employeeId: input.employeeId,
        salaryStructureId: input.salaryStructureId,
        annualCtc: input.annualCtc,
        effectiveFrom,
        createdById: ctx.userId,
      },
    });
  });

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: "employee.salary.changed",
    entityType: "Employee",
    entityId: input.employeeId,
    oldValue: current ? { annualCtc: current.annualCtc, structureId: current.salaryStructureId } : null,
    newValue: { annualCtc: input.annualCtc, structureId: input.salaryStructureId, effectiveFrom },
  });

  return assignment;
}

/** Resolves the salary assignment in force on a given date. */
export async function getApplicableAssignment(companyId: string, employeeId: string, onDate: Date) {
  const date = toDateOnly(onDate);
  return db.employeeSalaryAssignment.findFirst({
    where: {
      companyId,
      employeeId,
      effectiveFrom: { lte: date },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: date } }],
    },
    include: { salaryStructure: { include: { components: { include: { salaryComponent: true } } } } },
    orderBy: { effectiveFrom: "desc" },
  });
}
