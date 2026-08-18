/**
 * Computes the financial-year label (e.g. "2026-2027") that a given date
 * falls into, given the company's configured FY start month (1-12, default
 * April = 4 for India). Shared by leave-balance allocation and the payroll
 * engine so both agree on FY boundaries.
 */
export function financialYearLabel(date: Date, fyStartMonth: number): string {
  const month = date.getMonth() + 1; // 1-12
  const year = date.getFullYear();
  if (month >= fyStartMonth) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}
