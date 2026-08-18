import type { Metadata } from "next";
import Link from "next/link";
import { Receipt, Download } from "lucide-react";
import { requireCompanyContext } from "@/server/authorization/context";
import { listPayslipsForEmployee } from "@/server/services/payroll.service";
import { db } from "@/lib/db";
import { toNumber, formatCurrency } from "@/lib/money";
import { monthLabel, formatDisplayDate } from "@/lib/time";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ButtonLink } from "@/components/ui/button-link";

export const metadata: Metadata = { title: "Payslips" };

export default async function PayslipsPage() {
  const ctx = await requireCompanyContext();

  const [payslips, company] = await Promise.all([
    ctx.employeeId ? listPayslipsForEmployee(ctx.companyId, ctx.employeeId) : Promise.resolve([]),
    db.company.findUnique({ where: { id: ctx.companyId }, select: { currency: true } }),
  ]);
  const currency = company?.currency ?? "INR";

  return (
    <div className="space-y-6">
      <PageHeader title="Payslips" description="Download your payslips for any completed pay period." />

      <Card>
        <CardContent className="p-0">
          {payslips.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payslips yet"
              description="Payslips appear here once payroll has been locked for a period."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Generated</TableHead>
                  <TableHead className="text-right">Net salary</TableHead>
                  <TableHead className="w-32" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {payslips.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{monthLabel(p.periodMonth, p.periodYear)}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDisplayDate(p.generatedAt)}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{formatCurrency(toNumber(p.netSalary), currency)}</TableCell>
                    <TableCell>
                      <div className="flex gap-2">
                        <ButtonLink href={`/payslips/${p.id}`} variant="outline" size="sm">View</ButtonLink>
                        <a
                          href={`/api/payslips/${p.id}/pdf`}
                          className="inline-flex h-7 items-center gap-1 rounded-md border px-2.5 text-[0.8rem] font-medium hover:bg-muted"
                        >
                          <Download className="size-3.5" /> PDF
                        </a>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
