import { cn } from "@/lib/utils";

const TONES = {
  neutral: "bg-muted text-muted-foreground ring-border",
  positive: "bg-emerald-500/10 text-emerald-700 ring-emerald-600/20 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-700 ring-amber-600/20 dark:text-amber-400",
  critical: "bg-destructive/10 text-destructive ring-destructive/20",
  info: "bg-sky-500/10 text-sky-700 ring-sky-600/20 dark:text-sky-400",
  accent: "bg-violet-500/10 text-violet-700 ring-violet-600/20 dark:text-violet-400",
} as const;

export type StatusTone = keyof typeof TONES;

/** Maps every domain status enum used in the app to a consistent visual tone. */
export const STATUS_TONES: Record<string, StatusTone> = {
  // Attendance
  PRESENT: "positive",
  ABSENT: "critical",
  HALF_DAY: "warning",
  LATE: "warning",
  ON_LEAVE: "info",
  HOLIDAY: "accent",
  WEEKLY_OFF: "neutral",
  // Employment
  ACTIVE: "positive",
  NOTICE_PERIOD: "warning",
  INACTIVE: "neutral",
  TERMINATED: "critical",
  // Requests
  PENDING: "warning",
  PENDING_MANAGER: "warning",
  PENDING_HR: "warning",
  APPROVED: "positive",
  REJECTED: "critical",
  CANCELLED: "neutral",
  // Payroll
  DRAFT: "neutral",
  CALCULATING: "info",
  REVIEW: "warning",
  LOCKED: "info",
  PAID: "positive",
};

export function formatStatusLabel(status: string) {
  return status
    .split("_")
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(" ");
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  const tone = STATUS_TONES[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
        TONES[tone],
        className,
      )}
    >
      {formatStatusLabel(status)}
    </span>
  );
}
