import { describe, it, expect } from "vitest";
import { calculatePayroll, type EngineComponent, type PayrollEngineInput } from "@/server/payroll/engine";
import { EXAMPLE_IN_RULES } from "@/server/payroll/statutory-rules";
import { PayrollCalculationError } from "@/lib/errors";

const BASIC: EngineComponent = { code: "BASIC", name: "Basic Salary", type: "EARNING", calcType: "FIXED", amount: 30000, sortOrder: 10 };
const HRA: EngineComponent = { code: "HRA", name: "HRA", type: "EARNING", calcType: "PERCENTAGE", percentage: 40, percentageOf: "BASIC", sortOrder: 20 };
const SPECIAL: EngineComponent = { code: "SPECIAL", name: "Special Allowance", type: "EARNING", calcType: "FIXED", amount: 8000, sortOrder: 30 };
const TDS: EngineComponent = { code: "TDS", name: "Income Tax", type: "DEDUCTION", calcType: "FIXED", amount: 1500, sortOrder: 120 };

function baseInput(overrides: Partial<PayrollEngineInput> = {}): PayrollEngineInput {
  return {
    employeeCode: "EMP-0001",
    periodMonth: 8,
    periodYear: 2026,
    components: [BASIC, HRA, SPECIAL],
    workingDays: 22,
    paidDays: 22,
    lopDays: 0,
    overtimeMinutes: 0,
    overtimeHourlyRate: 0,
    adjustments: [],
    statutoryRules: null,
    roundingMode: "TWO_DECIMALS",
    ...overrides,
  };
}

describe("payroll engine — earnings", () => {
  it("sums fixed and percentage-based earnings", () => {
    const result = calculatePayroll(baseInput());
    // 30000 basic + 12000 HRA (40% of basic) + 8000 special
    expect(result.grossEarnings).toBe(50000);
    expect(result.totalDeductions).toBe(0);
    expect(result.netSalary).toBe(50000);
  });

  it("resolves a percentage component against its base component", () => {
    const result = calculatePayroll(baseInput());
    const hra = result.breakdown.find((l) => l.code === "HRA");
    expect(hra?.amount).toBe(12000);
    expect(hra?.formula).toContain("40% of BASIC");
  });

  it("throws when a percentage component references a missing base", () => {
    const orphan: EngineComponent = { code: "X", name: "X", type: "EARNING", calcType: "PERCENTAGE", percentage: 10, percentageOf: "NOPE", sortOrder: 1 };
    expect(() => calculatePayroll(baseInput({ components: [BASIC, orphan] }))).toThrow(PayrollCalculationError);
  });

  it("adds overtime at the configured hourly rate", () => {
    const result = calculatePayroll(baseInput({ overtimeMinutes: 300, overtimeHourlyRate: 200 }));
    // 5 hours × 200 = 1000
    expect(result.grossEarnings).toBe(51000);
    expect(result.breakdown.find((l) => l.code === "OVERTIME")?.amount).toBe(1000);
  });

  it("adds bonuses as earnings and loan repayments as deductions", () => {
    const result = calculatePayroll(
      baseInput({
        adjustments: [
          { label: "Festival bonus", type: "BONUS", amount: 5000 },
          { label: "Loan repayment", type: "DEDUCTION", amount: 2000 },
        ],
      }),
    );
    expect(result.grossEarnings).toBe(55000);
    expect(result.totalDeductions).toBe(2000);
    expect(result.netSalary).toBe(53000);
  });
});

describe("payroll engine — unpaid leave proration", () => {
  it("prorates earnings by paid days when there is loss of pay", () => {
    const result = calculatePayroll(baseInput({ paidDays: 11, lopDays: 11 }));
    // Exactly half the month: 50000 / 2
    expect(result.grossEarnings).toBe(25000);
    expect(result.lopDays).toBe(11);
  });

  it("labels prorated lines so the payslip explains the reduction", () => {
    const result = calculatePayroll(baseInput({ paidDays: 20, lopDays: 2 }));
    const basic = result.breakdown.find((l) => l.code === "BASIC");
    expect(basic?.source).toBe("PRORATION");
    expect(basic?.formula).toContain("20/22 paid days");
  });

  it("pays nothing when every day is unpaid", () => {
    const result = calculatePayroll(baseInput({ paidDays: 0, lopDays: 22 }));
    expect(result.grossEarnings).toBe(0);
    expect(result.netSalary).toBe(0);
  });

  it("does not prorate a full-attendance month at all", () => {
    const result = calculatePayroll(baseInput());
    expect(result.breakdown.every((l) => l.source !== "PRORATION")).toBe(true);
  });
});

