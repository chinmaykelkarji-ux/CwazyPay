/**
 * Development seed data.
 *
 * Creates a realistic demo company so every module can be exercised without
 * manual data entry. The demo credentials below are DEVELOPMENT ONLY — the
 * script refuses to run against NODE_ENV=production so they can never
 * accidentally become production accounts.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { CompanyRoleCode, EmploymentType } from "@prisma/client";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const db = new PrismaClient({ adapter });

const DEMO_PASSWORD = "Passw0rd!123";
const COMPANY_SLUG = "northwind-labs";

// Mirrors src/server/authorization/permissions.ts. Duplicated rather than
// imported because the seed runs outside Next's module resolution.
const PERMISSION_CODES = [
  "company:manage", "roles:manage",
  "department:read", "department:write", "designation:read", "designation:write",
  "employee:read", "employee:read_sensitive", "employee:write", "employee:delete",
  "document:read", "document:write",
  "attendance:read_self", "attendance:write_self", "attendance:read_all", "attendance:manage",
  "attendance_correction:request", "attendance_correction:approve",
  "leave:read_self", "leave:request", "leave:read_all", "leave:approve_manager", "leave:approve_hr", "leave:manage_types",
  "holiday:read", "holiday:write",
  "salary_structure:read", "salary_structure:write", "salary_assignment:write",
  "payroll:read", "payroll:run", "payroll:approve", "payroll:lock",
  "payslip:read_self", "payslip:read_all",
  "reports:read", "audit:read", "notifications:read",
];

const ROLE_PERMISSIONS: Record<CompanyRoleCode, string[]> = {
  COMPANY_ADMIN: PERMISSION_CODES,
  HR_MANAGER: [
    "department:read", "department:write", "designation:read", "designation:write",
    "employee:read", "employee:read_sensitive", "employee:write",
    "document:read", "document:write",
    "attendance:read_self", "attendance:write_self", "attendance:read_all", "attendance:manage",
    "attendance_correction:request", "attendance_correction:approve",
    "leave:read_self", "leave:request", "leave:read_all", "leave:approve_hr", "leave:manage_types",
    "holiday:read", "holiday:write", "payroll:read", "payslip:read_self", "reports:read", "notifications:read",
  ],
  PAYROLL_ADMIN: [
    "employee:read", "salary_structure:read", "salary_structure:write", "salary_assignment:write",
    "payroll:read", "payroll:run", "payroll:approve", "payroll:lock",
    "payslip:read_self", "payslip:read_all", "reports:read",
    "attendance:read_self", "attendance:write_self", "leave:read_self", "leave:request", "holiday:read", "notifications:read",
  ],
  MANAGER: [
    "employee:read", "attendance:read_self", "attendance:write_self", "attendance:read_all",
    "attendance_correction:request", "attendance_correction:approve",
    "leave:read_self", "leave:request", "leave:read_all", "leave:approve_manager",
    "holiday:read", "payslip:read_self", "reports:read", "notifications:read",
  ],
  EMPLOYEE: [
    "employee:read", "attendance:read_self", "attendance:write_self", "attendance_correction:request",
    "leave:read_self", "leave:request", "holiday:read", "payslip:read_self", "notifications:read",
  ],
};

const ROLE_LABELS: Record<CompanyRoleCode, string> = {
  COMPANY_ADMIN: "Company Admin",
  HR_MANAGER: "HR Manager",
  PAYROLL_ADMIN: "Payroll Admin",
  MANAGER: "Manager",
  EMPLOYEE: "Employee",
};

function dateOnly(y: number, m: number, d: number) {
  return new Date(Date.UTC(y, m - 1, d));
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data in production.");
  }

  console.log("Seeding demo data…");

  // --- RBAC catalog --------------------------------------------------------
  for (const code of PERMISSION_CODES) {
    await db.permission.upsert({ where: { code }, update: {}, create: { code } });
  }
  for (const roleCode of Object.keys(ROLE_PERMISSIONS) as CompanyRoleCode[]) {
    const role = await db.role.upsert({
      where: { code: roleCode },
      update: { name: ROLE_LABELS[roleCode] },
      create: { code: roleCode, name: ROLE_LABELS[roleCode], isSystem: true },
    });
    const permissions = await db.permission.findMany({ where: { code: { in: ROLE_PERMISSIONS[roleCode] } } });
    for (const permission of permissions) {
      await db.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } },
        update: {},
        create: { roleId: role.id, permissionId: permission.id },
      });
    }
  }
  console.log("  ✓ roles and permissions");

  // --- Clean slate for the demo tenant only --------------------------------
  const existing = await db.company.findUnique({ where: { slug: COMPANY_SLUG } });
  if (existing) {
    const cid = existing.id;
    await db.$transaction([
      db.payslip.deleteMany({ where: { companyId: cid } }),
      db.payrollAdjustment.deleteMany({ where: { companyId: cid } }),
      db.payrollItem.deleteMany({ where: { companyId: cid } }),
      db.payrollRun.deleteMany({ where: { companyId: cid } }),
      db.employeeSalaryAssignment.deleteMany({ where: { companyId: cid } }),
      db.salaryStructureComponent.deleteMany({ where: { salaryStructure: { companyId: cid } } }),
      db.salaryStructure.deleteMany({ where: { companyId: cid } }),
      db.salaryComponent.deleteMany({ where: { companyId: cid } }),
      db.attendanceCorrection.deleteMany({ where: { companyId: cid } }),
      db.attendanceLog.deleteMany({ where: { attendance: { companyId: cid } } }),
      db.attendance.deleteMany({ where: { companyId: cid } }),
      db.leaveRequest.deleteMany({ where: { companyId: cid } }),
      db.leaveBalance.deleteMany({ where: { companyId: cid } }),
      db.leaveType.deleteMany({ where: { companyId: cid } }),
      db.holiday.deleteMany({ where: { companyId: cid } }),
      db.employeeDocument.deleteMany({ where: { companyId: cid } }),
      db.notification.deleteMany({ where: { companyId: cid } }),
      db.auditLog.deleteMany({ where: { companyId: cid } }),
      db.employee.updateMany({ where: { companyId: cid }, data: { managerId: null } }),
      db.employee.deleteMany({ where: { companyId: cid } }),
      db.userRole.deleteMany({ where: { companyId: cid } }),
      db.passwordResetToken.deleteMany({ where: { companyId: cid } }),
      db.session.deleteMany({ where: { user: { companyId: cid } } }),
      db.user.deleteMany({ where: { companyId: cid } }),
      db.attendanceConfig.deleteMany({ where: { companyId: cid } }),
      db.payrollConfig.deleteMany({ where: { companyId: cid } }),
      db.workLocation.deleteMany({ where: { companyId: cid } }),
      db.department.deleteMany({ where: { companyId: cid } }),
      db.designation.deleteMany({ where: { companyId: cid } }),
      db.company.delete({ where: { id: cid } }),
    ]);
    console.log("  ✓ cleared previous demo company");
  }

  // --- Company -------------------------------------------------------------
  const company = await db.company.create({
    data: {
      name: "Northwind Labs",
      slug: COMPANY_SLUG,
      legalName: "Northwind Labs Private Limited",
      industry: "Software",
      companySize: "11-50",
      timezone: "Asia/Kolkata",
      currency: "INR",
      country: "IN",
      state: "Karnataka",
      address: "4th Floor, Prestige Tech Park, Bengaluru 560103",
      onboardingStep: 4,
      onboardingDone: true,
    },
  });

  await db.attendanceConfig.create({
    data: { companyId: company.id, workStartTime: "09:30", workEndTime: "18:30", standardWorkHours: 8, halfDayThresholdHours: 4, lateGraceMinutes: 15, weeklyOffDays: [0, 6] },
  });
  await db.payrollConfig.create({
    data: { companyId: company.id, payDay: 1, financialYearStartMonth: 4, roundingMode: "NEAREST_RUPEE" },
  });
  console.log("  ✓ company");

  // --- Org structure -------------------------------------------------------
  const departmentNames = ["Engineering", "Sales", "Marketing", "Human Resources", "Finance"];
  const departments = await Promise.all(
    departmentNames.map((name, i) =>
      db.department.create({ data: { companyId: company.id, name, code: name.slice(0, 3).toUpperCase() + i } }),
    ),
  );

  const designationTitles = [
    "Software Engineer", "Senior Software Engineer", "Engineering Manager",
    "HR Executive", "Sales Executive", "Finance Manager", "Marketing Specialist",
  ];
  const designations = await Promise.all(
    designationTitles.map((title, i) => db.designation.create({ data: { companyId: company.id, title, level: i + 1 } })),
  );

  const location = await db.workLocation.create({
    data: { companyId: company.id, name: "Bengaluru HQ", address: "Prestige Tech Park, Bengaluru" },
  });
  console.log("  ✓ departments, designations, location");

  // --- Leave types ---------------------------------------------------------
  const leaveTypeSpecs = [
    { name: "Casual Leave", code: "CL", days: 12, isPaid: true, carry: false, hr: false },
    { name: "Sick Leave", code: "SL", days: 8, isPaid: true, carry: false, hr: false },
    { name: "Earned Leave", code: "EL", days: 15, isPaid: true, carry: true, hr: true },
    { name: "Unpaid Leave", code: "UL", days: 0, isPaid: false, carry: false, hr: false },
  ];
  const leaveTypes = await Promise.all(
    leaveTypeSpecs.map((lt) =>
      db.leaveType.create({
        data: {
          companyId: company.id, name: lt.name, code: lt.code,
          annualAllocationDays: lt.days, isPaid: lt.isPaid,
          carryForwardEnabled: lt.carry, maxCarryForwardDays: lt.carry ? 10 : 0,
          allowHalfDay: true, requiresHrApproval: lt.hr,
        },
      }),
    ),
  );

  // --- Holidays ------------------------------------------------------------
  const holidays = [
    { name: "New Year's Day", date: dateOnly(2026, 1, 1) },
    { name: "Republic Day", date: dateOnly(2026, 1, 26) },
    { name: "Holi", date: dateOnly(2026, 3, 4) },
    { name: "Independence Day", date: dateOnly(2026, 8, 15) },
    { name: "Gandhi Jayanti", date: dateOnly(2026, 10, 2) },
    { name: "Diwali", date: dateOnly(2026, 11, 8) },
    { name: "Christmas Day", date: dateOnly(2026, 12, 25) },
  ];
  await db.holiday.createMany({
    data: holidays.map((h) => ({ companyId: company.id, name: h.name, date: h.date, type: "COMPANY" as const })),
  });
  console.log("  ✓ leave types and holidays");

  // --- Salary components and structures ------------------------------------
  const componentSpecs = [
    { name: "Basic Salary", code: "BASIC", type: "EARNING", calcType: "FIXED", pctOf: null, order: 10 },
    { name: "House Rent Allowance", code: "HRA", type: "EARNING", calcType: "PERCENTAGE", pctOf: "BASIC", order: 20 },
    { name: "Special Allowance", code: "SPECIAL", type: "EARNING", calcType: "FIXED", pctOf: null, order: 30 },
    { name: "Transport Allowance", code: "TRANSPORT", type: "EARNING", calcType: "FIXED", pctOf: null, order: 40 },
    { name: "Medical Allowance", code: "MEDICAL", type: "EARNING", calcType: "FIXED", pctOf: null, order: 50 },
    { name: "Income Tax (TDS)", code: "TDS", type: "DEDUCTION", calcType: "FIXED", pctOf: null, order: 120 },
  ] as const;

  const components = await Promise.all(
    componentSpecs.map((c) =>
      db.salaryComponent.create({
        data: {
          companyId: company.id, name: c.name, code: c.code, type: c.type,
          calcType: c.calcType, percentageOf: c.pctOf, isTaxable: c.type === "EARNING", sortOrder: c.order,
        },
      }),
    ),
  );
  const byCode = new Map(components.map((c) => [c.code, c]));

  const structureSpecs = [
    { name: "Band 1 — Associate", basic: 25000, special: 6000, transport: 1600, medical: 1250, tds: 800 },
    { name: "Band 2 — Professional", basic: 40000, special: 10000, transport: 2000, medical: 1250, tds: 2500 },
    { name: "Band 3 — Senior", basic: 60000, special: 18000, transport: 2500, medical: 1250, tds: 6000 },
    { name: "Band 4 — Leadership", basic: 90000, special: 30000, transport: 3000, medical: 1250, tds: 14000 },
  ];

  const structures = [];
  for (const spec of structureSpecs) {
    const structure = await db.salaryStructure.create({
      data: { companyId: company.id, name: spec.name, description: `Standard pay structure — ${spec.name}` },
    });
    await db.salaryStructureComponent.createMany({
      data: [
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("BASIC")!.id, amount: spec.basic },
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("HRA")!.id, percentage: 40 },
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("SPECIAL")!.id, amount: spec.special },
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("TRANSPORT")!.id, amount: spec.transport },
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("MEDICAL")!.id, amount: spec.medical },
        { salaryStructureId: structure.id, salaryComponentId: byCode.get("TDS")!.id, amount: spec.tds },
      ],
    });
    structures.push({ ...structure, monthlyBasic: spec.basic });
  }
  console.log("  ✓ salary components and structures");

  // --- People --------------------------------------------------------------
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  type PersonSpec = {
    first: string; last: string; email: string; dept: number; desig: number;
    role: CompanyRoleCode; structure: number; type: EmploymentType; login: boolean; joined: [number, number, number];
  };

  const people: PersonSpec[] = [
    { first: "Aditi", last: "Rao", email: "admin@demo.cwazypay.local", dept: 3, desig: 3, role: "COMPANY_ADMIN", structure: 3, type: "FULL_TIME", login: true, joined: [2021, 3, 15] },
    { first: "Rahul", last: "Menon", email: "hr@demo.cwazypay.local", dept: 3, desig: 3, role: "HR_MANAGER", structure: 2, type: "FULL_TIME", login: true, joined: [2021, 7, 1] },
    { first: "Sneha", last: "Iyer", email: "payroll@demo.cwazypay.local", dept: 4, desig: 5, role: "PAYROLL_ADMIN", structure: 2, type: "FULL_TIME", login: true, joined: [2022, 1, 10] },
    { first: "Vikram", last: "Desai", email: "manager@demo.cwazypay.local", dept: 0, desig: 2, role: "MANAGER", structure: 3, type: "FULL_TIME", login: true, joined: [2020, 6, 1] },
    { first: "Priya", last: "Sharma", email: "employee@demo.cwazypay.local", dept: 0, desig: 0, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: true, joined: [2023, 2, 20] },

    { first: "Arjun", last: "Nair", email: "arjun.nair@northwind.local", dept: 0, desig: 1, role: "EMPLOYEE", structure: 2, type: "FULL_TIME", login: false, joined: [2022, 4, 11] },
    { first: "Kavya", last: "Reddy", email: "kavya.reddy@northwind.local", dept: 0, desig: 0, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2023, 8, 1] },
    { first: "Rohan", last: "Gupta", email: "rohan.gupta@northwind.local", dept: 0, desig: 1, role: "EMPLOYEE", structure: 2, type: "FULL_TIME", login: false, joined: [2022, 9, 5] },
    { first: "Ananya", last: "Bose", email: "ananya.bose@northwind.local", dept: 0, desig: 0, role: "EMPLOYEE", structure: 0, type: "INTERN", login: false, joined: [2025, 1, 6] },
    { first: "Karthik", last: "Subramanian", email: "karthik.s@northwind.local", dept: 0, desig: 1, role: "EMPLOYEE", structure: 2, type: "FULL_TIME", login: false, joined: [2021, 11, 15] },
    { first: "Divya", last: "Pillai", email: "divya.pillai@northwind.local", dept: 0, desig: 0, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2024, 3, 4] },

    { first: "Sanjay", last: "Kulkarni", email: "sanjay.k@northwind.local", dept: 1, desig: 4, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2022, 2, 14] },
    { first: "Meera", last: "Joshi", email: "meera.joshi@northwind.local", dept: 1, desig: 4, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2023, 5, 22] },
    { first: "Nikhil", last: "Verma", email: "nikhil.verma@northwind.local", dept: 1, desig: 4, role: "EMPLOYEE", structure: 0, type: "CONTRACT", login: false, joined: [2024, 7, 1] },
    { first: "Pooja", last: "Agarwal", email: "pooja.agarwal@northwind.local", dept: 1, desig: 4, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2023, 10, 9] },

    { first: "Ishaan", last: "Chowdhury", email: "ishaan.c@northwind.local", dept: 2, desig: 6, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2023, 1, 16] },
    { first: "Tara", last: "Malhotra", email: "tara.malhotra@northwind.local", dept: 2, desig: 6, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2024, 4, 8] },
    { first: "Aryan", last: "Kapoor", email: "aryan.kapoor@northwind.local", dept: 2, desig: 6, role: "EMPLOYEE", structure: 0, type: "PART_TIME", login: false, joined: [2025, 2, 3] },

    { first: "Neha", last: "Bhatt", email: "neha.bhatt@northwind.local", dept: 3, desig: 3, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2023, 6, 12] },
    { first: "Manish", last: "Trivedi", email: "manish.t@northwind.local", dept: 4, desig: 5, role: "EMPLOYEE", structure: 2, type: "FULL_TIME", login: false, joined: [2022, 8, 29] },
    { first: "Lakshmi", last: "Venkatesh", email: "lakshmi.v@northwind.local", dept: 4, desig: 5, role: "EMPLOYEE", structure: 1, type: "FULL_TIME", login: false, joined: [2024, 1, 22] },
    { first: "Farhan", last: "Qureshi", email: "farhan.q@northwind.local", dept: 0, desig: 1, role: "EMPLOYEE", structure: 2, type: "FULL_TIME", login: false, joined: [2023, 3, 27] },
  ];

  const created: { id: string; role: CompanyRoleCode; structureIndex: number; deptIndex: number }[] = [];

  for (const [i, p] of people.entries()) {
    let userId: string | undefined;
    if (p.login) {
      const user = await db.user.create({ data: { email: p.email, passwordHash, companyId: company.id } });
      userId = user.id;
      const role = await db.role.findUnique({ where: { code: p.role } });
      if (role) {
        await db.userRole.create({ data: { userId: user.id, roleId: role.id, companyId: company.id } });
      }
    }

    const employee = await db.employee.create({
      data: {
        companyId: company.id,
        userId,
        employeeCode: `NWL-${String(i + 1).padStart(4, "0")}`,
        firstName: p.first,
        lastName: p.last,
        workEmail: p.email,
        phone: `+91 98${String(100000 + i * 137).slice(0, 8)}`,
        joiningDate: dateOnly(...p.joined),
        employmentStatus: "ACTIVE",
        employmentType: p.type,
        departmentId: departments[p.dept].id,
        designationId: designations[p.desig].id,
        workLocationId: location.id,
        city: "Bengaluru",
        state: "Karnataka",
        country: "IN",
        bankAccountName: `${p.first} ${p.last}`,
        bankAccountNumber: `00${String(4820000000 + i * 7919)}`,
        bankIfsc: "HDFC0001234",
        bankName: "HDFC Bank",
        panNumber: `ABCDE${String(1000 + i)}F`,
        emergencyContactName: "Emergency Contact",
        emergencyContactPhone: "+91 9800000000",
        emergencyContactRelation: "Family",
      },
    });

    created.push({ id: employee.id, role: p.role, structureIndex: p.structure, deptIndex: p.dept });
  }

  // Reporting lines: the Manager persona owns Engineering; HR owns the rest.
  const managerEmployee = created[3];
  const hrEmployee = created[1];
  for (const [i, emp] of created.entries()) {
    if (i === 3 || i === 0) continue;
    await db.employee.update({
      where: { id: emp.id },
      data: { managerId: emp.deptIndex === 0 ? managerEmployee.id : hrEmployee.id },
    });
  }
  console.log(`  ✓ ${created.length} employees (5 with portal logins)`);

  // --- Salary assignments --------------------------------------------------
  const admin = created[0];
  for (const emp of created) {
    const structure = structures[emp.structureIndex];
    await db.employeeSalaryAssignment.create({
      data: {
        companyId: company.id,
        employeeId: emp.id,
        salaryStructureId: structure.id,
        annualCtc: structure.monthlyBasic * 12 * 1.75,
        effectiveFrom: dateOnly(2026, 4, 1),
        createdById: (await db.employee.findUnique({ where: { id: admin.id }, select: { userId: true } }))!.userId!,
      },
    });
  }

  // A mid-year raise for one employee, demonstrating that salary history is
  // versioned rather than overwritten.
  const promoted = created[5];
  await db.employeeSalaryAssignment.updateMany({
    where: { employeeId: promoted.id, effectiveTo: null },
    data: { effectiveTo: dateOnly(2026, 6, 30) },
  });
  await db.employeeSalaryAssignment.create({
    data: {
      companyId: company.id,
      employeeId: promoted.id,
      salaryStructureId: structures[2].id,
      annualCtc: structures[2].monthlyBasic * 12 * 1.75,
      effectiveFrom: dateOnly(2026, 7, 1),
      createdById: (await db.employee.findUnique({ where: { id: admin.id }, select: { userId: true } }))!.userId!,
    },
  });
  console.log("  ✓ salary assignments (including one mid-year revision)");

  // --- Leave balances ------------------------------------------------------
  const FY = "2026-2027";
  for (const emp of created) {
    for (const lt of leaveTypes) {
      await db.leaveBalance.create({
        data: {
          companyId: company.id, employeeId: emp.id, leaveTypeId: lt.id,
          financialYear: FY, allocatedDays: lt.annualAllocationDays,
        },
      });
    }
  }

  // --- Leave requests ------------------------------------------------------
  const casual = leaveTypes[0];
  const sick = leaveTypes[1];

  await db.leaveRequest.create({
    data: {
      companyId: company.id, employeeId: created[6].id, leaveTypeId: casual.id,
      startDate: dateOnly(2026, 8, 6), endDate: dateOnly(2026, 8, 7), unit: "FULL_DAY", totalDays: 2,
      reason: "Family wedding.", status: "APPROVED",
      managerApproverId: managerEmployee.id, managerActedAt: dateOnly(2026, 8, 3),
    },
  });
  await db.leaveBalance.updateMany({
    where: { employeeId: created[6].id, leaveTypeId: casual.id, financialYear: FY },
    data: { usedDays: 2 },
  });

  await db.leaveRequest.create({
    data: {
      companyId: company.id, employeeId: created[7].id, leaveTypeId: sick.id,
      startDate: dateOnly(2026, 8, 12), endDate: dateOnly(2026, 8, 12), unit: "FULL_DAY", totalDays: 1,
      reason: "Fever, advised rest.", status: "APPROVED",
      managerApproverId: managerEmployee.id, managerActedAt: dateOnly(2026, 8, 12),
    },
  });
  await db.leaveBalance.updateMany({
    where: { employeeId: created[7].id, leaveTypeId: sick.id, financialYear: FY },
    data: { usedDays: 1 },
  });

  await db.leaveRequest.create({
    data: {
      companyId: company.id, employeeId: created[9].id, leaveTypeId: casual.id,
      startDate: dateOnly(2026, 9, 3), endDate: dateOnly(2026, 9, 4), unit: "FULL_DAY", totalDays: 2,
      reason: "Personal work.", status: "PENDING_MANAGER",
    },
  });
  await db.leaveBalance.updateMany({
    where: { employeeId: created[9].id, leaveTypeId: casual.id, financialYear: FY },
    data: { pendingDays: 2 },
  });
  console.log("  ✓ leave balances and requests");

  // --- Attendance for July and August 2026 ---------------------------------
  const holidayTimes = new Set(holidays.map((h) => h.date.getTime()));
  let attendanceCount = 0;

  for (const [monthIdx, spec] of [
    { year: 2026, month: 7, lastDay: 31 },
    { year: 2026, month: 8, lastDay: 18 },
  ].entries()) {
    void monthIdx;
    for (let day = 1; day <= spec.lastDay; day++) {
      const date = dateOnly(spec.year, spec.month, day);
      const weekday = date.getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      if (holidayTimes.has(date.getTime())) continue;

      for (const [empIdx, emp] of created.entries()) {
        // Deterministic pseudo-random pattern so re-seeding reproduces the
        // same data — important for demoing payroll reproducibility.
        const seed = (empIdx * 31 + day * 17 + spec.month * 7) % 100;
        if (seed < 4) continue; // absent

        const isLate = seed >= 4 && seed < 12;
        const checkInHour = 9;
        const checkInMinute = isLate ? 50 + (seed % 10) : 15 + (seed % 15);
        const checkIn = new Date(Date.UTC(spec.year, spec.month - 1, day, checkInHour, checkInMinute));
        const workedMinutes = 480 + (seed % 60) - 20;
        const checkOut = new Date(checkIn.getTime() + workedMinutes * 60000);

        await db.attendance.create({
          data: {
            companyId: company.id, employeeId: emp.id, date,
            checkInAt: checkIn, checkOutAt: checkOut,
            workedMinutes, overtimeMinutes: Math.max(0, workedMinutes - 480),
            status: workedMinutes < 240 ? "HALF_DAY" : "PRESENT",
            isLate,
          },
        });
        attendanceCount++;
      }
    }
  }
  console.log(`  ✓ ${attendanceCount} attendance records`);

  console.log("\nSeed complete.\n");
  console.log("  Demo company: Northwind Labs");
  console.log("  DEVELOPMENT-ONLY credentials (password for all): " + DEMO_PASSWORD);
  console.log("    admin@demo.cwazypay.local     — Company Admin");
  console.log("    hr@demo.cwazypay.local        — HR Manager");
  console.log("    payroll@demo.cwazypay.local   — Payroll Admin");
  console.log("    manager@demo.cwazypay.local   — Manager");
  console.log("    employee@demo.cwazypay.local  — Employee");
  console.log("\n  Run payroll for July 2026 from Payroll → Payroll runs to see the engine end to end.\n");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
