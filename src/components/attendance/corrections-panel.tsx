"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, Check, X, ClipboardPen } from "lucide-react";
import { toast } from "sonner";
import { requestCorrectionAction, reviewCorrectionAction } from "@/app/(app)/attendance/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatClockTime, formatDisplayDate } from "@/lib/time";
import type { ActionState } from "@/types/action-state";

export type CorrectionRow = {
  id: string;
  date: string;
  employeeName: string;
  employeeCode: string;
  fieldChanged: string;
  oldValue: string | null;
  newValue: string;
  reason: string;
  status: string;
  reviewedBy: string | null;
  reviewNotes: string | null;
};

const FIELD_LABELS: Record<string, string> = { checkInAt: "Check in", checkOutAt: "Check out" };

export function CorrectionsPanel({ corrections, canReview }: { corrections: CorrectionRow[]; canReview: boolean }) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [, startTransition] = useTransition();

  function review(id: string, decision: "APPROVED" | "REJECTED") {
    startTransition(async () => {
      try {
        await reviewCorrectionAction(id, decision);
        toast.success(`Correction ${decision.toLowerCase()}.`);
      } catch {
        toast.error("Could not update this request. Please try again.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (next) setOpenCount((c) => c + 1);
          }}
        >
          <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> Request correction</Button>} />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Request an attendance correction</DialogTitle>
            </DialogHeader>
            <CorrectionForm key={openCount} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          {corrections.length === 0 ? (
            <EmptyState
              icon={ClipboardPen}
              title="No correction requests"
              description="If you forgot to check in or out, raise a request here and your manager will review it."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {canReview && <TableHead>Employee</TableHead>}
                  <TableHead>Date</TableHead>
                  <TableHead>Field</TableHead>
                  <TableHead>Current</TableHead>
                  <TableHead>Requested</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  {canReview && <TableHead className="w-24" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {corrections.map((c) => (
                  <TableRow key={c.id}>
                    {canReview && (
                      <TableCell>
                        <p className="font-medium">{c.employeeName}</p>
                        <p className="text-xs text-muted-foreground">{c.employeeCode}</p>
                      </TableCell>
                    )}
                    <TableCell className="tabular-nums">{formatDisplayDate(new Date(c.date))}</TableCell>
                    <TableCell>{FIELD_LABELS[c.fieldChanged] ?? c.fieldChanged}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {c.oldValue ? formatClockTime(new Date(c.oldValue)) : "—"}
                    </TableCell>
                    <TableCell className="font-medium tabular-nums">{formatClockTime(new Date(c.newValue))}</TableCell>
                    <TableCell className="max-w-56 truncate" title={c.reason}>{c.reason}</TableCell>
                    <TableCell>
                      <StatusBadge status={c.status} />
                      {c.reviewedBy && <p className="mt-1 text-xs text-muted-foreground">by {c.reviewedBy}</p>}
                    </TableCell>
                    {canReview && (
                      <TableCell>
                        {c.status === "PENDING" && (
                          <div className="flex gap-1">
                            <Button size="icon-sm" variant="outline" aria-label="Approve" onClick={() => review(c.id, "APPROVED")}>
                              <Check className="size-3.5" />
                            </Button>
                            <Button size="icon-sm" variant="destructive" aria-label="Reject" onClick={() => review(c.id, "REJECTED")}>
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    )}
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

function CorrectionForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(requestCorrectionAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Request submitted for review.</p>
        <DialogFooter>
          <Button onClick={onDone}>Done</Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
      <div className="space-y-2">
        <Label htmlFor="date">Date</Label>
        <Input id="date" name="date" type="date" max={new Date().toISOString().slice(0, 10)} required />
        {state?.fieldErrors?.date && <p className="text-sm text-destructive">{state.fieldErrors.date[0]}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="fieldChanged">What needs correcting?</Label>
        <select
          id="fieldChanged"
          name="fieldChanged"
          className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
        >
          <option value="checkInAt">Check-in time</option>
          <option value="checkOutAt">Check-out time</option>
        </select>
      </div>
      <div className="space-y-2">
        <Label htmlFor="time">Correct time</Label>
        <Input id="time" name="time" type="time" required />
        {state?.fieldErrors?.time && <p className="text-sm text-destructive">{state.fieldErrors.time[0]}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="reason">Reason</Label>
        <Textarea id="reason" name="reason" rows={3} required placeholder="e.g. Forgot to check in after a client meeting." />
        {state?.fieldErrors?.reason && <p className="text-sm text-destructive">{state.fieldErrors.reason[0]}</p>}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit request"}</Button>
      </DialogFooter>
    </form>
  );
}
