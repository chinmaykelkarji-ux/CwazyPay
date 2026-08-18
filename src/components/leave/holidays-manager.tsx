"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, Trash2, Gift } from "lucide-react";
import { toast } from "sonner";
import { createHolidayAction, deleteHolidayAction } from "@/app/(app)/leave/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDisplayDate } from "@/lib/time";
import type { ActionState } from "@/types/action-state";

export type HolidayRow = {
  id: string;
  name: string;
  date: string;
  type: string;
  description: string | null;
};

const TYPE_LABELS: Record<string, string> = {
  COMPANY: "Company",
  OPTIONAL: "Optional",
  REGIONAL: "Regional",
};

const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });

export function HolidaysManager({ holidays, canWrite }: { holidays: HolidayRow[]; canWrite: boolean }) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);
  const [, startTransition] = useTransition();

  function remove(id: string) {
    startTransition(async () => {
      try {
        await deleteHolidayAction(id);
        toast.success("Holiday removed.");
      } catch {
        toast.error("Could not remove this holiday.");
      }
    });
  }

  const today = new Date();

  return (
    <div className="space-y-4">
      {canWrite && (
        <div className="flex justify-end">
          <Dialog
            open={open}
            onOpenChange={(next) => {
              setOpen(next);
              if (next) setOpenCount((c) => c + 1);
            }}
          >
            <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> Add holiday</Button>} />
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add holiday</DialogTitle>
              </DialogHeader>
              <HolidayForm key={openCount} onDone={() => setOpen(false)} />
            </DialogContent>
          </Dialog>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          {holidays.length === 0 ? (
            <EmptyState icon={Gift} title="No holidays yet" description="Add your company's holiday calendar for the year." />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Holiday</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Day</TableHead>
                  <TableHead>Type</TableHead>
                  {canWrite && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {holidays.map((h) => {
                  const date = new Date(h.date);
                  const isPast = date < today;
                  return (
                    <TableRow key={h.id} className={isPast ? "opacity-55" : undefined}>
                      <TableCell>
                        <p className="font-medium">{h.name}</p>
                        {h.description && <p className="text-xs text-muted-foreground">{h.description}</p>}
                      </TableCell>
                      <TableCell className="tabular-nums">{formatDisplayDate(date)}</TableCell>
                      <TableCell className="text-muted-foreground">{WEEKDAY.format(date)}</TableCell>
                      <TableCell>{TYPE_LABELS[h.type] ?? h.type}</TableCell>
                      {canWrite && (
                        <TableCell>
                          <Button variant="ghost" size="icon" aria-label={`Delete ${h.name}`} onClick={() => remove(h.id)}>
                            <Trash2 className="size-4 text-muted-foreground" />
                          </Button>
                        </TableCell>
                      )}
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

function HolidayForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createHolidayAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Holiday added.</p>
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
        <Label htmlFor="name">Holiday name</Label>
        <Input id="name" name="name" required placeholder="e.g. Independence Day" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="date">Date</Label>
          <Input id="date" name="date" type="date" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="type">Type</Label>
          <select id="type" name="type" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs">
            <option value="COMPANY">Company</option>
            <option value="OPTIONAL">Optional</option>
            <option value="REGIONAL">Regional</option>
          </select>
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea id="description" name="description" rows={2} />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </DialogFooter>
    </form>
  );
}
