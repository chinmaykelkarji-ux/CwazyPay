import { round2, applyRounding, type RoundingMode } from "@/lib/money";
import { PayrollCalculationError } from "@/lib/errors";
import { evaluateRule, type StatutoryRuleSet } from "./statutory-rules";

/**
 * The payroll engine is a PURE function: given identical inputs it always
 * produces an identical result, with no database or clock access. That makes
 * it directly unit-testable and satisfies the hard requirement that a
 * payroll run be reproducible — re-running a locked period against the same
 * stored inputs must reproduce the same payslip to the rupee.
 */

export type EngineComponent = {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  calcType: "FIXED" | "PERCENTAGE";
  /** Monthly amount for FIXED components. */
  amount?: number;
  /** Percentage value for PERCENTAGE components. */
  percentage?: number;
  /** Component code this percentage is based on. */
  percentageOf?: string;
  sortOrder: number;
};

export type EngineAdjustment = {
  label: string;
  type: "BONUS" | "DEDUCTION" | "REIMBURSEMENT" | "ARREAR" | "OTHER";
  amount: number;
};

export type PayrollEngineInput = {
  employeeCode: string;
  periodMonth: number;
  periodYear: number;

  components: EngineComponent[];

  /** Calendar/working-day context for the period. */
  workingDays: number;
  paidDays: number;
  lopDays: number;

  overtimeMinutes: number;
  overtimeHourlyRate: number;

  adjustments: EngineAdjustment[];

  statutoryRules: StatutoryRuleSet | null;
  roundingMode: RoundingMode;
};

export type BreakdownLine = {
  code: string;
  name: string;
  type: "EARNING" | "DEDUCTION";
  amount: number;
  /** Where the number came from — shown in the payslip explanation view. */
  source: "STRUCTURE" | "PRORATION" | "OVERTIME" | "ADJUSTMENT" | "STATUTORY";
  formula: string;
};

export type PayrollEngineResult = {
  grossEarnings: number;
  totalDeductions: number;
  netSalary: number;
  workingDays: number;
  paidDays: number;
  lopDays: number;
  breakdown: BreakdownLine[];
};

/**
 * Resolves component amounts, honouring PERCENTAGE components that reference
 * another component (e.g. HRA = 40% of BASIC). Only one level of reference
 * is supported by design — chained percentages make payroll opaque and are
 * a common source of disputes.
 */
function resolveComponentAmounts(components: EngineComponent[]): Map<string, number> {
  const amounts = new Map<string, number>();

  for (const c of components) {
    if (c.calcType === "FIXED") amounts.set(c.code, round2(c.amount ?? 0));
  }

  for (const c of components) {
    if (c.calcType !== "PERCENTAGE") continue;
    if (!c.percentageOf) {
      throw new PayrollCalculationError(`Component ${c.code} is percentage-based but has no base component.`);
    }
    const base = amounts.get(c.percentageOf);
    if (base === undefined) {
      throw new PayrollCalculationError(
        `Component ${c.code} references ${c.percentageOf}, which is not a fixed component in this structure.`,
      );
    }
    amounts.set(c.code, round2((base * (c.percentage ?? 0)) / 100));
  }

  return amounts;
}

