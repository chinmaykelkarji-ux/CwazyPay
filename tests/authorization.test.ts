import { describe, it, expect } from "vitest";
import { requirePermission, assertTenantMatch, type AuthContext } from "@/server/authorization/context";
import { PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } from "@/server/authorization/permissions";
import { AuthorizationError, TenantAccessError } from "@/lib/errors";

function ctxFor(role: keyof typeof DEFAULT_ROLE_PERMISSIONS, overrides: Partial<AuthContext> = {}): AuthContext {
  return {
    userId: "user-1",
    email: "user@example.com",
    companyId: "company-a",
    employeeId: "employee-1",
    isSuperAdmin: false,
    roles: [role],
    permissions: new Set(DEFAULT_ROLE_PERMISSIONS[role]),
    ...overrides,
  };
}

describe("tenant isolation", () => {
  it("rejects access to a record belonging to another company", () => {
    const ctx = ctxFor("COMPANY_ADMIN");
    expect(() => assertTenantMatch(ctx, "company-b")).toThrow(TenantAccessError);
  });

  it("allows access to a record in the caller's own company", () => {
    const ctx = ctxFor("COMPANY_ADMIN");
    expect(() => assertTenantMatch(ctx, "company-a")).not.toThrow();
  });

  it("rejects a record with no company at all", () => {
    const ctx = ctxFor("COMPANY_ADMIN");
    expect(() => assertTenantMatch(ctx, null)).toThrow(TenantAccessError);
    expect(() => assertTenantMatch(ctx, undefined)).toThrow(TenantAccessError);
  });

  it("does not let a company admin of one tenant reach another tenant", () => {
    // The most privileged company-level role is still tenant-bound.
    const ctx = ctxFor("COMPANY_ADMIN", { companyId: "company-a" });
    expect(() => assertTenantMatch(ctx, "company-b")).toThrow(TenantAccessError);
  });

  it("allows a platform super admin across tenants", () => {
    const ctx = ctxFor("COMPANY_ADMIN", { isSuperAdmin: true });
    expect(() => assertTenantMatch(ctx, "company-b")).not.toThrow();
  });
});

describe("role permissions — employee", () => {
  const employee = ctxFor("EMPLOYEE");

  it("can read and record their own attendance", () => {
    expect(() => requirePermission(employee, PERMISSIONS.ATTENDANCE_READ_SELF)).not.toThrow();
    expect(() => requirePermission(employee, PERMISSIONS.ATTENDANCE_WRITE_SELF)).not.toThrow();
  });

  it("cannot read company-wide attendance", () => {
    expect(() => requirePermission(employee, PERMISSIONS.ATTENDANCE_READ_ALL)).toThrow(AuthorizationError);
  });

  it("cannot run payroll", () => {
    expect(() => requirePermission(employee, PERMISSIONS.PAYROLL_RUN)).toThrow(AuthorizationError);
    expect(() => requirePermission(employee, PERMISSIONS.PAYROLL_APPROVE)).toThrow(AuthorizationError);
    expect(() => requirePermission(employee, PERMISSIONS.PAYROLL_LOCK)).toThrow(AuthorizationError);
  });

  it("cannot read other employees' payslips", () => {
    expect(() => requirePermission(employee, PERMISSIONS.PAYSLIP_READ_ALL)).toThrow(AuthorizationError);
    expect(() => requirePermission(employee, PERMISSIONS.PAYSLIP_READ_SELF)).not.toThrow();
  });

  it("cannot see sensitive employee data such as bank details", () => {
    expect(() => requirePermission(employee, PERMISSIONS.EMPLOYEE_READ_SENSITIVE)).toThrow(AuthorizationError);
  });

  it("cannot approve leave", () => {
    expect(() => requirePermission(employee, PERMISSIONS.LEAVE_APPROVE_MANAGER)).toThrow(AuthorizationError);
    expect(() => requirePermission(employee, PERMISSIONS.LEAVE_APPROVE_HR)).toThrow(AuthorizationError);
  });

  it("cannot change salary structures", () => {
    expect(() => requirePermission(employee, PERMISSIONS.SALARY_STRUCTURE_WRITE)).toThrow(AuthorizationError);
    expect(() => requirePermission(employee, PERMISSIONS.SALARY_ASSIGNMENT_WRITE)).toThrow(AuthorizationError);
  });

  it("cannot read the audit log", () => {
    expect(() => requirePermission(employee, PERMISSIONS.AUDIT_READ)).toThrow(AuthorizationError);
  });
});

