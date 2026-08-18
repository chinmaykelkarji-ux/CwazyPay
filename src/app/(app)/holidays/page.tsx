import type { Metadata } from "next";
import { requireCompanyContext, requirePermission } from "@/server/authorization/context";
import { PERMISSIONS } from "@/server/authorization/permissions";
import { listHolidays } from "@/server/services/holiday.service";
import { PageHeader } from "@/components/ui/page-header";
import { ButtonLink } from "@/components/ui/button-link";
import { HolidaysManager } from "@/components/leave/holidays-manager";

export const metadata: Metadata = { title: "Holidays" };

export default async function HolidaysPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const ctx = await requireCompanyContext();
  requirePermission(ctx, PERMISSIONS.HOLIDAY_READ);

  const year = Number(params.year) || new Date().getUTCFullYear();
  const holidays = await listHolidays(ctx.companyId, year);
  const canWrite = ctx.isSuperAdmin || ctx.permissions.has(PERMISSIONS.HOLIDAY_WRITE);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Holidays"
        description={`Company holiday calendar for ${year}. Attendance automatically recognises these days.`}
        actions={
          <div className="flex gap-2">
            <ButtonLink href={`/holidays?year=${year - 1}`} variant="outline" size="sm">{year - 1}</ButtonLink>
            <ButtonLink href={`/holidays?year=${year + 1}`} variant="outline" size="sm">{year + 1}</ButtonLink>
          </div>
        }
      />
      <HolidaysManager
        canWrite={canWrite}
        holidays={holidays.map((h) => ({
          id: h.id,
          name: h.name,
          date: h.date.toISOString(),
          type: h.type,
          description: h.description,
        }))}
      />
    </div>
  );
}
