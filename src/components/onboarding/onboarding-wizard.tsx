"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import {
  saveCompanyDetailsAction,
  saveAttendanceConfigAction,
  saveLeavePolicyAction,
  savePayrollConfigAction,
  skipOnboardingAction,
} from "@/app/onboarding/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionState } from "@/types/action-state";
import type { AttendanceConfig, Company, PayrollConfig } from "@prisma/client";

type CompanyWithConfig = Company & {
  attendanceConfig: AttendanceConfig | null;
  payrollConfig: PayrollConfig | null;
};

const STEPS = ["Company details", "Attendance", "Leave policy", "Payroll"] as const;
const WEEKDAYS = [
  { value: 0, label: "Sun" },
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
];

export function OnboardingWizard({ company, startStep }: { company: CompanyWithConfig; startStep: number }) {
  const [step, setStep] = useState(Math.min(startStep, STEPS.length - 1));
  const [, startTransition] = useTransition();

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm font-medium text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </p>
        <div className="flex gap-2">
          {STEPS.map((label, i) => (
            <div key={label} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
          ))}
        </div>
      </div>

      {step === 0 && <CompanyDetailsStep company={company} onDone={() => setStep(1)} />}
      {step === 1 && <AttendanceStep config={company.attendanceConfig} onDone={() => setStep(2)} />}
      {step === 2 && <LeavePolicyStep onDone={() => setStep(3)} />}
      {step === 3 && <PayrollStep config={company.payrollConfig} />}

      <div className="text-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => startTransition(() => skipOnboardingAction())}
        >
          Skip setup — I&apos;ll configure this later
        </Button>
      </div>
    </div>
  );
}

const COUNTRIES = [
  { code: "IN", label: "India" },
  { code: "US", label: "United States" },
  { code: "GB", label: "United Kingdom" },
  { code: "AE", label: "United Arab Emirates" },
  { code: "SG", label: "Singapore" },
];
const CURRENCIES = ["INR", "USD", "GBP", "AED", "SGD"];

function CompanyDetailsStep({ company, onDone }: { company: Company; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveCompanyDetailsAction, null);

  useEffect(() => {
    if (state?.success === "step-1-done") onDone();
  }, [state, onDone]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Company details</CardTitle>
        <CardDescription>Tell us a bit about your organization.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 space-y-2">
              <Label htmlFor="name">Company name</Label>
              <Input id="name" name="name" defaultValue={company.name} required />
            </div>
            <div className="col-span-2 space-y-2">
              <Label htmlFor="legalName">Legal name (optional)</Label>
              <Input id="legalName" name="legalName" defaultValue={company.legalName ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="industry">Industry</Label>
              <Input id="industry" name="industry" defaultValue={company.industry ?? ""} placeholder="e.g. Software" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="companySize">Company size</Label>
              <Input id="companySize" name="companySize" defaultValue={company.companySize ?? ""} placeholder="e.g. 11-50" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="country">Country</Label>
              <select
                id="country"
                name="country"
                defaultValue={company.country}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="state">State / region</Label>
              <Input id="state" name="state" defaultValue={company.state ?? ""} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="timezone">Timezone</Label>
              <Input id="timezone" name="timezone" defaultValue={company.timezone} placeholder="Asia/Kolkata" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="currency">Currency</Label>
              <select
                id="currency"
                name="currency"
                defaultValue={company.currency}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Saving…" : "Continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function AttendanceStep({ config, onDone }: { config: AttendanceConfig | null; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveAttendanceConfigAction, null);
  const [weeklyOff, setWeeklyOff] = useState<number[]>(config?.weeklyOffDays ?? [0, 6]);

  useEffect(() => {
    if (state?.success === "step-2-done") onDone();
  }, [state, onDone]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Working hours & attendance</CardTitle>
        <CardDescription>Define your standard work week — used to compute attendance and payroll.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          <div className="space-y-2">
            <Label>Weekly off days</Label>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((d) => (
                <label key={d.value} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={weeklyOff.includes(d.value)}
                    onCheckedChange={(checked) =>
                      setWeeklyOff((prev) => (checked ? [...prev, d.value] : prev.filter((v) => v !== d.value)))
                    }
                  />
                  {d.label}
                </label>
              ))}
            </div>
            {weeklyOff.map((v) => (
              <input key={v} type="hidden" name="weeklyOffDays" value={v} />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="workStartTime">Work start time</Label>
              <Input id="workStartTime" name="workStartTime" type="time" defaultValue={config?.workStartTime ?? "09:30"} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="workEndTime">Work end time</Label>
              <Input id="workEndTime" name="workEndTime" type="time" defaultValue={config?.workEndTime ?? "18:30"} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="standardWorkHours">Standard work hours / day</Label>
              <Input
                id="standardWorkHours"
                name="standardWorkHours"
                type="number"
                step="0.5"
                defaultValue={config ? Number(config.standardWorkHours) : 8}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="halfDayThresholdHours">Half-day threshold (hours)</Label>
              <Input
                id="halfDayThresholdHours"
                name="halfDayThresholdHours"
                type="number"
                step="0.5"
                defaultValue={config ? Number(config.halfDayThresholdHours) : 4}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="lateGraceMinutes">Late grace period (minutes)</Label>
              <Input id="lateGraceMinutes" name="lateGraceMinutes" type="number" defaultValue={config?.lateGraceMinutes ?? 10} required />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Saving…" : "Continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function LeavePolicyStep({ onDone }: { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(saveLeavePolicyAction, null);

  useEffect(() => {
    if (state?.success === "step-3-done") onDone();
  }, [state, onDone]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Leave policy</CardTitle>
        <CardDescription>Annual allocation for your starter leave types — you can add more or change these later.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          <div className="grid grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label htmlFor="casualLeaveDays">Casual leave (days/yr)</Label>
              <Input id="casualLeaveDays" name="casualLeaveDays" type="number" step="0.5" defaultValue={12} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sickLeaveDays">Sick leave (days/yr)</Label>
              <Input id="sickLeaveDays" name="sickLeaveDays" type="number" step="0.5" defaultValue={8} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="earnedLeaveDays">Earned leave (days/yr)</Label>
              <Input id="earnedLeaveDays" name="earnedLeaveDays" type="number" step="0.5" defaultValue={15} required />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Unpaid leave is also created automatically, with no annual cap.</p>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Saving…" : "Continue"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

function PayrollStep({ config }: { config: PayrollConfig | null }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(savePayrollConfigAction, null);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Payroll configuration</CardTitle>
        <CardDescription>When payroll runs and how your financial year is defined.</CardDescription>
      </CardHeader>
      <CardContent>
        <form action={formAction} className="space-y-4">
          {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="payDay">Pay day (day of month)</Label>
              <Input id="payDay" name="payDay" type="number" min={1} max={28} defaultValue={config?.payDay ?? 1} required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="financialYearStartMonth">Financial year starts</Label>
              <select
                id="financialYearStartMonth"
                name="financialYearStartMonth"
                defaultValue={config?.financialYearStartMonth ?? 4}
                className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
              >
                <option value={1}>January</option>
                <option value={4}>April</option>
                <option value={7}>July</option>
                <option value={10}>October</option>
              </select>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Finishing…" : "Finish setup"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
