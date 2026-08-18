import "server-only";

import { db } from "@/lib/db";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { writeAuditLog } from "./audit.service";
import type { DepartmentInput, DesignationInput, WorkLocationInput } from "@/lib/validation/org";

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

export async function listDepartments(companyId: string) {
  return db.department.findMany({
    where: { companyId, deletedAt: null },
    orderBy: { name: "asc" },
    include: { _count: { select: { employees: true } } },
  });
}

export async function createDepartment(ctx: AuthContext, companyId: string, input: DepartmentInput) {
  requirePermission(ctx, PERMISSIONS.DEPARTMENT_WRITE);

  const existing = await db.department.findFirst({ where: { companyId, name: input.name, deletedAt: null } });
  if (existing) throw new ConflictError("A department with this name already exists.");

  const department = await db.department.create({
    data: { companyId, name: input.name, code: input.code || null, description: input.description || null },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "department.created", entityType: "Department", entityId: department.id, newValue: input });
  return department;
}

export async function updateDepartment(ctx: AuthContext, companyId: string, id: string, input: DepartmentInput) {
  requirePermission(ctx, PERMISSIONS.DEPARTMENT_WRITE);

  const before = await db.department.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Department");
  assertTenantMatch(ctx, before.companyId);

  const department = await db.department.update({
    where: { id },
    data: { name: input.name, code: input.code || null, description: input.description || null },
  });

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "department.updated", entityType: "Department", entityId: id, oldValue: before, newValue: input });
  return department;
}

export async function deleteDepartment(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.DEPARTMENT_WRITE);

  const before = await db.department.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Department");
  assertTenantMatch(ctx, before.companyId);

  await db.department.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "department.deleted", entityType: "Department", entityId: id, oldValue: before });
}

// ---------------------------------------------------------------------------
// Designations
// ---------------------------------------------------------------------------

export async function listDesignations(companyId: string) {
  return db.designation.findMany({
    where: { companyId, deletedAt: null },
    orderBy: { title: "asc" },
    include: { _count: { select: { employees: true } } },
  });
}

export async function createDesignation(ctx: AuthContext, companyId: string, input: DesignationInput) {
  requirePermission(ctx, PERMISSIONS.DESIGNATION_WRITE);

  const existing = await db.designation.findFirst({ where: { companyId, title: input.title, deletedAt: null } });
  if (existing) throw new ConflictError("A designation with this title already exists.");

  const designation = await db.designation.create({ data: { companyId, title: input.title, level: input.level ?? null } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "designation.created", entityType: "Designation", entityId: designation.id, newValue: input });
  return designation;
}

export async function updateDesignation(ctx: AuthContext, companyId: string, id: string, input: DesignationInput) {
  requirePermission(ctx, PERMISSIONS.DESIGNATION_WRITE);

  const before = await db.designation.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Designation");
  assertTenantMatch(ctx, before.companyId);

  const designation = await db.designation.update({ where: { id }, data: { title: input.title, level: input.level ?? null } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "designation.updated", entityType: "Designation", entityId: id, oldValue: before, newValue: input });
  return designation;
}

export async function deleteDesignation(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.DESIGNATION_WRITE);

  const before = await db.designation.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Designation");
  assertTenantMatch(ctx, before.companyId);

  await db.designation.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "designation.deleted", entityType: "Designation", entityId: id, oldValue: before });
}

// ---------------------------------------------------------------------------
// Work locations
// ---------------------------------------------------------------------------

export async function listWorkLocations(companyId: string) {
  return db.workLocation.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } });
}

export async function createWorkLocation(ctx: AuthContext, companyId: string, input: WorkLocationInput) {
  requirePermission(ctx, PERMISSIONS.DEPARTMENT_WRITE);
  const location = await db.workLocation.create({ data: { companyId, name: input.name, address: input.address || null } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "work_location.created", entityType: "WorkLocation", entityId: location.id, newValue: input });
  return location;
}
