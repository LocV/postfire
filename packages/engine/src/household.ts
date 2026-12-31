import { STATE_CATALOG, normalizeStateCode } from "./presets.js";
import type { PlanInput } from "./types.js";

export interface HouseholdErrors {
  household?: string;
  retireAgeA?: string;
  retireAgeB?: string;
  ssClaimAgeA?: string;
  ssClaimAgeB?: string;
  birthYearA?: string;
  birthYearB?: string;
  homeState?: string;
}

export function validateHousehold(plan: PlanInput): HouseholdErrors {
  const errors: HouseholdErrors = {};
  if ((plan.newPlanChoices && plan.household !== "couple" && plan.household !== "single") || plan.household == null) {
    errors.household = "Choose Just me or Me and my spouse.";
  }
  const startYear = typeof plan.planStartYear === "number" && Number.isFinite(plan.planStartYear)
    ? plan.planStartYear
    : 2026;
  const valid = (v: unknown): boolean =>
    typeof v === "number" && Number.isInteger(v) && v >= 1920 && v <= startYear;

  if (!valid(plan.birthYearA)) {
    errors.birthYearA = plan.birthYearA == null || (plan.birthYearA as unknown) === ""
      ? "Enter your birth year."
      : "Enter a birth year between 1920 and " + startYear + ".";
  }
  if (plan.household === "couple" && !valid(plan.birthYearB)) {
    errors.birthYearB = plan.birthYearB == null || (plan.birthYearB as unknown) === ""
      ? "Enter your spouse's birth year."
      : "Enter a birth year between 1920 and " + startYear + ".";
  }
  const code = normalizeStateCode(plan.homeState);
  if (!code || !STATE_CATALOG.some((s) => s.code === code)) {
    errors.homeState = "Choose the state where you live.";
  }
  if (plan.newPlanChoices) {
  const numeric = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  const retirement = (v: unknown): boolean => numeric(v) && Number.isInteger(v) && v >= 18 && v <= 100;
  if (!retirement(plan.retireAgeA)) {
    errors.retireAgeA = plan.retireAgeA == null ? "Enter your retirement age." : "Enter an age from 18 to 100 as a whole number.";
  }
  if (plan.household === "couple" && !retirement(plan.retireAgeB)) {
    errors.retireAgeB = plan.retireAgeB == null ? "Enter your spouse's retirement age." : "Enter an age from 18 to 100 as a whole number.";
  }
  if (plan.ssEnabled && plan.ssMode !== "unknown" && plan.ssMode !== "none") {
    if (!numeric(plan.ssClaimAgeA)) errors.ssClaimAgeA = "Choose when you will claim Social Security.";
    if (plan.household === "couple" && !numeric(plan.ssClaimAgeB)) {
      errors.ssClaimAgeB = "Choose when your spouse will claim Social Security.";
    }
  }
  } else {
    const missing: ("retireAgeA" | "retireAgeB")[] = plan.household === "couple" ? ["retireAgeA", "retireAgeB"] : ["retireAgeA"];
    for (const field of missing) {
      if (plan[field] === null) errors[field] = "Enter a retirement age.";
    }
  }
  return errors;
}

/** Social Security claiming ages are collected in step 3; earlier steps must not require them. */
export function householdErrorsBeforeSocialSecurity(plan: PlanInput): HouseholdErrors {
  const early = validateHousehold(plan);
  delete early.ssClaimAgeA;
  delete early.ssClaimAgeB;
  return early;
}

export function hasRequiredHousehold(plan: PlanInput): boolean {
  return Object.keys(validateHousehold(plan)).length === 0;
}

export function assertHouseholdComplete(plan: PlanInput): void {
  if (!hasRequiredHousehold(plan)) {
    throw new Error("Enter all required household details before calculating a plan.");
  }
}

/** Convert an editable draft value at the form boundary without inventing a default. */
export function draftBirthYear(value: number | null): number {
  return value as number;
}

const SPOUSE_FIELDS = [
  "birthYearB", "deathAgeB", "medicareAgeB", "preTaxB", "iraBasisB",
  "retireAgeB", "preRetireWagesB", "ssBenefitB", "ssClaimAgeB",
  "qcdAnnualB", "birthMonthB", "contribPreTaxB", "employerMatchB", "contribRothB",
] as const;

/** Engine-only copy for a single household. The user's saved plan is not changed. */
export function planForEngine(plan: PlanInput): PlanInput {
  if (plan.household !== "single") return plan;
  const copy = { ...plan } as unknown as Record<string, unknown>;
  if (plan.newPlanChoices) {
    for (const field of SPOUSE_FIELDS) delete copy[field];
  }
  const isSpouse = (owner: unknown) => owner === "B" || owner === "spouseB";
  if (Array.isArray(plan.pensions) && plan.pensions.some((p) => isSpouse(p.owner))) {
    copy.pensions = plan.pensions.filter((p) => !isSpouse(p.owner));
  }
  if (Array.isArray(plan.bridgeIncomes) && plan.bridgeIncomes.some((b) => isSpouse(b.owner))) {
    copy.bridgeIncomes = plan.bridgeIncomes.filter((b) => !isSpouse(b.owner));
  }
  if (plan.newPlanChoices) delete copy.rothSplitA;
  if (plan.newPlanChoices && plan.hsa) {
    const hsa = { ...plan.hsa } as unknown as Record<string, unknown>;
    delete hsa.balanceB;
    delete hsa.annualContribB;
    copy.hsa = hsa;
  }
  if (copy.filingStatus === "Married filing jointly") copy.filingStatus = "Single";
  const result = copy as unknown as PlanInput;
  const same = (Object.keys(result) as (keyof PlanInput)[]).every((key) => result[key] === plan[key])
    && Object.keys(result).length === Object.keys(plan).length;
  return same ? plan : result;
}
