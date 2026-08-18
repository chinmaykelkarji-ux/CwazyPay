/**
 * Statutory rules are DATA, not hard-coded law.
 *
 * Every rule set is scoped by country, optional state, and financial year,
 * so rates can change year to year without touching the payroll engine, and
 * historical payroll stays reproducible against the rules that applied at
 * the time.
 *
 * IMPORTANT: The default rule set below is an ILLUSTRATIVE EXAMPLE modelled
 * loosely on common Indian payroll components. It is NOT verified for legal
 * or tax compliance, and must be reviewed and configured by a qualified
 * payroll professional before any real-world use. Nothing here constitutes
 * tax or legal advice.
 */

export type StatutoryRuleDefinition = {
  code: string;
  label: string;
  kind: "EMPLOYEE_DEDUCTION" | "EMPLOYER_CONTRIBUTION";
  /** Percentage applied to the base, or a flat monthly amount. */
  method: "PERCENTAGE_OF" | "FLAT" | "SLAB";
  baseComponentCodes?: string[];
  rate?: number;
  flatAmount?: number;
  /** Contribution stops once the base exceeds this monthly ceiling. */
  wageCeiling?: number;
  /** Rule only applies when monthly gross is at or below this. */
  applicableUpToGross?: number;
  slabs?: { upTo: number | null; amount: number }[];
  notes?: string;
};

export type StatutoryRuleSet = {
  country: string;
  state?: string;
  financialYear: string;
  version: string;
  rules: StatutoryRuleDefinition[];
};

/**
 * Example rule set — see the file-level warning. Values are placeholders
 * intended to demonstrate the engine's capability, not to be relied upon.
 */
export const EXAMPLE_IN_RULES: StatutoryRuleSet = {
  country: "IN",
  financialYear: "2026-2027",
  version: "example-v1",
  rules: [
    {
      code: "PF",
      label: "Provident Fund (employee share)",
      kind: "EMPLOYEE_DEDUCTION",
      method: "PERCENTAGE_OF",
      baseComponentCodes: ["BASIC"],
      rate: 12,
      wageCeiling: 15000,
      notes: "Example only: 12% of basic, capped at a ₹15,000 monthly wage ceiling. Verify current rules before use.",
    },
    {
      code: "ESI",
      label: "Employee State Insurance (employee share)",
      kind: "EMPLOYEE_DEDUCTION",
      method: "PERCENTAGE_OF",
      baseComponentCodes: ["GROSS"],
      rate: 0.75,
      applicableUpToGross: 21000,
      notes: "Example only: applies when monthly gross is at or below ₹21,000. Verify current rules before use.",
    },
    {
      code: "PT",
      label: "Professional Tax",
      kind: "EMPLOYEE_DEDUCTION",
      method: "SLAB",
      baseComponentCodes: ["GROSS"],
      slabs: [
        { upTo: 15000, amount: 0 },
        { upTo: 20000, amount: 150 },
        { upTo: null, amount: 200 },
      ],
      notes: "Example only: professional tax is state-specific. Configure per state before use.",
    },
  ],
};

export function getRuleSet(country: string, financialYear: string, state?: string): StatutoryRuleSet | null {
  if (country === "IN") {
    return { ...EXAMPLE_IN_RULES, financialYear, state };
  }
  // Other countries have no bundled example rules — companies configure
  // their own rule set rather than inheriting something incorrect.
  return null;
}

/**
 * Evaluates one statutory rule against a payroll context.
 * Returns 0 when the rule does not apply, so callers can add unconditionally.
 */
export function evaluateRule(
  rule: StatutoryRuleDefinition,
  context: { componentAmounts: Record<string, number>; gross: number },
): { amount: number; explanation: string } {
  const base = (rule.baseComponentCodes ?? [])
    .map((code) => (code === "GROSS" ? context.gross : (context.componentAmounts[code] ?? 0)))
    .reduce((a, b) => a + b, 0);

  if (rule.applicableUpToGross !== undefined && context.gross > rule.applicableUpToGross) {
    return { amount: 0, explanation: `Not applicable: gross ${context.gross} exceeds ${rule.applicableUpToGross}` };
  }

  switch (rule.method) {
    case "FLAT":
      return { amount: rule.flatAmount ?? 0, explanation: `Flat amount ${rule.flatAmount ?? 0}` };

    case "PERCENTAGE_OF": {
      const cappedBase = rule.wageCeiling !== undefined ? Math.min(base, rule.wageCeiling) : base;
      const amount = (cappedBase * (rule.rate ?? 0)) / 100;
      const ceilingNote = rule.wageCeiling !== undefined && base > rule.wageCeiling ? ` (base capped at ${rule.wageCeiling})` : "";
      return {
        amount,
        explanation: `${rule.rate}% of ${rule.baseComponentCodes?.join(" + ")} = ${rule.rate}% × ${cappedBase}${ceilingNote}`,
      };
    }

    case "SLAB": {
      const slab = (rule.slabs ?? []).find((s) => s.upTo === null || base <= s.upTo);
      return {
        amount: slab?.amount ?? 0,
        explanation: `Slab for base ${base} → ${slab?.amount ?? 0}`,
      };
    }

    default:
      return { amount: 0, explanation: "Unknown rule method" };
  }
}