describe("payroll engine — deductions", () => {
  it("applies structure-level deductions", () => {
    const result = calculatePayroll(baseInput({ components: [BASIC, HRA, SPECIAL, TDS] }));
    expect(result.totalDeductions).toBe(1500);
    expect(result.netSalary).toBe(48500);
  });

  it("applies statutory rules with a wage ceiling", () => {
    const result = calculatePayroll(baseInput({ statutoryRules: EXAMPLE_IN_RULES }));
    // PF: 12% of basic, capped at a 15000 wage ceiling -> 1800
    const pf = result.breakdown.find((l) => l.code === "PF");
    expect(pf?.amount).toBe(1800);
    expect(pf?.formula).toContain("capped at 15000");
  });

  it("skips a statutory rule when the gross exceeds its applicability limit", () => {
    const result = calculatePayroll(baseInput({ statutoryRules: EXAMPLE_IN_RULES }));
    // ESI applies only up to 21000 gross; this employee grosses 50000.
    expect(result.breakdown.find((l) => l.code === "ESI")).toBeUndefined();
  });

  it("applies a statutory rule when the employee is within its limit", () => {
    const lowPaid: EngineComponent = { ...BASIC, amount: 10000 };
    const result = calculatePayroll(
      baseInput({ components: [lowPaid], statutoryRules: EXAMPLE_IN_RULES }),
    );
    // Gross 10000 <= 21000, so ESI applies at 0.75%
    expect(result.breakdown.find((l) => l.code === "ESI")?.amount).toBe(75);
  });

  it("picks the correct professional tax slab", () => {
    const result = calculatePayroll(baseInput({ statutoryRules: EXAMPLE_IN_RULES }));
    // Gross 50000 falls in the highest slab -> 200
    expect(result.breakdown.find((l) => l.code === "PT")?.amount).toBe(200);
  });

  it("never applies the same deduction twice from structure and statute", () => {
    const pfComponent: EngineComponent = {
      code: "PF", name: "Provident Fund", type: "DEDUCTION", calcType: "PERCENTAGE", percentage: 12, percentageOf: "BASIC", sortOrder: 100,
    };
    const result = calculatePayroll(
      baseInput({ components: [BASIC, HRA, SPECIAL, pfComponent], statutoryRules: EXAMPLE_IN_RULES }),
    );
    expect(result.breakdown.filter((l) => l.code === "PF")).toHaveLength(1);
  });

  it("never produces a negative net salary", () => {
    const hugeDeduction: EngineComponent = { code: "REC", name: "Recovery", type: "DEDUCTION", calcType: "FIXED", amount: 999999, sortOrder: 200 };
    const result = calculatePayroll(baseInput({ components: [BASIC, hugeDeduction] }));
    expect(result.netSalary).toBe(0);
  });
});

describe("payroll engine — rounding and determinism", () => {
  it("rounds to the nearest rupee when configured", () => {
    const odd: EngineComponent = { ...BASIC, amount: 30000.4 };
    const result = calculatePayroll(baseInput({ components: [odd], roundingMode: "NEAREST_RUPEE" }));
    expect(result.grossEarnings).toBe(30000);
    expect(Number.isInteger(result.netSalary)).toBe(true);
  });

  it("produces identical results across repeated runs with identical input", () => {
    const input = baseInput({ paidDays: 19, lopDays: 3, statutoryRules: EXAMPLE_IN_RULES, overtimeMinutes: 145, overtimeHourlyRate: 187.5 });
    const a = calculatePayroll(input);
    const b = calculatePayroll(input);
    const c = calculatePayroll(structuredClone(input));

    expect(a).toEqual(b);
    expect(a).toEqual(c);
  });

  it("keeps gross equal to the sum of its earning lines", () => {
    const result = calculatePayroll(
      baseInput({ paidDays: 17, lopDays: 5, statutoryRules: EXAMPLE_IN_RULES, adjustments: [{ label: "Bonus", type: "BONUS", amount: 1234.56 }] }),
    );
    const summed = result.breakdown.filter((l) => l.type === "EARNING").reduce((s, l) => s + l.amount, 0);
    expect(Math.abs(summed - result.grossEarnings)).toBeLessThan(0.01);
  });

  it("keeps net equal to gross minus deductions", () => {
    const result = calculatePayroll(baseInput({ components: [BASIC, HRA, SPECIAL, TDS], statutoryRules: EXAMPLE_IN_RULES }));
    expect(result.netSalary).toBe(result.grossEarnings - result.totalDeductions);
  });

  it("gives every line an inspectable source and formula", () => {
    const result = calculatePayroll(baseInput({ statutoryRules: EXAMPLE_IN_RULES, paidDays: 20, lopDays: 2 }));
    for (const line of result.breakdown) {
      expect(line.source).toBeTruthy();
      expect(line.formula.length).toBeGreaterThan(0);
    }
  });
});

describe("payroll engine — input validation", () => {
  it("rejects a period with no working days", () => {
    expect(() => calculatePayroll(baseInput({ workingDays: 0 }))).toThrow(PayrollCalculationError);
  });

  it("rejects paid days greater than working days", () => {
    expect(() => calculatePayroll(baseInput({ paidDays: 25 }))).toThrow(PayrollCalculationError);
  });

  it("rejects negative paid days", () => {
    expect(() => calculatePayroll(baseInput({ paidDays: -1 }))).toThrow(PayrollCalculationError);
  });

  it("handles a zero-salary structure without crashing", () => {
    const zero: EngineComponent = { ...BASIC, amount: 0 };
    const result = calculatePayroll(baseInput({ components: [zero] }));
    expect(result.grossEarnings).toBe(0);
    expect(result.netSalary).toBe(0);
  });
});
