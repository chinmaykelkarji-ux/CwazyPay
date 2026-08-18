import { formatCurrency } from "@/lib/money";
import { monthLabel, formatDisplayDate } from "@/lib/time";

export type PayslipBreakdownLine = {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  amount: number;
  source: string;
  formula: string;
};

export type PayslipViewData = {
  companyName: string;
  companyAddress: string | null;
  currency: string;
  employeeName: string;
  employeeCode: string;
  department: string | null;
  designation: string | null;
  periodMonth: number;
  periodYear: number;
  paymentDate: Date | null;
  workingDays: number;
  paidDays: number;
  lopDays: number;
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
  breakdown: PayslipBreakdownLine[];
};

/** Screen rendering of a payslip. The PDF route renders the same data. */
export function PayslipView({ data, showFormulas = false }: { data: PayslipViewData; showFormulas?: boolean }) {
  const earnings = data.breakdown.filter((l) => l.type === "EARNING");
  const deductions = data.breakdown.filter((l) => l.type === "DEDUCTION");

  return (
    <div className="rounded-xl border bg-card p-6 shadow-xs sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{data.companyName}</h2>
          {data.companyAddress && <p className="mt-0.5 text-sm text-muted-foreground">{data.companyAddress}</p>}
        </div>
        <div className="text-right">
          <p className="text-sm font-medium">Payslip</p>
          <p className="text-sm text-muted-foreground">{monthLabel(data.periodMonth, data.periodYear)}</p>
        </div>
      </header>

      <dl className="grid gap-x-8 gap-y-3 border-b py-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Employee" value={data.employeeName} />
        <Field label="Employee ID" value={data.employeeCode} />
        <Field label="Department" value={data.department ?? "—"} />
        <Field label="Designation" value={data.designation ?? "—"} />
        <Field label="Paid days" value={`${data.paidDays} of ${data.workingDays}`} />
        <Field label="Loss of pay" value={data.lopDays ? `${data.lopDays} day(s)` : "None"} />
        <Field label="Payment date" value={data.paymentDate ? formatDisplayDate(data.paymentDate) : "Pending"} />
      </dl>

      <div className="grid gap-8 py-5 lg:grid-cols-2">
        <section>
          <h3 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Earnings</h3>
          <ul className="space-y-2">
            {earnings.map((line) => (
              <li key={`${line.code}-${line.name}`}>
                <div className="flex justify-between gap-3 text-sm">
                  <span>{line.name}</span>
                  <span className="tabular-nums">{formatCurrency(line.amount, data.currency)}</span>
                </div>
                {showFormulas && <p className="mt-0.5 text-xs text-muted-foreground">{line.formula}</p>}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex justify-between gap-3 border-t pt-3 text-sm font-semibold">
            <span>Gross earnings</span>
            <span className="tabular-nums">{formatCurrency(data.grossEarnings, data.currency)}</span>
          </div>
        </section>

        <section>
          <h3 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Deductions</h3>
          {deductions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No deductions this period.</p>
          ) : (
            <ul className="space-y-2">
              {deductions.map((line) => (
                <li key={`${line.code}-${line.name}`}>
                  <div className="flex justify-between gap-3 text-sm">
                    <span>{line.name}</span>
                    <span className="tabular-nums">{formatCurrency(line.amount, data.currency)}</span>
                  </div>
                  {showFormulas && <p className="mt-0.5 text-xs text-muted-foreground">{line.formula}</p>}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex justify-between gap-3 border-t pt-3 text-sm font-semibold">
            <span>Total deductions</span>
            <span className="tabular-nums">{formatCurrency(data.totalDeductions, data.currency)}</span>
          </div>
        </section>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted px-5 py-4">
        <span className="text-sm font-medium">Net salary</span>
        <span className="text-2xl font-semibold tabular-nums">{formatCurrency(data.netSalary, data.currency)}</span>
      </footer>

      <p className="mt-4 text-xs text-muted-foreground">
        This is a computer-generated payslip. Statutory components are applied from the configured rule set for the period
        and should be verified against current regulations.
      </p>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-medium">{value}</dd>
    </div>
  );
}
