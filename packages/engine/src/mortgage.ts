import type { MortgageSchedule, MortgageValidationIssue } from "./types.js";

function fmtUsd(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

export function validateMortgage(
  balance: number,
  annualPayment: number,
  payoffYear: number | null | undefined,
  startYear = 2026
): { issues: MortgageValidationIssue[]; isValid: boolean; remainingYears: number } {
  const B = Math.max(0, Number(balance) || 0);
  const P = Math.max(0, Number(annualPayment) || 0);

  if (B <= 0) {
    return { issues: [], isValid: true, remainingYears: 0 };
  }

  const issues: MortgageValidationIssue[] = [];
  const n = payoffYear != null ? Math.round(payoffYear) - startYear : 0;

  if (payoffYear == null || !Number.isFinite(payoffYear) || n <= 0) {
    issues.push({
      code: "payoff_year_required",
      severity: "error",
      message: `Payoff year must be after ${startYear}, or set the mortgage balance to $0.`,
    });
    return { issues, isValid: false, remainingYears: Math.max(0, n) };
  }

  if (P <= 0) {
    issues.push({
      code: "payment_required",
      severity: "error",
      message: "Enter your annual mortgage payment, or set the mortgage balance to $0.",
    });
    return { issues, isValid: false, remainingYears: n };
  }

  if (P * n < B - 1e-6) {
    issues.push({
      code: "payoff_impossible",
      severity: "error",
      message: `At ${fmtUsd(P)}/yr for ${n} years, total payments (${fmtUsd(P * n)}) are less than your ${fmtUsd(B)} balance. Check your payment or payoff year.`,
    });
    return { issues, isValid: false, remainingYears: n };
  }

  return { issues, isValid: true, remainingYears: n };
}

/**
 * 40-iteration bisection solver for implied annual rate r in [0, 0.25]:
 *   P = B * r / (1 - (1 + r)^(-n))
 */
export function solveImpliedMortgageRate(
  balance: number,
  annualPayment: number,
  n: number
): { rate: number; isStraightLineFallback: boolean } {
  if (balance <= 0 || n <= 0 || annualPayment <= 0) {
    return { rate: 0, isStraightLineFallback: false };
  }
  if (Math.abs(annualPayment * n - balance) < 1e-6 || annualPayment * n < balance) {
    return { rate: 0, isStraightLineFallback: false };
  }

  const paymentAt = (r: number): number => {
    if (r <= 1e-12) return balance / n;
    return (balance * r) / (1 - Math.pow(1 + r, -n));
  };

  const maxR = 0.25;
  if (paymentAt(maxR) < annualPayment) {
    // Rule 7: no solution with r <= 25% -> straight-line fallback
    return { rate: maxR, isStraightLineFallback: true };
  }

  let lo = 0;
  let hi = maxR;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (paymentAt(mid) < annualPayment) {
      lo = mid;
    } else {
      hi = mid;
    }
    if (hi - lo < 1e-7) break;
  }
  return { rate: (lo + hi) / 2, isStraightLineFallback: false };
}

export function buildMortgageSchedule(
  balance: number,
  annualPayment: number,
  payoffYear: number | null | undefined,
  startYear = 2026
): MortgageSchedule {
  const B = Math.max(0, Number(balance) || 0);
  const P = B <= 0 ? 0 : Math.max(0, Number(annualPayment) || 0);
  const val = validateMortgage(B, P, payoffYear, startYear);
  const issues = [...val.issues];
  const balancesByYear: Record<number, number> = {};

  if (B <= 0 || !val.isValid) {
    balancesByYear[startYear] = B;
    return {
      balance: B,
      annualPayment: P,
      payoffYear: B <= 0 ? null : (payoffYear ?? null),
      remainingYears: val.remainingYears,
      impliedRate: 0,
      isStraightLineFallback: false,
      balancesByYear,
      issues,
      isValid: val.isValid,
    };
  }

  const n = val.remainingYears;
  const solved = solveImpliedMortgageRate(B, P, n);
  const r = solved.rate;

  if (solved.isStraightLineFallback || r > 0.12) {
    const pct = solved.isStraightLineFallback ? ">25" : (r * 100).toFixed(1);
    issues.push({
      code: "high_implied_rate",
      severity: "warning",
      impliedRate: r,
      message: `This payment implies a ${pct}% interest rate. Make sure the annual payment includes only principal and interest, not property tax or insurance.`,
    });
  } else if (r > 0 && r < 0.01) {
    issues.push({
      code: "low_implied_rate",
      severity: "info",
      impliedRate: r,
      message: `This payment implies a very low rate (${(r * 100).toFixed(2)}%). Check the balance, payment and payoff year.`,
    });
  }

  balancesByYear[startYear] = B;
  let cur = B;
  for (let k = 1; k <= n; k++) {
    if (k === n) {
      cur = 0;
    } else if (solved.isStraightLineFallback) {
      cur = Math.max(0, B * (1 - k / n));
    } else {
      cur = Math.max(0, cur * (1 + r) - P);
    }
    balancesByYear[startYear + k] = cur;
  }

  return {
    balance: B,
    annualPayment: P,
    payoffYear: startYear + n,
    remainingYears: n,
    impliedRate: r,
    isStraightLineFallback: solved.isStraightLineFallback,
    balancesByYear,
    issues,
    isValid: true,
  };
}

export function mortgageBalanceAtStartOfYear(sched: MortgageSchedule, year: number, startYear = 2026): number {
  if (sched.balance <= 0) return 0;
  if (year <= startYear) return sched.balance;
  if (sched.payoffYear != null && year >= sched.payoffYear) return 0;
  return sched.balancesByYear[year] ?? 0;
}

export function mortgagePaymentInYear(sched: MortgageSchedule, year: number): number {
  if (sched.balance <= 0 || !sched.isValid || sched.payoffYear == null) return 0;
  return year < sched.payoffYear ? sched.annualPayment : 0;
}
