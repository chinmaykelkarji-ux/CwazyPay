"use client";

import { useState, useTransition } from "react";
import { LogIn, LogOut, Clock } from "lucide-react";
import { toast } from "sonner";
import { checkInAction, checkOutAction } from "@/app/(app)/attendance/actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatClockTime, minutesToHoursLabel } from "@/lib/time";

export function CheckInCard({
  checkInAt,
  checkOutAt,
  workedMinutes,
  status,
}: {
  checkInAt: string | null;
  checkOutAt: string | null;
  workedMinutes: number | null;
  status: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [optimisticDone, setOptimisticDone] = useState(false);

  function run(action: () => Promise<{ error?: string; success?: string } | null>, successMessage: string) {
    startTransition(async () => {
      const result = await action();
      if (result?.error) {
        toast.error(result.error);
      } else {
        setOptimisticDone(true);
        toast.success(successMessage);
      }
    });
  }

  const hasCheckedIn = Boolean(checkInAt);
  const hasCheckedOut = Boolean(checkOutAt);

  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-wrap items-center gap-8">
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Check in</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatClockTime(checkInAt ? new Date(checkInAt) : null)}</p>
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Check out</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{formatClockTime(checkOutAt ? new Date(checkOutAt) : null)}</p>
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Total hours</p>
              <p className="mt-1 flex items-center gap-1.5 text-2xl font-semibold tabular-nums">
                <Clock className="size-4 text-muted-foreground" />
                {workedMinutes ? minutesToHoursLabel(workedMinutes) : "—"}
              </p>
            </div>
            {status && (
              <div>
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Status</p>
                <div className="mt-2">
                  <StatusBadge status={status} />
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            {!hasCheckedIn && (
              <Button size="lg" disabled={pending || optimisticDone} onClick={() => run(checkInAction, "Checked in. Have a good day.")}>
                <LogIn className="size-4" /> {pending ? "Checking in…" : "Check in"}
              </Button>
            )}
            {hasCheckedIn && !hasCheckedOut && (
              <Button
                size="lg"
                variant="outline"
                disabled={pending || optimisticDone}
                onClick={() => run(checkOutAction, "Checked out. See you tomorrow.")}
              >
                <LogOut className="size-4" /> {pending ? "Checking out…" : "Check out"}
              </Button>
            )}
            {hasCheckedIn && hasCheckedOut && <p className="text-sm text-muted-foreground">Your day is complete.</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
