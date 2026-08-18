import { cn } from "@/lib/utils";
import { formatClockTime, minutesToHoursLabel } from "@/lib/time";

export type CalendarDay = {
  date: Date;
  status: string | null;
  isLate: boolean;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  workedMinutes: number | null;
  holidayName?: string;
  leaveTypeName?: string;
};

const STATUS_STYLES: Record<string, string> = {
  PRESENT: "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/25",
  HALF_DAY: "bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/25",
  ABSENT: "bg-destructive/10 text-destructive border-destructive/20",
  ON_LEAVE: "bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/25",
  HOLIDAY: "bg-violet-500/12 text-violet-800 dark:text-violet-300 border-violet-500/25",
  WEEKLY_OFF: "bg-muted/60 text-muted-foreground border-border",
};

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function AttendanceCalendar({ days }: { days: CalendarDay[] }) {
  if (days.length === 0) return null;

  // Pad the first week so the 1st lands under the correct weekday column.
  const leadingBlanks = days[0].date.getUTCDay();

  return (
    <div>
      <div className="mb-2 grid grid-cols-7 gap-1.5">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="px-1 py-1 text-center text-xs font-medium text-muted-foreground">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: leadingBlanks }).map((_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {days.map((day) => {
          const label = day.holidayName ?? day.leaveTypeName;
          return (
            <div
              key={day.date.toISOString()}
              className={cn(
                "min-h-20 rounded-lg border p-1.5 transition-colors",
                day.status ? (STATUS_STYLES[day.status] ?? "bg-card border-border") : "bg-card border-dashed border-border",
              )}
              title={label}
            >
              <div className="flex items-start justify-between">
                <span className="text-xs font-semibold tabular-nums">{day.date.getUTCDate()}</span>
                {day.isLate && <span className="rounded bg-amber-500/25 px-1 text-[10px] font-medium">Late</span>}
              </div>
              {day.checkInAt && (
                <p className="mt-1 text-[10px] leading-tight tabular-nums opacity-80">
                  {formatClockTime(day.checkInAt)}
                  {day.checkOutAt ? ` – ${formatClockTime(day.checkOutAt)}` : ""}
                </p>
              )}
              {day.workedMinutes ? (
                <p className="text-[10px] font-medium tabular-nums">{minutesToHoursLabel(day.workedMinutes)}</p>
              ) : null}
              {label && !day.checkInAt && <p className="mt-1 line-clamp-2 text-[10px] leading-tight opacity-80">{label}</p>}
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
        {Object.entries({
          PRESENT: "Present",
          HALF_DAY: "Half day",
          ABSENT: "Absent",
          ON_LEAVE: "On leave",
          HOLIDAY: "Holiday",
          WEEKLY_OFF: "Weekly off",
        }).map(([status, label]) => (
          <div key={status} className="flex items-center gap-1.5">
            <span className={cn("size-3 rounded border", STATUS_STYLES[status])} />
            <span className="text-xs text-muted-foreground">{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
