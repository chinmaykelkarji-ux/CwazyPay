import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  Building2,
  IdCard,
  Clock,
  CalendarDays,
  CalendarCheck,
  ClipboardEdit,
  Gift,
  Wallet,
  Banknote,
  ClipboardList,
  Receipt,
  BarChart3,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { PERMISSIONS, type PermissionCode } from "@/server/authorization/permissions";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  permission?: PermissionCode;
  children?: NavItem[];
};

export const NAV_SECTIONS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  {
    label: "People",
    href: "/employees",
    icon: Users,
    permission: PERMISSIONS.EMPLOYEE_READ,
    children: [
      { label: "Employees", href: "/employees", icon: Users, permission: PERMISSIONS.EMPLOYEE_READ },
      { label: "Departments", href: "/departments", icon: Building2, permission: PERMISSIONS.DEPARTMENT_READ },
      { label: "Designations", href: "/designations", icon: IdCard, permission: PERMISSIONS.DESIGNATION_READ },
    ],
  },
  {
    label: "Attendance",
    href: "/attendance",
    icon: Clock,
    permission: PERMISSIONS.ATTENDANCE_READ_SELF,
    children: [
      { label: "My attendance", href: "/attendance", icon: Clock, permission: PERMISSIONS.ATTENDANCE_READ_SELF },
      { label: "Team attendance", href: "/attendance/team", icon: CalendarDays, permission: PERMISSIONS.ATTENDANCE_READ_ALL },
      { label: "Corrections", href: "/attendance/corrections", icon: ClipboardEdit, permission: PERMISSIONS.ATTENDANCE_CORRECTION_REQUEST },
    ],
  },
  {
    label: "Leave",
    href: "/leave",
    icon: CalendarCheck,
    permission: PERMISSIONS.LEAVE_READ_SELF,
    children: [
      { label: "My leave", href: "/leave", icon: CalendarCheck, permission: PERMISSIONS.LEAVE_READ_SELF },
      // Requires leave:read_all — must match the page's own guard, or the
      // nav offers employees a link that immediately fails authorization.
      { label: "All requests", href: "/leave/requests", icon: ClipboardList, permission: PERMISSIONS.LEAVE_READ_ALL },
      { label: "Leave types", href: "/leave/types", icon: Settings, permission: PERMISSIONS.LEAVE_MANAGE_TYPES },
    ],
  },
  { label: "Holidays", href: "/holidays", icon: Gift, permission: PERMISSIONS.HOLIDAY_READ },
  {
    label: "Payroll",
    href: "/payroll",
    icon: Wallet,
    permission: PERMISSIONS.PAYROLL_READ,
    children: [
      { label: "Overview", href: "/payroll", icon: Wallet, permission: PERMISSIONS.PAYROLL_READ },
      { label: "Salary structures", href: "/payroll/salary-structures", icon: Banknote, permission: PERMISSIONS.SALARY_STRUCTURE_READ },
      { label: "Payroll runs", href: "/payroll/runs", icon: ClipboardList, permission: PERMISSIONS.PAYROLL_READ },
      { label: "Payslips", href: "/payslips", icon: Receipt, permission: PERMISSIONS.PAYSLIP_READ_SELF },
    ],
  },
  { label: "Reports", href: "/reports", icon: BarChart3, permission: PERMISSIONS.REPORTS_READ },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    permission: PERMISSIONS.COMPANY_MANAGE,
    children: [
      { label: "Company", href: "/settings", icon: Settings, permission: PERMISSIONS.COMPANY_MANAGE },
      { label: "Audit log", href: "/settings/audit", icon: ShieldCheck, permission: PERMISSIONS.AUDIT_READ },
    ],
  },
];