export function calculatePayroll(input: PayrollEngineInput): PayrollEngineResult {
  if (input.workingDays <= 0) {
    throw new PayrollCalculationError("Working days must be greater than zero for a payroll period.");
  }
  if (input.paidDays < 0 || input.paidDays > input.workingDays) {
    throw new PayrollCalculationError("Paid days must be between zero and the number of working days.");
  }

  const breakdown: BreakdownLine[] = [];
  const componentAmounts = resolveComponentAmounts(input.components);

  // Loss-of-pay proration: earnings are scaled by paid days / working days.
  // A full-attendance month has a factor of exactly 1, so no rounding drift
  // is introduced for the common case.
  const prorationFactor = input.paidDays / input.workingDays;
  const isProrated = input.paidDays < input.workingDays;

  const sorted = [...input.components].sort((a, b) => a.sortOrder - b.sortOrder);

  let grossEarnings = 0;
  const proratedAmounts: Record<string, number> = {};

  for (const c of sorted) {
    if (c.type !== "EARNING") continue;

    const fullAmount = componentAmounts.get(c.code) ?? 0;
    const amount = round2(fullAmount * prorationFactor);
    proratedAmounts[c.code] = amount;
    grossEarnings = round2(grossEarnings + amount);

    const baseFormula =
      c.calcType === "PERCENTAGE"
        ? `${c.percentage}% of ${c.percentageOf} (${componentAmounts.get(c.percentageOf ?? "") ?? 0})`
        : `Fixed monthly amount`;

    breakdown.push({
      code: c.code,
      name: c.name,
      type: "EARNING",
      amount,
      source: isProrated ? "PRORATION" : "STRUCTURE",
      formula: isProrated
        ? `${baseFormula} = ${fullAmount}, prorated ${input.paidDays}/${input.workingDays} paid days`
        : baseFormula,
    });
  }

  // Overtime
  if (input.overtimeMinutes > 0 && input.overtimeHourlyRate > 0) {
    const hours = round2(input.overtimeMinutes / 60);
    const amount = round2(hours * input.overtimeHourlyRate);
    grossEarnings = round2(grossEarnings + amount);
    breakdown.push({
      code: "OVERTIME",
      name: "Overtime",
      type: "EARNING",
      amount,
      source: "OVERTIME",
      formula: `${hours} hour(s) × ${input.overtimeHourlyRate} per hour`,
    });
  }

  // Earning-side adjustments (bonus, reimbursement, arrears)
  for (const adj of input.adjustments) {
    if (adj.type === "DEDUCTION") continue;
    const amount = round2(adj.amount);
    grossEarnings = round2(grossEarnings + amount);
    breakdown.push({
      code: adj.type,
      name: adj.label,
      type: "EARNING",
      amount,
      source: "ADJUSTMENT",
      formula: `One-off ${adj.type.toLowerCase()} for this period`,
    });
  }

  // Deductions defined directly on the structure
  let totalDeductions = 0;
  for (const c of sorted) {
    if (c.type !== "DEDUCTION") continue;

    const configured = componentAmounts.get(c.code) ?? 0;
    // A structure-level deduction that a statutory rule also covers is
    // skipped here, so the same deduction is never applied twice.
    if (input.statutoryRules?.rules.some((r) => r.code === c.code)) continue;

    const amount = round2(configured);
    if (amount === 0) continue;
    totalDeductions = round2(totalDeductions + amount);

    breakdown.push({
      code: c.code,
      name: c.name,
      type: "DEDUCTION",
      amount,
      source: "STRUCTURE",
      formula:
        c.calcType === "PERCENTAGE"
          ? `${c.percentage}% of ${c.percentageOf} (${componentAmounts.get(c.percentageOf ?? "") ?? 0})`
          : "Fixed monthly amount",
    });
  }

  // Statutory deductions from the versioned rule set
  if (input.statutoryRules) {
    for (const rule of input.statutoryRules.rules) {
      if (rule.kind !== "EMPLOYEE_DEDUCTION") continue;

      const { amount: raw, explanation } = evaluateRule(rule, {
        componentAmounts: proratedAmounts,
        gross: grossEarnings,
      });
      const amount = round2(raw);
      if (amount === 0) continue;

      totalDeductions = round2(totalDeductions + amount);
      breakdown.push({
        code: rule.code,
        name: rule.label,
        type: "DEDUCTION",
        amount,
        source: "STATUTORY",
        formula: `${explanation} [${input.statutoryRules.country}${input.statutoryRules.state ? `/${input.statutoryRules.state}` : ""} ${input.statutoryRules.financialYear} ${input.statutoryRules.version}]`,
      });
    }
  }

  // Deduction-side adjustments (loan repayment, recoveries)
  for (const adj of input.adjustments) {
    if (adj.type !== "DEDUCTION") continue;
    const amount = round2(adj.amount);
    totalDeductions = round2(totalDeductions + amount);
    breakdown.push({
      code: "ADJ_DEDUCTION",
      name: adj.label,
      type: "DEDUCTION",
      amount,
      source: "ADJUSTMENT",
      formula: "One-off deduction for this period",
    });
  }

  const roundedGross = applyRounding(grossEarnings, input.roundingMode);
  const roundedDeductions = applyRounding(totalDeductions, input.roundingMode);
  // Net is never allowed to go negative: deductions exceeding earnings would
  // otherwise imply the company is billing the employee, which must be
  // handled as an explicit recovery, not as a negative payslip.
  const netSalary = applyRounding(Math.max(0, roundedGross - roundedDeductions), input.roundingMode);

  return {
    grossEarnings: roundedGross,
    totalDeductions: roundedDeductions,
    netSalary,
    workingDays: input.workingDays,
    paidDays: input.paidDays,
    lopDays: input.lopDays,
    breakdown,
  };
}
