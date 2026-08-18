import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type LeaveBalance = {
  leaveTypeId: string;
  name: string;
  code: string;
  isPaid: boolean;
  allocated: number;
  carried: number;
  used: number;
  pending: number;
  available: number;
};

export function LeaveBalanceCards({ balances }: { balances: LeaveBalance[] }) {
  if (balances.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          No leave types configured yet.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {balances.map((b) => {
        const total = b.allocated + b.carried;
        const usedPct = total > 0 ? Math.min(100, ((b.used + b.pending) / total) * 100) : 0;
        return (
          <div key={b.leaveTypeId} className="rounded-xl border bg-card p-4 shadow-xs">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-sm font-medium">{b.name}</p>
              {!b.isPaid && <span className="shrink-0 text-[10px] font-medium text-muted-foreground uppercase">Unpaid</span>}
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {b.available}
              <span className="ml-1 text-sm font-normal text-muted-foreground">/ {total} days</span>
            </p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", usedPct > 85 ? "bg-destructive" : "bg-primary")}
                style={{ width: `${usedPct}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {b.used} used{b.pending > 0 ? ` · ${b.pending} pending` : ""}
            </p>
          </div>
        );
      })}
    </div>
  );
}
