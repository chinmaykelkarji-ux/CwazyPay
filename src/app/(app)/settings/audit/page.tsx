import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listAuditLogs } from "@/server/services/audit.service";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata: Metadata = { title: "Audit log" };

const DATE_TIME = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
});

export default async function AuditLogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.AUDIT_READ);

  const page = Number(params.page) || 1;
  const take = 50;
  const logs = await listAuditLogs(ctx.companyId, { take, skip: (page - 1) * take });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        description="Append-only record of sensitive operations. Entries cannot be edited or deleted from the application."
      />

      <Card>
        <CardContent className="p-0">
          {logs.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="No audit entries yet" description="Sensitive actions will be recorded here." />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>Actor</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Entity</TableHead>
                    <TableHead>Change</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{DATE_TIME.format(log.createdAt)}</TableCell>
                      <TableCell>{log.actor?.email ?? "System"}</TableCell>
                      <TableCell><code className="rounded bg-muted px-1.5 py-0.5 text-xs">{log.action}</code></TableCell>
                      <TableCell className="text-muted-foreground">{log.entityType}</TableCell>
                      <TableCell className="max-w-md">
                        {log.newValue ? (
                          <details>
                            <summary className="cursor-pointer text-xs text-muted-foreground">View change</summary>
                            <pre className="mt-2 max-h-40 overflow-auto rounded bg-muted p-2 text-[11px] leading-relaxed">
                              {log.oldValue ? `- ${JSON.stringify(log.oldValue, null, 2)}\n` : ""}
                              {`+ ${JSON.stringify(log.newValue, null, 2)}`}
                            </pre>
                          </details>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
