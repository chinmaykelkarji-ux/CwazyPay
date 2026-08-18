import "server-only";

import { db } from "@/lib/db";
import { NotFoundError, ConflictError } from "@/lib/errors";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { hashPassword } from "@/lib/auth/password";
import { assignCompanyRole, ensureSystemRbacSeeded } from "./rbac.service";
import { writeAuditLog } from "./audit.service";
import type { EmployeeInput, EmployeeFilterInput } from "@/lib/validation/employee";
import type { Prisma } from "@prisma/client";
import crypto from "crypto";

const PAGE_SIZE = 20;

const SENSITIVE_FIELDS = [
  "bankAccountName",
  "bankAccountNumber",
  "bankIfsc",
  "bankName",
  "panNumber",
  "taxRegime",
] as const;

function redactSensitive<T extends Record<string, unknown>>(employee: T, canSeeSensitive: boolean): T {
  if (canSeeSensitive) return employee;
  const clone = { ...employee };
  for (const field of SENSITIVE_FIELDS) {
    if (field in clone) (clone as Record<string, unknown>)[field] = null;
  }
  return clone;
}

async function nextEmployeeCode(companyId: string): Promise<string> {
  const last = await db.employee.findFirst({
    where: { companyId },
    orderBy: { createdAt: "desc" },
    select: { employeeCode: true },
  });
  const lastNumber = last ? parseInt(last.employeeCode.replace(/\D/g, ""), 10) || 0 : 0;
  return `EMP-${String(lastNumber + 1).padStart(4, "0")}`;
}

export async function listEmployees(ctx: AuthContext, companyId: string, filters: EmployeeFilterInput) {
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_READ);

  const where: Prisma.EmployeeWhereInput = {
    companyId,
    deletedAt: null,
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.designationId ? { designationId: filters.designationId } : {}),
    ...(filters.workLocationId ? { workLocationId: filters.workLocationId } : {}),
    ...(filters.employmentType ? { employmentType: filters.employmentType as never } : {}),
    ...(filters.employmentStatus ? { employmentStatus: filters.employmentStatus as never } : {}),
    ...(filters.search
      ? {
          OR: [
            { firstName: { contains: filters.search, mode: "insensitive" } },
            { lastName: { contains: filters.search, mode: "insensitive" } },
            { employeeCode: { contains: filters.search, mode: "insensitive" } },
            { workEmail: { contains: filters.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, employees] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where,
      include: { department: true, designation: true, manager: { select: { firstName: true, lastName: true } } },
      orderBy: { firstName: "asc" },
      skip: (filters.page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return { employees, total, page: filters.page, pageSize: PAGE_SIZE, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)) };
}

export async function getEmployee(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_READ);

  const employee = await db.employee.findUnique({
    where: { id },
    include: {
      department: true,
      designation: true,
      workLocation: true,
      manager: { select: { id: true, firstName: true, lastName: true } },
      documents: { where: { deletedAt: null }, orderBy: { createdAt: "desc" } },
      user: { select: { email: true, isActive: true, lastLoginAt: true } },
    },
  });
  if (!employee) throw new NotFoundError("Employee");
  assertTenantMatch(ctx, employee.companyId);

  const canSeeSensitive = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.EMPLOYEE_READ_SENSITIVE);
  return redactSensitive(employee, canSeeSensitive);
}