describe("role permissions — manager", () => {
  const manager = ctxFor("MANAGER");

  it("can approve leave at the manager step but not the HR step", () => {
    expect(() => requirePermission(manager, PERMISSIONS.LEAVE_APPROVE_MANAGER)).not.toThrow();
    expect(() => requirePermission(manager, PERMISSIONS.LEAVE_APPROVE_HR)).toThrow(AuthorizationError);
  });

  it("can review team attendance and approve corrections", () => {
    expect(() => requirePermission(manager, PERMISSIONS.ATTENDANCE_READ_ALL)).not.toThrow();
    expect(() => requirePermission(manager, PERMISSIONS.ATTENDANCE_CORRECTION_APPROVE)).not.toThrow();
  });

  it("cannot run payroll or see everyone's payslips", () => {
    expect(() => requirePermission(manager, PERMISSIONS.PAYROLL_RUN)).toThrow(AuthorizationError);
    expect(() => requirePermission(manager, PERMISSIONS.PAYSLIP_READ_ALL)).toThrow(AuthorizationError);
  });

  it("cannot edit employee records", () => {
    expect(() => requirePermission(manager, PERMISSIONS.EMPLOYEE_WRITE)).toThrow(AuthorizationError);
  });
});

describe("role permissions — HR manager", () => {
  const hr = ctxFor("HR_MANAGER");

  it("can manage employees including sensitive fields", () => {
    expect(() => requirePermission(hr, PERMISSIONS.EMPLOYEE_WRITE)).not.toThrow();
    expect(() => requirePermission(hr, PERMISSIONS.EMPLOYEE_READ_SENSITIVE)).not.toThrow();
  });

  it("can approve leave at the HR step", () => {
    expect(() => requirePermission(hr, PERMISSIONS.LEAVE_APPROVE_HR)).not.toThrow();
  });

  it("can view payroll but not run, approve or lock it", () => {
    expect(() => requirePermission(hr, PERMISSIONS.PAYROLL_READ)).not.toThrow();
    expect(() => requirePermission(hr, PERMISSIONS.PAYROLL_RUN)).toThrow(AuthorizationError);
    expect(() => requirePermission(hr, PERMISSIONS.PAYROLL_APPROVE)).toThrow(AuthorizationError);
    expect(() => requirePermission(hr, PERMISSIONS.PAYROLL_LOCK)).toThrow(AuthorizationError);
  });

  it("cannot change salary structures — that is payroll's remit", () => {
    expect(() => requirePermission(hr, PERMISSIONS.SALARY_STRUCTURE_WRITE)).toThrow(AuthorizationError);
  });
});

describe("role permissions — payroll admin", () => {
  const payroll = ctxFor("PAYROLL_ADMIN");

  it("can run, approve and lock payroll", () => {
    expect(() => requirePermission(payroll, PERMISSIONS.PAYROLL_RUN)).not.toThrow();
    expect(() => requirePermission(payroll, PERMISSIONS.PAYROLL_APPROVE)).not.toThrow();
    expect(() => requirePermission(payroll, PERMISSIONS.PAYROLL_LOCK)).not.toThrow();
  });

  it("can manage salary structures and assignments", () => {
    expect(() => requirePermission(payroll, PERMISSIONS.SALARY_STRUCTURE_WRITE)).not.toThrow();
    expect(() => requirePermission(payroll, PERMISSIONS.SALARY_ASSIGNMENT_WRITE)).not.toThrow();
  });

  it("cannot edit employee records or approve leave", () => {
    expect(() => requirePermission(payroll, PERMISSIONS.EMPLOYEE_WRITE)).toThrow(AuthorizationError);
    expect(() => requirePermission(payroll, PERMISSIONS.LEAVE_APPROVE_HR)).toThrow(AuthorizationError);
  });
});

describe("role permissions — company admin and super admin", () => {
  it("gives the company admin every permission", () => {
    const admin = ctxFor("COMPANY_ADMIN");
    for (const code of Object.values(PERMISSIONS)) {
      expect(() => requirePermission(admin, code)).not.toThrow();
    }
  });

  it("lets a super admin bypass permission checks entirely", () => {
    const superAdmin = ctxFor("EMPLOYEE", { isSuperAdmin: true, permissions: new Set() });
    expect(() => requirePermission(superAdmin, PERMISSIONS.PAYROLL_LOCK)).not.toThrow();
  });

  it("denies everything to a context with no permissions", () => {
    const nobody = ctxFor("EMPLOYEE", { permissions: new Set() });
    expect(() => requirePermission(nobody, PERMISSIONS.ATTENDANCE_READ_SELF)).toThrow(AuthorizationError);
  });
});
