/**
 * Money is stored in Postgres as DECIMAL and handled in TypeScript as
 * `number` only at the boundary. All payroll arithmetic rounds to 2 decimal
 * places at each step so results are deterministic and reproducible —
 * floating-point drift must never reach a payslip.
 */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function roundToNearestRupee(value: number): number {
  return Math.round(value);
}

export type RoundingMode = "NEAREST_RUPEE" | "TWO_DECIMALS";

export function applyRounding(value: number, mode: RoundingMode): number {
  return mode === "NEAREST_RUPEE" ? roundToNearestRupee(value) : round2(value);
}

/** Converts a Prisma Decimal (or number/string) to a plain number. */
export function toNumber(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number") return value;
  return Number(value.toString());
}

export function formatCurrency(amount: number, currency = "INR"): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatCompactCurrency(amount: number, currency = "INR"): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(amount);
}
