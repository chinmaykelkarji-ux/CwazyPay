"use client";

import { useActionState, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createDepartmentAction, deleteDepartmentAction } from "@/app/(app)/departments/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import type { ActionState } from "@/types/action-state";

type Department = {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  _count: { employees: number };
};

export function DepartmentManager({ departments }: { departments: Department[] }) {
  const [open, setOpen] = useState(false);
  // Remounting the dialog body on each open (via key) gives every open a
  // fresh useActionState — no stale "created" message left over, and no
  // need to reset state via an effect.
  const [openCount, setOpenCount] = useState(0);
  const [, startTransition] = useTransition();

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
          <DialogTrigger
            render={
              <Button size="sm">
                <Plus className="size-4" /> Add department
              </Button>
            }
          />
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add department</DialogTitle>
            </DialogHeader>
            <AddDepartmentForm key={openCount} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Employees</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {departments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    No departments yet.
                  </TableCell>
                </TableRow>
              )}
              {departments.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="font-medium">{d.name}</TableCell>
                  <TableCell className="text-muted-foreground">{d.code ?? "—"}</TableCell>
                  <TableCell>{d._count.employees}</TableCell>
                  <TableCell>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${d.name}`}
                      onClick={() => startTransition(() => deleteDepartmentAction(d.id))}
                    >
                      <Trash2 className="size-4 text-muted-foreground" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function AddDepartmentForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createDepartmentAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Department created.</p>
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
        <Label htmlFor="name">Name</Label>
        <Input id="name" name="name" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="code">Code (optional)</Label>
        <Input id="code" name="code" placeholder="e.g. ENG" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea id="description" name="description" rows={2} />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
