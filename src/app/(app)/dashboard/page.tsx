import type { Metadata } from "next";
import { requireCompanyContext } from "@/server/authorization/context";
import { db } from "@/lib/db";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const ctx = await requireCompanyContext();

  const [employeeCount, company] = await Promise.all([
    db.employee.count({ where: { companyId: ctx.companyId, deletedAt: null } }),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { name: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to {company?.name}</h1>
        <p className="text-muted-foreground">Here&apos;s what&apos;s happening across your organization.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total employees</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-semibold">{employeeCount}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
