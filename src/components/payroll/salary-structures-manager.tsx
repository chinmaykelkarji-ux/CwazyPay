"use client";

import { useActionState, useState } from "react";
import { Plus, Banknote, UserPlus } from "lucide-react";
import {
  createSalaryComponentAction,
  createSalaryStructureAction,
  assignSalaryAction,
} from "@/app/(app)/payroll/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatCurrency } from "@/lib/money";
import type { ActionState } from "@/types/action-state";

export type ComponentRow = {
  id: string;
  name: string;
  code: string;
  type: string;
  calcType: string;
  percentageOf: string | null;
  isTaxable: boolean;
};

export type StructureRow = {
  id: string;
  name: string;
  description: string | null;
  assignmentCount: number;
  lines: { code: string; name: string; type: string; amount: number | null; percentage: number | null }[];
};

export type EmployeeOption = { id: string; label: string; currentCtc: number | null; currentStructure: string | null };

export function SalaryStructuresManager({
  components,
  structures,
  employees,
  currency,
}: {
  components: ComponentRow[];
  structures: StructureRow[];
  employees: EmployeeOption[];
  currency: string;
}) {
  return (
    <Tabs defaultValue="structures">
      <TabsList>
        <TabsTrigger value="structures">Structures ({structures.length})</TabsTrigger>
        <TabsTrigger value="components">Components ({components.length})</TabsTrigger>
        <TabsTrigger value="assignments">Assign salary</TabsTrigger>
      </TabsList>

      <TabsContent value="structures" className="space-y-4 pt-4">
        <StructuresTab components={components} structures={structures} currency={currency} />
      </TabsContent>
      <TabsContent value="components" className="space-y-4 pt-4">
        <ComponentsTab components={components} />
      </TabsContent>
      <TabsContent value="assignments" className="space-y-4 pt-4">
        <AssignmentsTab structures={structures} employees={employees} currency={currency} />
      </TabsContent>
    </Tabs>
  );
}