export async function createEmployee(ctx: AuthContext, companyId: string, input: EmployeeInput) {
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_WRITE);

  const employeeCode = await nextEmployeeCode(companyId);

  const employee = await db.$transaction(async (tx) => {
    let userId: string | undefined;

    if (input.createLogin) {
      if (!input.workEmail) throw new ConflictError("A work email is required to create portal access.");
      const existingUser = await tx.user.findUnique({ where: { email: input.workEmail } });
      if (existingUser) throw new ConflictError("A user account with this email already exists.");

      const randomPassword = crypto.randomBytes(24).toString("base64url");
      const user = await tx.user.create({
        data: { email: input.workEmail, passwordHash: await hashPassword(randomPassword), companyId },
      });
      userId = user.id;
    }

    const created = await tx.employee.create({
      data: {
        companyId,
        userId,
        employeeCode,
        firstName: input.firstName,
        lastName: input.lastName,
        personalEmail: input.personalEmail || null,
        workEmail: input.workEmail || null,
        phone: input.phone || null,
        dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
        gender: input.gender,
        joiningDate: new Date(input.joiningDate),
        employmentStatus: input.employmentStatus,
        employmentType: input.employmentType,
        departmentId: input.departmentId || null,
        designationId: input.designationId || null,
        workLocationId: input.workLocationId || null,
        managerId: input.managerId || null,
        bankAccountName: input.bankAccountName || null,
        bankAccountNumber: input.bankAccountNumber || null,
        bankIfsc: input.bankIfsc || null,
        bankName: input.bankName || null,
        panNumber: input.panNumber || null,
        emergencyContactName: input.emergencyContactName || null,
        emergencyContactPhone: input.emergencyContactPhone || null,
        emergencyContactRelation: input.emergencyContactRelation || null,
        addressLine1: input.addressLine1 || null,
        addressLine2: input.addressLine2 || null,
        city: input.city || null,
        state: input.state || null,
        postalCode: input.postalCode || null,
        country: input.country || null,
      },
    });

    return created;
  });

  if (input.createLogin && employee.userId) {
    await ensureSystemRbacSeeded();
    await assignCompanyRole(employee.userId, companyId, "EMPLOYEE");

    // Reuse the password-reset flow as the invite/activation link.
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    await db.passwordResetToken.create({
      data: { userId: employee.userId, companyId, tokenHash, expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 7) },
    });
    console.info(`[email:not-configured] invite link for ${input.workEmail}: /reset-password?token=${rawToken}`);
  }

  await writeAuditLog({ companyId, actorId: ctx.userId, action: "employee.created", entityType: "Employee", entityId: employee.id, newValue: { employeeCode, name: `${input.firstName} ${input.lastName}` } });

  return employee;
}

export async function updateEmployee(ctx: AuthContext, companyId: string, id: string, input: EmployeeInput) {
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_WRITE);

  const before = await db.employee.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Employee");
  assertTenantMatch(ctx, before.companyId);

  if (id === input.managerId) {
    throw new ConflictError("An employee cannot be their own manager.");
  }

  const employee = await db.employee.update({
    where: { id },
    data: {
      firstName: input.firstName,
      lastName: input.lastName,
      personalEmail: input.personalEmail || null,
      workEmail: input.workEmail || null,
      phone: input.phone || null,
      dateOfBirth: input.dateOfBirth ? new Date(input.dateOfBirth) : null,
      gender: input.gender,
      joiningDate: new Date(input.joiningDate),
      employmentStatus: input.employmentStatus,
      employmentType: input.employmentType,
      departmentId: input.departmentId || null,
      designationId: input.designationId || null,
      workLocationId: input.workLocationId || null,
      managerId: input.managerId || null,
      bankAccountName: input.bankAccountName || null,
      bankAccountNumber: input.bankAccountNumber || null,
      bankIfsc: input.bankIfsc || null,
      bankName: input.bankName || null,
      panNumber: input.panNumber || null,
      emergencyContactName: input.emergencyContactName || null,
      emergencyContactPhone: input.emergencyContactPhone || null,
      emergencyContactRelation: input.emergencyContactRelation || null,
      addressLine1: input.addressLine1 || null,
      addressLine2: input.addressLine2 || null,
      city: input.city || null,
      state: input.state || null,
      postalCode: input.postalCode || null,
      country: input.country || null,
    },
  });

  const sensitiveChanged =
    before.bankAccountNumber !== employee.bankAccountNumber || before.panNumber !== employee.panNumber || before.bankIfsc !== employee.bankIfsc;

  await writeAuditLog({
    companyId,
    actorId: ctx.userId,
    action: sensitiveChanged ? "employee.sensitive_info.updated" : "employee.updated",
    entityType: "Employee",
    entityId: id,
    oldValue: { employmentStatus: before.employmentStatus, departmentId: before.departmentId },
    newValue: { employmentStatus: employee.employmentStatus, departmentId: employee.departmentId },
  });

  return employee;
}

export async function deleteEmployee(ctx: AuthContext, companyId: string, id: string) {
  requirePermission(ctx, PERMISSIONS.EMPLOYEE_DELETE);

  const before = await db.employee.findUnique({ where: { id } });
  if (!before) throw new NotFoundError("Employee");
  assertTenantMatch(ctx, before.companyId);

  await db.employee.update({ where: { id }, data: { deletedAt: new Date(), employmentStatus: "TERMINATED" } });
  await writeAuditLog({ companyId, actorId: ctx.userId, action: "employee.deleted", entityType: "Employee", entityId: id, oldValue: { employeeCode: before.employeeCode } });
}

export async function listEmployeesForSelect(companyId: string) {
  return db.employee.findMany({
    where: { companyId, deletedAt: null },
    select: { id: true, firstName: true, lastName: true, employeeCode: true },
    orderBy: { firstName: "asc" },
  });
}
