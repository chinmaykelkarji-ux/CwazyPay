"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, Check, X, CalendarCheck } from "lucide-react";
import { toast } from "sonner";
import { submitLeaveRequestAction, decideLeaveRequestAction, cancelLeaveRequestAction } from "@/app/(app)/leave/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDisplayDate } from "@/lib/time";
import type { ActionState } from "@/types/action-state";

export type LeaveRequestRow = {
  id: string;
  employeeName: string;
  employeeCode: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  unit: string;
  totalDays: number;
  reason: string;
  status: string;
  isMine: boolean;
};

export type LeaveTypeOption = { id: string; name: string; allowHalfDay: boolean };

export function LeaveRequestsPanel({
  requests,
  leaveTypes,
  canReview,
  showEmployeeColumn,
}: {
  requests: LeaveRequestRow[];
  leaveTypes: LeaveTypeOption[];
  canReview: boolean;
  showEmployeeColumn: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [, startTransition] = useTransition();

  function decide(id: string, decision: "APPROVE" | "REJECT") {
    startTransition(async () => {
      try {
        await decideLeaveRequestAction(id, decision);
        toast.success(decision === "APPROVE" ? "Leave approved." : "Leave rejected.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not update this request.");
      }
    });
  }

  function cancel(id: string) {
    startTransition(async () => {
      try {
        await cancelLeaveRequestAction(id);
        toast.success("Request cancelled.");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not cancel this request.");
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
          <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> Apply for leave</Button>} />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Apply for leave</DialogTitle>
            </DialogHeader>
            <LeaveRequestForm key={openCount} leaveTypes={leaveTypes} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          {requests.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No leave requests" description="Leave requests will appear here once submitted." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {showEmployeeColumn && <TableHead>Employee</TableHead>}
                  <TableHead>Type</TableHead>
                  <TableHead>Dates</TableHead>
                  <TableHead>Days</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="w-28" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {requests.map((r) => {
                  const isPending = r.status === "PENDING_MANAGER" || r.status === "PENDING_HR";
                  return (
                    <TableRow key={r.id}>
                      {showEmployeeColumn && (
                        <TableCell>
                          <p className="font-medium">{r.employeeName}</p>
                          <p className="text-xs text-muted-foreground">{r.employeeCode}</p>
                        </TableCell>
                      )}
                      <TableCell>{r.leaveTypeName}</TableCell>
                      <TableCell className="tabular-nums">
                        {formatDisplayDate(new Date(r.startDate))}
                        {r.startDate !== r.endDate && ` – ${formatDisplayDate(new Date(r.endDate))}`}
                        {r.unit !== "FULL_DAY" && <span className="ml-1 text-xs text-muted-foreground">(half day)</span>}
                      </TableCell>
                      <TableCell className="tabular-nums">{r.totalDays}</TableCell>
                      <TableCell className="max-w-48 truncate" title={r.reason}>{r.reason}</TableCell>
                      <TableCell><StatusBadge status={r.status} /></TableCell>
                      <TableCell>
                        {isPending && canReview && !r.isMine && (
                          <div className="flex gap-1">
                            <Button size="icon-sm" variant="outline" aria-label="Approve" onClick={() => decide(r.id, "APPROVE")}>
                              <Check className="size-3.5" />
                            </Button>
                            <Button size="icon-sm" variant="destructive" aria-label="Reject" onClick={() => decide(r.id, "REJECT")}>
                              <X className="size-3.5" />
                            </Button>
                          </div>
                        )}
                        {isPending && r.isMine && (
                          <Button size="sm" variant="ghost" onClick={() => cancel(r.id)}>Cancel</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function LeaveRequestForm({ leaveTypes, onDone }: { leaveTypes: LeaveTypeOption[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(submitLeaveRequestAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Leave request submitted for approval.</p>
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
        <Label htmlFor="leaveTypeId">Leave type</Label>
        <select id="leaveTypeId" name="leaveTypeId" required className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
          {leaveTypes.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="startDate">From</Label>
          <Input id="startDate" name="startDate" type="date" required />
          {state?.fieldErrors?.startDate && <p className="text-sm text-destructive">{state.fieldErrors.startDate[0]}</p>}
        </div>
        <div className="space-y-2">
          <Label htmlFor="endDate">To</Label>
          <Input id="endDate" name="endDate" type="date" required />
          {state?.fieldErrors?.endDate && <p className="text-sm text-destructive">{state.fieldErrors.endDate[0]}</p>}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="unit">Duration</Label>
        <select id="unit" name="unit" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
          <option value="FULL_DAY">Full day(s)</option>
          <option value="HALF_DAY_FIRST">Half day — first half</option>
          <option value="HALF_DAY_SECOND">Half day — second half</option>
        </select>
        {state?.fieldErrors?.unit && <p className="text-sm text-destructive">{state.fieldErrors.unit[0]}</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="reason">Reason</Label>
        <Textarea id="reason" name="reason" rows={3} required />
        {state?.fieldErrors?.reason && <p className="text-sm text-destructive">{state.fieldErrors.reason[0]}</p>}
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Submitting…" : "Submit request"}</Button>
      </DialogFooter>
    </form>
  );
}