function StructuresTab({ components, structures, currency }: { components: ComponentRow[]; structures: StructureRow[]; currency: string }) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);

  return (
    <>
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={(n) => { setOpen(n); if (n) setOpenCount((c) => c + 1); }}>
          <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> New structure</Button>} />
          <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>Create salary structure</DialogTitle>
            </DialogHeader>
            <StructureForm key={openCount} components={components} onDone={() => setOpen(false)} />
          </DialogContent>
        </Dialog>
      </div>

      {structures.length === 0 ? (
        <Card>
          <EmptyState icon={Banknote} title="No salary structures" description="Create a structure, then assign it to employees." />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {structures.map((s) => {
            const monthlyGross = s.lines.filter((l) => l.type === "EARNING").reduce((sum, l) => sum + (l.amount ?? 0), 0);
            return (
              <Card key={s.id}>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">{s.name}</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {s.assignmentCount} employee{s.assignmentCount === 1 ? "" : "s"} assigned
                  </p>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-1.5 text-sm">
                    {s.lines.map((l) => (
                      <li key={l.code} className="flex justify-between gap-3">
                        <span className={l.type === "DEDUCTION" ? "text-muted-foreground" : ""}>
                          {l.name}
                          {l.type === "DEDUCTION" && " (deduction)"}
                        </span>
                        <span className="tabular-nums">
                          {l.percentage ? `${l.percentage}%` : formatCurrency(l.amount ?? 0, currency)}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {monthlyGross > 0 && (
                    <p className="mt-3 border-t pt-3 text-sm font-medium">
                      Fixed monthly earnings: <span className="tabular-nums">{formatCurrency(monthlyGross, currency)}</span>
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

function StructureForm({ components, onDone }: { components: ComponentRow[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createSalaryStructureAction, null);

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Salary structure created.</p>
        <DialogFooter><Button onClick={onDone}>Done</Button></DialogFooter>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
      <div className="space-y-2">
        <Label htmlFor="name">Structure name</Label>
        <Input id="name" name="name" required placeholder="e.g. Engineering — Mid level" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Description (optional)</Label>
        <Textarea id="description" name="description" rows={2} />
      </div>

      <div className="space-y-2">
        <Label>Components</Label>
        <p className="text-xs text-muted-foreground">
          Enter a monthly amount for fixed components, or a percentage for percentage-based ones. Leave blank to exclude.
        </p>
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Component</TableHead>
                <TableHead>Type</TableHead>
                <TableHead className="w-40">Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {components.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <input type="hidden" name="componentId" value={c.id} />
                    <p className="font-medium">{c.name}</p>
                    <p className="text-xs text-muted-foreground">{c.code}</p>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {c.type === "EARNING" ? "Earning" : "Deduction"}
                    {c.calcType === "PERCENTAGE" && ` · % of ${c.percentageOf}`}
                  </TableCell>
                  <TableCell>
                    {c.calcType === "PERCENTAGE" ? (
                      <Input name={`percentage_${c.id}`} type="number" step="0.01" min={0} max={100} placeholder="%" />
                    ) : (
                      <Input name={`amount_${c.id}`} type="number" step="0.01" min={0} placeholder="0.00" />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Create structure"}</Button>
      </DialogFooter>
    </form>
  );
}

function ComponentsTab({ components }: { components: ComponentRow[] }) {
  const [open, setOpen] = useState(false);
  const [openCount, setOpenCount] = useState(0);

  return (
    <>
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={(n) => { setOpen(n); if (n) setOpenCount((c) => c + 1); }}>
          <DialogTrigger render={<Button size="sm"><Plus className="size-4" /> Add component</Button>} />
          <DialogContent>
            <DialogHeader><DialogTitle>Add salary component</DialogTitle></DialogHeader>
            <ComponentForm key={openCount} onDone={() => setOpen(false)} />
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
                <TableHead>Type</TableHead>
                <TableHead>Calculation</TableHead>
                <TableHead>Taxable</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {components.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">{c.name}</TableCell>
                  <TableCell className="text-muted-foreground">{c.code}</TableCell>
                  <TableCell>{c.type === "EARNING" ? "Earning" : "Deduction"}</TableCell>
                  <TableCell>{c.calcType === "PERCENTAGE" ? `% of ${c.percentageOf}` : "Fixed"}</TableCell>
                  <TableCell>{c.isTaxable ? "Yes" : "No"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}

function ComponentForm({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(createSalaryComponentAction, null);
  const [calcType, setCalcType] = useState("FIXED");

  if (state?.success) {
    return (
      <div className="space-y-4">
        <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Component created.</p>
        <DialogFooter><Button onClick={onDone}>Done</Button></DialogFooter>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="name">Name</Label>
          <Input id="name" name="name" required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">Code</Label>
          <Input id="code" name="code" required placeholder="e.g. BONUS" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="type">Type</Label>
          <select id="type" name="type" className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
            <option value="EARNING">Earning</option>
            <option value="DEDUCTION">Deduction</option>
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="calcType">Calculation</Label>
          <select
            id="calcType"
            name="calcType"
            value={calcType}
            onChange={(e) => setCalcType(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
          >
            <option value="FIXED">Fixed amount</option>
            <option value="PERCENTAGE">Percentage of another component</option>
          </select>
        </div>
      </div>
      {calcType === "PERCENTAGE" && (
        <div className="space-y-2">
          <Label htmlFor="percentageOf">Percentage of (component code)</Label>
          <Input id="percentageOf" name="percentageOf" placeholder="e.g. BASIC" />
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <Checkbox name="isTaxable" defaultChecked /> Taxable
      </label>
      <DialogFooter>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save"}</Button>
      </DialogFooter>
    </form>
  );
}

function AssignmentsTab({ structures, employees, currency }: { structures: StructureRow[]; employees: EmployeeOption[]; currency: string }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(assignSalaryAction, null);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle className="text-base">Assign a salary structure</CardTitle></CardHeader>
        <CardContent>
          <form action={formAction} className="space-y-4">
            {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
            {state?.success && <p className="rounded-md bg-primary/10 px-3 py-2 text-sm">Salary assigned. Previous salary history was preserved.</p>}
            <div className="space-y-2">
              <Label htmlFor="employeeId">Employee</Label>
              <select id="employeeId" name="employeeId" required className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.label}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="salaryStructureId">Salary structure</Label>
              <select id="salaryStructureId" name="salaryStructureId" required className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm">
                {structures.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="annualCtc">Annual CTC</Label>
              <Input id="annualCtc" name="annualCtc" type="number" step="0.01" min={0} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="effectiveFrom">Effective from</Label>
              <Input id="effectiveFrom" name="effectiveFrom" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
              <p className="text-xs text-muted-foreground">
                Existing salary history is never overwritten — the previous record is closed the day before this date.
              </p>
            </div>
            <Button type="submit" disabled={pending || structures.length === 0}>
              <UserPlus className="size-4" /> {pending ? "Assigning…" : "Assign salary"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Current assignments</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Structure</TableHead>
                <TableHead>Annual CTC</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {employees.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="font-medium">{e.label}</TableCell>
                  <TableCell className="text-muted-foreground">{e.currentStructure ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">
                    {e.currentCtc !== null ? formatCurrency(e.currentCtc, currency) : "—"}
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
