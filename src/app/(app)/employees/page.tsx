import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listEmployees } from "@/server/services/employee.service";
import { listDepartments, listDesignations } from "@/server/services/org.service";
import { employeeFilterSchema } from "@/lib/validation/employee";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export const metadata: Metadata = { title: "Employees" };

const STATUS_VARIANT: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800",
  ON_LEAVE: "bg-amber-100 text-amber-800",
  NOTICE_PERIOD: "bg-orange-100 text-orange-800",
  INACTIVE: "bg-muted text-muted-foreground",
  TERMINATED: "bg-destructive/10 text-destructive",
};

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  const filters = employeeFilterSchema.parse(params);

  const [{ employees, total, page, pageCount }, departments, designations] = await Promise.all([
    listEmployees(ctx, ctx.companyId, filters),
    listDepartments(ctx.companyId),
    listDesignations(ctx.companyId),
  ]);

  function pageHref(p: number) {
    const sp = new URLSearchParams(params as Record<string, string>);
    sp.set("page", String(p));
    return `/employees?${sp.toString()}`;
  }

  // Only offer the create action to users who can actually use it —
  // otherwise a read-only viewer follows the link into an authorization error.
  const canCreate = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.EMPLOYEE_WRITE);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Employees</h1>
          <p className="text-muted-foreground">{total} total</p>
        </div>
        {canCreate && (
          <ButtonLink href="/employees/new">
            <Plus className="size-4" /> Add employee
          </ButtonLink>
        )}
      </div>

      <form className="flex flex-wrap gap-3" method="get">
        <Input name="search" placeholder="Search name, code, email…" defaultValue={filters.search} className="w-64" />
        <select name="departmentId" defaultValue={filters.departmentId ?? ""} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        <select name="designationId" defaultValue={filters.designationId ?? ""} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">All designations</option>
          {designations.map((d) => (
            <option key={d.id} value={d.id}>
              {d.title}
            </option>
          ))}
        </select>
        <select name="employmentStatus" defaultValue={filters.employmentStatus ?? ""} className="h-9 rounded-md border border-input bg-transparent px-3 text-sm">
          <option value="">All statuses</option>
          {["ACTIVE", "ON_LEAVE", "NOTICE_PERIOD", "INACTIVE", "TERMINATED"].map((s) => (
            <option key={s} value={s}>
              {s.replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Department</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Manager</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                    No employees match these filters.
                  </TableCell>
                </TableRow>
              )}
              {employees.map((e) => (
                <TableRow key={e.id}>
                  <TableCell>
                    <Link href={`/employees/${e.id}`} className="flex items-center gap-3 hover:underline">
                      <Avatar className="size-8">
                        <AvatarFallback>{e.firstName[0]}{e.lastName[0]}</AvatarFallback>
                      </Avatar>
                      <div>
                        <p className="font-medium">{e.firstName} {e.lastName}</p>
                        <p className="text-xs text-muted-foreground">{e.employeeCode}</p>
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell>{e.department?.name ?? "—"}</TableCell>
                  <TableCell>{e.designation?.title ?? "—"}</TableCell>
                  <TableCell>{e.manager ? `${e.manager.firstName} ${e.manager.lastName}` : "—"}</TableCell>
                  <TableCell>
                    <Badge className={STATUS_VARIANT[e.employmentStatus]} variant="outline">
                      {e.employmentStatus.replaceAll("_", " ")}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {pageCount > 1 && (
        <div className="flex justify-center gap-2">
          {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => (
            <ButtonLink key={p} href={pageHref(p)} variant={p === page ? "default" : "outline"} size="sm">
              {p}
            </ButtonLink>
          ))}
        </div>
      )}
    </div>
  );
}
