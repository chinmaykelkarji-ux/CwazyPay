"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ActionState } from "@/types/action-state";

type Option = { id: string; label: string };

type EmployeeDefaults = {
  firstName?: string;
  lastName?: string;
  personalEmail?: string | null;
  workEmail?: string | null;
  phone?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  joiningDate?: string;
  employmentStatus?: string;
  employmentType?: string;
  departmentId?: string | null;
  designationId?: string | null;
  workLocationId?: string | null;
  managerId?: string | null;
  bankAccountName?: string | null;
  bankAccountNumber?: string | null;
  bankIfsc?: string | null;
  bankName?: string | null;
  panNumber?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelation?: string | null;
  addressLine1?: string | null;
  addressLine2?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
  country?: string | null;
};

function toDateInputValue(value?: string | null) {
  if (!value) return "";
  return value.slice(0, 10);
}

export function EmployeeForm({
  action,
  defaults,
  departments,
  designations,
  workLocations,
  managers,
  submitLabel,
  showInviteOption,
  canSeeSensitive,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  defaults?: EmployeeDefaults;
  departments: Option[];
  designations: Option[];
  workLocations: Option[];
  managers: Option[];
  submitLabel: string;
  showInviteOption: boolean;
  canSeeSensitive: boolean;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, null);

  return (
    <form action={formAction} className="space-y-6">
      {state?.error && <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Basic details</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="First name" name="firstName" defaultValue={defaults?.firstName} required error={state?.fieldErrors?.firstName} />
          <Field label="Last name" name="lastName" defaultValue={defaults?.lastName} required error={state?.fieldErrors?.lastName} />
          <Field label="Work email" name="workEmail" type="email" defaultValue={defaults?.workEmail ?? ""} error={state?.fieldErrors?.workEmail} />
          <Field label="Personal email" name="personalEmail" type="email" defaultValue={defaults?.personalEmail ?? ""} error={state?.fieldErrors?.personalEmail} />
          <Field label="Phone" name="phone" defaultValue={defaults?.phone ?? ""} />
          <Field label="Date of birth" name="dateOfBirth" type="date" defaultValue={toDateInputValue(defaults?.dateOfBirth)} />
          <SelectField label="Gender" name="gender" defaultValue={defaults?.gender ?? ""} options={[
            { id: "", label: "Prefer not to say" },
            { id: "MALE", label: "Male" },
            { id: "FEMALE", label: "Female" },
            { id: "OTHER", label: "Other" },
          ]} />
          <Field label="Joining date" name="joiningDate" type="date" defaultValue={toDateInputValue(defaults?.joiningDate) || new Date().toISOString().slice(0, 10)} required />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Employment</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField label="Employment status" name="employmentStatus" defaultValue={defaults?.employmentStatus ?? "ACTIVE"} options={[
            { id: "ACTIVE", label: "Active" },
            { id: "ON_LEAVE", label: "On leave" },
            { id: "NOTICE_PERIOD", label: "Notice period" },
            { id: "INACTIVE", label: "Inactive" },
            { id: "TERMINATED", label: "Terminated" },
          ]} />
          <SelectField label="Employment type" name="employmentType" defaultValue={defaults?.employmentType ?? "FULL_TIME"} options={[
            { id: "FULL_TIME", label: "Full-time" },
            { id: "PART_TIME", label: "Part-time" },
            { id: "CONTRACT", label: "Contract" },
            { id: "INTERN", label: "Intern" },
          ]} />
          <SelectField label="Department" name="departmentId" defaultValue={defaults?.departmentId ?? ""} options={[{ id: "", label: "None" }, ...departments]} />
          <SelectField label="Designation" name="designationId" defaultValue={defaults?.designationId ?? ""} options={[{ id: "", label: "None" }, ...designations]} />
          <SelectField label="Work location" name="workLocationId" defaultValue={defaults?.workLocationId ?? ""} options={[{ id: "", label: "None" }, ...workLocations]} />
          <SelectField label="Manager" name="managerId" defaultValue={defaults?.managerId ?? ""} options={[{ id: "", label: "None" }, ...managers]} />
        </CardContent>
      </Card>

      {canSeeSensitive && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Bank & tax details</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Bank account name" name="bankAccountName" defaultValue={defaults?.bankAccountName ?? ""} />
            <Field label="Bank account number" name="bankAccountNumber" defaultValue={defaults?.bankAccountNumber ?? ""} />
            <Field label="IFSC / routing code" name="bankIfsc" defaultValue={defaults?.bankIfsc ?? ""} />
            <Field label="Bank name" name="bankName" defaultValue={defaults?.bankName ?? ""} />
            <Field label="PAN / tax ID" name="panNumber" defaultValue={defaults?.panNumber ?? ""} />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Emergency contact & address</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Contact name" name="emergencyContactName" defaultValue={defaults?.emergencyContactName ?? ""} />
          <Field label="Contact phone" name="emergencyContactPhone" defaultValue={defaults?.emergencyContactPhone ?? ""} />
          <Field label="Relation" name="emergencyContactRelation" defaultValue={defaults?.emergencyContactRelation ?? ""} />
          <div />
          <Field label="Address line 1" name="addressLine1" defaultValue={defaults?.addressLine1 ?? ""} />
          <Field label="Address line 2" name="addressLine2" defaultValue={defaults?.addressLine2 ?? ""} />
          <Field label="City" name="city" defaultValue={defaults?.city ?? ""} />
          <Field label="State" name="state" defaultValue={defaults?.state ?? ""} />
          <Field label="Postal code" name="postalCode" defaultValue={defaults?.postalCode ?? ""} />
          <Field label="Country code" name="country" defaultValue={defaults?.country ?? ""} placeholder="IN" />
        </CardContent>
      </Card>

      {showInviteOption && (
        <label className="flex items-center gap-2 text-sm">
          <Checkbox name="createLogin" />
          Create portal access and send an invite (requires work email)
        </label>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  defaultValue,
  required,
  placeholder,
  error,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string;
  required?: boolean;
  placeholder?: string;
  error?: string[];
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} />
      {error && <p className="text-sm text-destructive">{error[0]}</p>}
    </div>
  );
}

function SelectField({
  label,
  name,
  defaultValue,
  options,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  options: Option[];
}) {
  return (
    <div className="space-y-2">
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        className="h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs"
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}
