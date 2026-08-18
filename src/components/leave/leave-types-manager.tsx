"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, Trash2, Settings } from "lucide-react";
import { toast } from "sonner";
import { createLeaveTypeAction, deleteLeaveTypeAction } from "@/app/(app)/leave/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ActionState } from "@/types/action-state";

export type LeaveTypeRow = {
  id: string;
  name: string;
  code: string;
  annualAllocationDays: number;
  isPaid: boolean;
  allowHalfDay: boolean;
  carryForwardEnabled: boolean;
  requiresHrApproval: boolean;
};

export function LeaveTypesManager({ leaveTypes }: { leaveTypes: LeaveTypeRow[] }) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [, startTransition] = useTransition();

  function remove(id: string) {
    startTransition(async () => {
      try {
        await deleteLeaveTypeAction(id);
        toast.success("Leave type removed.");
      } catch {
        toast.error("Could not remove this leave type.");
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
          <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> Add leave type</Button>} />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add leave type</DialogTitle>
            </DialogHeader>
            <LeaveTypeForm key={openCount} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          {leaveTypes.length === 0 ? (
            <EmptyState icon={Settings} title="No leave types" description="Add the leave types your company offers." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Days / year</TableHead>
                  <TableHead>Paid</TableHead>
                  <TableHead>Half day</TableHead>
                  <TableHead>Carry forward</TableHead>
                  <TableHead>HR approval</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {leaveTypes.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">{t.name}</TableCell>
                    <TableCell className="text-muted-foreground">{t.code}</TableCell>
                    <TableCell className="tabular-nums">{t.annualAllocationDays}</TableCell>
                    <TableCell>{t.isPaid ? "Yes" : "No"}</TableCell>
                    <TableCell>{t.allowHalfDay ? "Yes" : "No"}</TableCell>
                    <TableCell>{t.carryForwardEnabled ? "Yes" : "No"}</TableCell>
                    <TableCell>{t.requiresHrApproval ? "Required" : "Manager only"}</TableCell>
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={`Delete ${t.name}`} onClick={() => remove(t.id)}>
                        <Trash2 className="size-4 text-muted-foreground" />
                      </Button>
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

function LeaveTypeForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createLeaveTypeAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Leave type created.</p>
        <DialogFooter>
          <Button onClick={onDone}>Done</Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" required placeholder="e.g. Maternity Leave" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">Code</Label>
          <Input id="code" name="code" required placeholder="e.g. ML" maxLength={10} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="annualAllocationDays">Days per year</Label>
          <Input id="annualAllocationDays" name="annualAllocationDays" type="number" step="0.5" min={0} defaultValue={0} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="maxCarryForwardDays">Max carry forward</Label>
          <Input id="maxCarryForwardDays" name="maxCarryForwardDays" type="number" step="0.5" min={0} defaultValue={0} />
        </div>
      </div>
      <div className="space-y-2.5">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="isPaid" defaultChecked /> Paid leave
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="allowHalfDay" defaultChecked /> Allow half days
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="carryForwardEnabled" /> Allow carry forward
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="requiresHrApproval" /> Requires HR approval after manager
        </label>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </DialogFooter>
    </form>
  );
}
