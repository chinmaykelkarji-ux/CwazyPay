"use client";

import { useActionState, useState } from "react";
import { Plus } from "lucide-react";
import { createPayrollRunAction } from "@/app/(app)/payroll/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import type { ActionState } from "@/types/action-state";

export function NewPayrollRunForm({
  defaultMonth,
  defaultYear,
  months,
  existingPeriods,
}: {
  defaultMonth: number;
  defaultYear: number;
  months: string[];
  existingPeriods: string[];
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createPayrollRunAction, null);
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);

  const alreadyExists = existingPeriods.includes(`${year}-${month}`);
  const years = [defaultYear - 1, defaultYear, defaultYear + 1];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> New payroll run</Button>} />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Start a payroll run</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="space-y-4">
          {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="periodMonth">Month</Label>
              <select
                id="periodMonth"
                name="periodMonth"
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {months.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="periodYear">Year</Label>
              <select
                id="periodYear"
                name="periodYear"
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                {years.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          </div>
          {alreadyExists && (
            <p className="rounded-md bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
              A payroll run already exists for this period.
            </p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={pending || alreadyExists}>
              {pending ? "Creating…" : "Create run"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
