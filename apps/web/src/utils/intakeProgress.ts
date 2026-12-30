import { hasRequiredHousehold, householdErrorsBeforeSocialSecurity, type PlanInput } from "@fire/engine";

export interface IntakeProgress {
  intakeComplete: boolean;
  intakeStep: 1 | 2 | 3;
}

export function resolveIntakeProgress(plan: PlanInput): IntakeProgress {
  if (!hasRequiredHousehold(plan)) {
    const earlyComplete = Object.keys(householdErrorsBeforeSocialSecurity(plan)).length === 0;
    const savedStep = plan.intakeStep === 2 || plan.intakeStep === 3 ? plan.intakeStep : 1;
    return { intakeComplete: false, intakeStep: earlyComplete ? savedStep : 1 };
  }
  const intakeStep = plan.intakeStep === 1 || plan.intakeStep === 2 || plan.intakeStep === 3
    ? plan.intakeStep
    : 1;
  if (typeof plan.intakeComplete === "boolean") {
    return { intakeComplete: plan.intakeComplete, intakeStep };
  }
  // Older versions required positive spending to finish setup.
  const legacyComplete =
    Boolean(plan.isSample) ||
    (typeof plan.personalSpending === "number" &&
      Number.isFinite(plan.personalSpending) &&
      plan.personalSpending > 0);
  return {
    intakeComplete: legacyComplete,
    intakeStep: legacyComplete ? intakeStep : plan.intakeStep === 2 || plan.intakeStep === 3 ? plan.intakeStep : 1,
  };
}

export function canOpenView(view: "intake" | "dashboard" | "report", intakeComplete: boolean): boolean {
  return view === "intake" || intakeComplete;
}
