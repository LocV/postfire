import React, { useCallback, useEffect, useRef, useState } from "react";
import { AgeInput, NumberValidationContext } from "./NumberInput";
import { isValidRetirementAge, RETIREMENT_AGE_MAX, RETIREMENT_AGE_MIN } from "./numberInputLogic";
import { YearInput } from "./YearInput";
import {
  draftBirthYear,
  stateHohDisclosures,
  getStateEntry,
  validateHousehold,
  householdErrorsBeforeSocialSecurity,
  STRATEGIES,
  resolvePlanStartYear,
  resolveProperties,
  STATE_CATALOG,
  type FilingStatus,
  type PlanInput,
} from "@fire/engine";
import { CostBasisField } from "./CostBasisField";
import { CurrencyInput } from "./CurrencyInput";
import { InfoPopover } from "./InfoPopover";
import { PropertyList } from "./PropertyList";
import { SpendingPresets } from "./SpendingPresets";
import { AddOnChip } from "./AddOnChip";
import { HsaCard } from "./HsaCard";
import { IraBasisCard } from "./IraBasisCard";
import { ContributionsCard } from "./ContributionsCard";
import { SocialSecurityBlock } from "./SocialSecurityBlock";
import { PensionList } from "./PensionList";
import { PreMedicareCallout } from "./PreMedicareCallout";
import { OptionalExtrasDrawer } from "./OptionalExtrasDrawer";
import { fmtUsd, rmdAgeForBirthYear } from "../utils/format";

interface IntakeWizardProps {
  plan: PlanInput;
  step: 1 | 2 | 3;
  hasExistingPlan: boolean;
  onStepChange: (s: 1 | 2 | 3) => void;
  onChange: (patch: Partial<PlanInput>) => void;
  onComplete: () => void;
  onBackToDashboard: () => void;
  onTrySample: () => void;
  usedEstimatedBenchmark?: boolean;
}

export const IntakeWizard: React.FC<IntakeWizardProps> = ({
  plan,
  step,
  hasExistingPlan,
  onStepChange: requestStepChange,
  onChange,
  onComplete,
  onBackToDashboard,
  onTrySample,
  usedEstimatedBenchmark = false,
}) => {
  const [spendingError, setSpendingError] = useState<string | null>(null);
  const [restoredSpendingNote, setRestoredSpendingNote] = useState<string | null>(null);
  const [showContribsAnyway, setShowContribsAnyway] = useState(false);
  const [householdAttempted, setHouseholdAttempted] = useState(false);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [filingChangeOpen, setFilingChangeOpen] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);
  const showError = (key: string) => householdAttempted || Boolean(touched[key]);
  const [invalidBirthYears, setInvalidBirthYears] = useState({ A: false, B: false });
  const householdErrors = { ...validateHousehold(plan) };
  const earlyErrors = { ...householdErrorsBeforeSocialSecurity(plan) };
  for (const who of ["A", "B"] as const) {
    if (invalidBirthYears[who] && (who === "A" || plan.household === "couple")) {
      const key = who === "A" ? "birthYearA" : "birthYearB";
      const message = "Enter a birth year between 1920 and " + resolvePlanStartYear(plan) + ".";
      householdErrors[key] = message;
      earlyErrors[key] = message;
    }
  }
  const hasEarlyErrors = Object.keys(earlyErrors).length > 0;
  const hasHouseholdErrors = Object.keys(householdErrors).length > 0;
  const [claimAttempted, setClaimAttempted] = useState(false);
  const showHouseholdErrors = () => {
    setHouseholdAttempted(true);
    if (!hasEarlyErrors) {
      setClaimAttempted(true);
      const id = (householdErrors.ssClaimAgeA ? "A" : "B");
      if (step !== 3) requestStepChange(3);
      window.setTimeout(() => {
        const group = document.getElementById("intake-ss-claim-" + id + "-label")?.parentElement;
        group?.scrollIntoView({ block: "center" });
        group?.querySelector<HTMLButtonElement>("button")?.focus();
      }, 0);
      return;
    }
    if (step !== 1) requestStepChange(1);
    const order: [keyof typeof earlyErrors, string][] = [
      ["household", "household-type"],
      ["birthYearA", "birth-year-a"],
      ["retireAgeA", "retire-age-a"],
      ["birthYearB", "birth-year-b"],
      ["retireAgeB", "retire-age-b"],
      ["homeState", "home-state"],
    ];
    window.setTimeout(() => {
      const summary = document.querySelector<HTMLElement>('[data-testid="error-summary"]');
      if (summary) {
        summary.focus();
        summary.scrollIntoView({ block: "center" });
        window.setTimeout(() => document.querySelector<HTMLElement>('[data-testid="error-summary"]')?.focus(), 30);
      } else {
        const first = order.find(([key]) => earlyErrors[key])?.[1] ?? "home-state";
        document.getElementById(first)?.focus();
      }
    }, 0);
  };
  useEffect(() => {
    if (step !== 1 || !householdAttempted) return;
    const summary = document.querySelector<HTMLElement>('[data-testid="error-summary"]');
    if (!summary) return;
    summary.focus();
    summary.scrollIntoView({ block: "center" });
  }, [householdAttempted, step]);

  const [invalidNumbers, setInvalidNumbers] = useState<Record<string, boolean>>({});
  const invalidRef = useRef<Record<string, boolean>>({});
  const wizardRef = useRef<HTMLElement>(null);
  const reportNumberValidity = useCallback((key: string, invalid: boolean) => {
    if (Boolean(invalidRef.current[key]) === invalid) return;
    const next = { ...invalidRef.current };
    if (invalid) next[key] = true;
    else delete next[key];
    invalidRef.current = next;
    setInvalidNumbers(next);
  }, []);

  const invalidRetirement =
    !isValidRetirementAge(plan.retireAgeA) ||
    (plan.household === "couple" && !isValidRetirementAge(plan.retireAgeB));
  const hasInvalidNumbers =
    invalidRetirement || Object.values(invalidNumbers).some(Boolean);

  const blockedByNumbers = () =>
    hasInvalidNumbers ||
    Object.values(invalidRef.current).some(Boolean) ||
    Boolean(wizardRef.current?.querySelector('[data-number-input][aria-invalid="true"]'));

  const onStepChange = (next: 1 | 2 | 3) => {
    if (next > step && hasEarlyErrors) {
      showHouseholdErrors();
      return;
    }
    if (next > step && blockedByNumbers()) {
      if (invalidRetirement && step !== 1) requestStepChange(1);
      return;
    }
    requestStepChange(next);
  };

  const startYear = resolvePlanStartYear(plan);
  const curAgeA = startYear - plan.birthYearA;
  const curAgeB = startYear - plan.birthYearB;
  const stillWorking =
    plan.retireAgeA > curAgeA || (plan.household === "couple" && plan.retireAgeB > curAgeB);
  const hasHsaData = !!(
    plan.hsa &&
    (plan.hsa.balanceA > 0 ||
      plan.hsa.balanceB > 0 ||
      plan.hsa.annualContribA > 0 ||
      plan.hsa.annualContribB > 0)
  );
  const hsaOpen = !!plan.intakeAdded?.hsa || hasHsaData;
  const iraBasisOpen =
    !!plan.intakeAdded?.iraBasis || (plan.iraBasisA || 0) > 0 || (plan.household === "couple" && (plan.iraBasisB || 0) > 0);
  const hasContribData =
    (plan.contribPreTaxA || 0) > 0 ||
    (plan.employerMatchA || 0) > 0 ||
    (plan.contribRothA || 0) > 0 ||
    (plan.contribPreTaxB || 0) > 0 ||
    (plan.employerMatchB || 0) > 0 ||
    (plan.contribRothB || 0) > 0 ||
    (plan.contribBrokerage || 0) > 0;
  const contribsOpen = !!plan.intakeAdded?.contributions || hasContribData;
  const isCouple = plan.household === "couple";
  const rmdAgeA = rmdAgeForBirthYear(plan.birthYearA);
  const rmdAgeB = rmdAgeForBirthYear(plan.birthYearB);
  const props = resolveProperties(plan);

  const totalInvestable =
    (plan.preTaxA || 0) +
    (isCouple ? plan.preTaxB || 0 : 0) +
    (plan.rothBal || 0) +
    (plan.brokerageBal || 0) +
    (plan.cashBal || 0);

  const combinedPreTax = (plan.preTaxA || 0) + (isCouple ? plan.preTaxB || 0 : 0);

  // Read-only mortgage summary for Step 3
  const mortgagedProps = props.filter(
    (p) => p.mortgageBalance > 0 && p.annualMortgagePayment > 0
  );
  const totalAnnualMortgage = mortgagedProps.reduce(
    (sum, p) => sum + p.annualMortgagePayment,
    0
  );
  const maxPayoffYear = mortgagedProps.reduce(
    (m, p) => Math.max(m, p.mortgagePayoffYear ?? 0),
    0
  );

  const typicalSpendingFor = (hh: PlanInput["household"]) => (hh === "single" ? 59000 : 84000);

  // Pre-fill Step 3 with Comfortable spending if untouched/empty (BUG-002 / Round 1 #3)
  React.useEffect(() => {
    if (step === 3 && !plan.isSample && (!plan.personalSpending || plan.personalSpending <= 0) && plan.spendingSource !== "user") {
      onChange({
        personalSpending: typicalSpendingFor(plan.household),
        spendingPreset: "comfortable",
        spendingSource: "default",
      });
    }
  }, [step]);

  const handleFinish = () => {
    // Restore typical level if user cleared spending; never block on empty spending (BUG-002)
    if (!plan.personalSpending || plan.personalSpending <= 0) {
      onChange({
        personalSpending: typicalSpendingFor(plan.household),
        spendingPreset: "comfortable",
        spendingSource: "default",
      });
      setRestoredSpendingNote("We put back a typical level.");
    }
    // Check all Step 3 & household errors at once so one problem never hides another
    if (hasHouseholdErrors) {
      showHouseholdErrors();
      return;
    }
    if (blockedByNumbers()) {
      if (invalidRetirement) requestStepChange(1);
      return;
    }
    setSpendingError(null);
    onComplete();
  };

  return (
    <NumberValidationContext.Provider value={reportNumberValidity}>
    <section ref={wizardRef} className="card" aria-label="Quick plan setup" data-testid="intake-wizard">
      <div className="row" style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          {hasExistingPlan && (
            <button
              type="button"
              className="btn btn-sm"
              data-testid="back-to-dashboard-btn"
              disabled={hasInvalidNumbers && !hasHouseholdErrors}
              onClick={() => {
                if (hasHouseholdErrors) {
                  showHouseholdErrors();
                  return;
                }
                if (!blockedByNumbers()) onBackToDashboard();
              }}
            >
              ← Back to Dashboard
            </button>
          )}
          <div>
            <h1 className="card-title" style={{ fontSize: 18 }}>
              Quick Plan Setup (3 Steps)
            </h1>
            <p className="card-sub" style={{ marginBottom: 0 }}>
              Everything stays encrypted locally in your browser.
            </p>
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {step === 1 && !plan.isSample && (
            <button
              type="button"
              className="btn-link"
              data-testid="intake-try-sample"
              onClick={onTrySample}
            >
              Just looking? Try with sample household →
            </button>
          )}
          {plan.isSample && step !== 1 && totalInvestable > 0 && (
            <span className="badge badge-ok" data-testid="total-investable-pill">
              Sample household · Total Investable:{" "}
              {fmtUsd(totalInvestable)}
            </span>
          )}
        </div>
      </div>

      <div className="stepper" role="tablist" aria-label="Intake steps" style={{ display: "flex", flexWrap: "wrap", gap: 4, marginBottom: 16 }}>
        <button
          type="button"
          className={"step-chip" + (step === 1 ? " active" : step > 1 ? " done" : "")}
          aria-current={step === 1 ? "step" : undefined}
          onClick={() => onStepChange(1)}
        >
          {step > 1 ? "✓ " : ""}Step 1: Who is this plan for?
        </button>
        <button
          type="button"
          className={"step-chip" + (step === 2 ? " active" : step > 2 ? " done" : "")}
          aria-current={step === 2 ? "step" : undefined}
          onClick={() => onStepChange(2)}
        >
          {step > 2 ? "✓ " : ""}Step 2: Accounts &amp; Property
        </button>
        <button
          type="button"
          className={"step-chip" + (step === 3 ? " active" : "")}
          aria-current={step === 3 ? "step" : undefined}
          onClick={() => onStepChange(3)}
        >
          Step 3: Spending &amp; Income
        </button>
      </div>

      {step === 1 && (
        <div
          data-testid="intake-step-1"
          onBlur={(e) => {
            const id = (e.target as HTMLElement).id;
            const keyById: Record<string, string> = {
              "household-type": "household",
              "household-type-couple": "household",
              "birth-year-a": "birthYearA",
              "retire-age-a": "retireAgeA",
              "birth-year-b": "birthYearB",
              "retire-age-b": "retireAgeB",
              "home-state": "homeState",
            };
            const key = keyById[id];
            if (key) setTouched((prev) => (prev[key] ? prev : { ...prev, [key]: true }));
          }}
        >
          {householdAttempted && hasEarlyErrors && (
            <div
              ref={summaryRef}
              className="error-summary"
              role="alert"
              tabIndex={-1}
              data-testid="error-summary"
            >
              <strong>Check these answers before continuing</strong>
              <ul>
                {([
                  ["household", "household-type", earlyErrors.household],
                  ["birthYearA", "birth-year-a", earlyErrors.birthYearA],
                  ["retireAgeA", "retire-age-a", earlyErrors.retireAgeA],
                  ["birthYearB", "birth-year-b", earlyErrors.birthYearB],
                  ["retireAgeB", "retire-age-b", earlyErrors.retireAgeB],
                  ["homeState", "home-state", earlyErrors.homeState],
                ] as const).filter((item) => item[2]).map(([key, id, message]) => (
                  <li key={key}>
                    <a
                      href={"#" + id}
                      onClick={(e) => {
                        e.preventDefault();
                        document.getElementById(id)?.focus();
                      }}
                    >
                      {message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="takeaway-line" style={{ margin: "0 0 8px", fontSize: 13, fontWeight: 600 }}>Start with who the plan is for and where you live.</p>
          <p className="field-hint" data-testid="required-note">Fields marked * are required.</p>
          <fieldset className="field household-question" style={{ marginBottom: 14, border: 0, padding: 0 }}>
            <legend id="household-legend">Who is this plan for? <span aria-hidden="true">*</span></legend>
            <div className="household-options" role="radiogroup" aria-labelledby="household-legend" aria-required="true">
              <label className="household-option">
                <input
                  id="household-type"
                  type="radio"
                  name="household-type"
                  value="single"
                  checked={plan.household === "single"}
                  aria-required="true"
                  aria-invalid={(showError("household") && Boolean(householdErrors.household)) || undefined}
                  aria-describedby={showError("household") && householdErrors.household ? "household-type-error" : undefined}
                  onChange={() => {
                    const patch: Partial<PlanInput> = { household: "single", filingStatus: "Single" };
                    if (!plan.isSample && (!plan.personalSpending || (plan.spendingSource === "default" && (plan.personalSpending === 84000 || plan.personalSpending === 59000)))) {
                      patch.personalSpending = 59000;
                      patch.spendingPreset = "comfortable";
                      patch.spendingSource = "default";
                    }
                    onChange(patch);
                  }}
                />
                Just me
              </label>
              <label className="household-option">
                <input
                  id="household-type-couple"
                  type="radio"
                  name="household-type"
                  value="couple"
                  checked={plan.household === "couple"}
                  aria-required="true"
                  onChange={() => {
                    const patch: Partial<PlanInput> = { household: "couple", filingStatus: "Married filing jointly" };
                    if (!plan.isSample && (!plan.personalSpending || (plan.spendingSource === "default" && (plan.personalSpending === 84000 || plan.personalSpending === 59000)))) {
                      patch.personalSpending = 84000;
                      patch.spendingPreset = "comfortable";
                      patch.spendingSource = "default";
                    }
                    onChange(patch);
                  }}
                />
                Me and my spouse
              </label>
            </div>
            <div className="error-slot error-slot-small">{showError("household") && householdErrors.household && (
              <div className="field-error" id="household-type-error" role="alert">{householdErrors.household}</div>
            )}</div>
            {(plan.household === "single" || plan.household === "couple") && (
              <div className="field-hint" data-testid="filing-status-note">
                {plan.filingStatus === "Head of household"
                  ? "Filing as head of household."
                  : plan.filingStatus === "Single"
                  ? "Filing as Single."
                  : "Filing as Married filing jointly."}
              </div>
            )}
            {plan.household === "single" && (
              <div style={{ marginTop: 6 }}>
                {!filingChangeOpen && plan.filingStatus !== "Head of household" ? (
                  <button
                    type="button"
                    className="btn-link quiet-link"
                    data-testid="filing-status-change"
                    onClick={() => setFilingChangeOpen(true)}
                  >
                    Filing as head of household? Change
                  </button>
                ) : (
                  <div className="field" style={{ maxWidth: 360 }}>
                    <label htmlFor="filing-status">Tax filing status</label>
                    <select
                      id="filing-status"
                      value={plan.filingStatus || "Single"}
                      onChange={(e) => onChange({ filingStatus: e.target.value as FilingStatus })}
                    >
                      <option value="Single">Single</option>
                      <option value="Head of household">Head of household</option>
                    </select>
                    <div className="field-hint">
                      Choose Head of household if you are unmarried and support a dependent.
                    </div>
                  </div>
                )}
              </div>
            )}
          </fieldset>

          <div className="person-grid">
            <div className="person-card">
              <div className="person-head">
                <strong>You</strong>
                {!householdErrors.birthYearA && (
                  <span className="badge" title="Required minimum distributions from traditional retirement accounts">
                  Required withdrawals (RMD) start at age {rmdAgeA} ({plan.birthYearA + rmdAgeA})
                  </span>
                )}
              </div>
              <div className="grid-2">
                <div className="field">
                  <label htmlFor="birth-year-a">Your birth year <span aria-hidden="true">*</span></label>
                  <YearInput
                    id="birth-year-a"
                    onInvalidDraft={(invalid) => setInvalidBirthYears((prev) => prev.A === invalid ? prev : { ...prev, A: invalid })}
                    ariaRequired
                    keepInvalidDraft
                    value={plan.birthYearA}
                    min={1920}
                    max={startYear}
                    allowEmpty
                    placeholder="YYYY"
                    ariaLabel="Your birth year"
                    ariaInvalid={showError("birthYearA") && Boolean(householdErrors.birthYearA)}
                    describedBy={showError("birthYearA") && householdErrors.birthYearA ? "birth-year-a-error" : undefined}
                    onCommit={(year) => {
                      if (year !== plan.birthYearA && !(year == null && plan.birthYearA == null)) {
                        onChange({ birthYearA: draftBirthYear(year) });
                      }
                    }}
                  />
                <div className="error-slot">{showError("birthYearA") && (
                    <div
                      className="field-error"
                      id={"birth-year-a-error"}
                      role={householdErrors.birthYearA ? "alert" : undefined}
                      style={{ visibility: householdErrors.birthYearA ? "visible" : "hidden" }}
                    >{householdErrors.birthYearA || "Enter your birth year."}</div>
                  )}</div>
                </div>
                <div className="field">
                  <label htmlFor="retire-age-a">Your target retirement age <span aria-hidden="true">*</span></label>
                  <div className="age-input-wrap"><AgeInput
                      id="retire-age-a"
                      ariaRequired
                      value={plan.retireAgeA}
                      min={RETIREMENT_AGE_MIN}
                      max={RETIREMENT_AGE_MAX}
                      placeholder="For example, 62"
                      onCommit={(n) => onChange({ retireAgeA: n })}
                      onClear={plan.newPlanChoices ? () => onChange({ retireAgeA: null as unknown as number }) : undefined}
                      requiredError={showError("retireAgeA") ? householdErrors.retireAgeA : undefined}
                    /></div>
                </div>
              </div>
            </div>

            {isCouple && (
              <div className="person-card">
                <div className="person-head">
                  <strong>Your spouse</strong>
                  {!householdErrors.birthYearB && (
                    <span className="badge" title="Required minimum distributions from traditional retirement accounts">
                    Required withdrawals (RMD) start at age {rmdAgeB} ({plan.birthYearB + rmdAgeB})
                    </span>
                  )}
                </div>
                <div className="grid-2">
                  <div className="field">
                    <label htmlFor="birth-year-b">Your spouse's birth year <span aria-hidden="true">*</span></label>
                    <YearInput
                      id="birth-year-b"
                    onInvalidDraft={(invalid) => setInvalidBirthYears((prev) => prev.B === invalid ? prev : { ...prev, B: invalid })}
                    ariaRequired
                    keepInvalidDraft
                      value={plan.birthYearB}
                      min={1920}
                      max={startYear}
                      allowEmpty
                      placeholder="YYYY"
                      ariaLabel="Spouse birth year"
                      ariaInvalid={showError("birthYearB") && Boolean(householdErrors.birthYearB)}
                      describedBy={showError("birthYearB") && householdErrors.birthYearB ? "birth-year-b-error" : undefined}
                      onCommit={(year) => {
                        if (year !== plan.birthYearB && !(year == null && plan.birthYearB == null)) {
                          onChange({ birthYearB: draftBirthYear(year) });
                        }
                      }}
                    />
                  <div className="error-slot">{showError("birthYearB") && (
                    <div
                      className="field-error"
                      id={"birth-year-b-error"}
                      role={householdErrors.birthYearB ? "alert" : undefined}
                      style={{ visibility: householdErrors.birthYearB ? "visible" : "hidden" }}
                    >{householdErrors.birthYearB || "Enter your spouse's birth year."}</div>
                  )}</div>
                  </div>
                  <div className="field">
                    <label htmlFor="retire-age-b">Your spouse's target retirement age <span aria-hidden="true">*</span></label>
                    <div className="age-input-wrap"><AgeInput
                      id="retire-age-b"
                      ariaRequired
                      value={plan.retireAgeB}
                      min={RETIREMENT_AGE_MIN}
                      max={RETIREMENT_AGE_MAX}
                      placeholder="For example, 62"
                      onCommit={(n) => onChange({ retireAgeB: n })}
                      onClear={plan.newPlanChoices ? () => onChange({ retireAgeB: null as unknown as number }) : undefined}
                      requiredError={showError("retireAgeB") ? householdErrors.retireAgeB : undefined}
                    /></div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="grid-2" style={{ marginTop: 14 }}>
            <div className="field" data-testid="plan-to-age">
              <label htmlFor="intake-plan-to-a">Plan to age</label>
              <AgeInput
                id="intake-plan-to-a"
                value={plan.deathAgeA}
                min={65}
                max={105}
                onCommit={(n) => onChange({ deathAgeA: n })}
              />
              <div className="field-hint">Planning assumption for you. Change it if you like.</div>
              {plan.retireAgeA != null && plan.deathAgeA < plan.retireAgeA && (
                <div className="field-warn" role="status">This is before your retirement age. Check the age.</div>
              )}
            </div>
            {isCouple && (
              <div className="field" data-testid="spouse-plan-to-age">
                <label htmlFor="intake-plan-to-b">Plan to age (your spouse)</label>
                <AgeInput
                  id="intake-plan-to-b"
                  value={plan.deathAgeB}
                  min={65}
                  max={105}
                  onCommit={(n) => onChange({ deathAgeB: n })}
                />
                <div className="field-hint">Planning assumption for your spouse. Change it if you like.</div>
                {plan.retireAgeB != null && plan.deathAgeB < plan.retireAgeB && (
                  <div className="field-warn" role="status">This is before your spouse's retirement age. Check the age.</div>
                )}
              </div>
            )}
          </div>
          <p className="field-hint" style={{ marginTop: 8 }}>
            Required withdrawals are the minimum amounts the government eventually requires you to take from
            traditional retirement accounts.
          </p>

          <div className="field" style={{ marginTop: 14, maxWidth: 320 }}>
            <label htmlFor="home-state">Current Home State <span aria-hidden="true">*</span></label>
            <select
              id="home-state"
              aria-required="true"
              value={plan.homeState ?? ""}
              aria-invalid={(showError("homeState") && Boolean(householdErrors.homeState)) || undefined}
              aria-describedby={showError("homeState") && householdErrors.homeState ? "home-state-error" : undefined}
              onChange={(e) => {
                const value = e.target.value;
                if (!plan.homeState && value) {
                  const entry = getStateEntry(value);
                  onChange({
                    homeState: value,
                    propertyRegime: entry?.communityProperty === "statutory" ? "community" : "common_law",
                  });
                } else {
                  onChange({ homeState: value });
                }
              }}
            >
              <option value="">Choose…</option>
              {STATE_CATALOG.map((s) => (
                <option key={s.code} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="error-slot error-slot-small" style={{ maxWidth: 320 }}>{showError("homeState") && householdErrors.homeState && (
            <div>
              <div className="field-error" id="home-state-error" role="alert">{householdErrors.homeState}</div>
            </div>
          )}</div>

          <div className="row" style={{ marginTop: 18, justifyContent: "flex-end" }}>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="step-1-next"
              disabled={hasInvalidNumbers && !hasEarlyErrors}
              onClick={() => onStepChange(2)}
            >
              Continue to Accounts &amp; Property →
            </button>
          </div>

        </div>
      )}

      {step === 2 && (
        <div data-testid="intake-step-2">
          <p className="takeaway-line" style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600 }}>Add your savings by account type, and any property.</p>
          <h2 className="section-subhead">Accounts</h2>
          <div className="grid-2">
            <div className="field">
              <label htmlFor="pretax-a">Your Pre-Tax (401k / Traditional IRA)</label>
              <CurrencyInput
                id="pretax-a"
                value={plan.preTaxA}
                ariaLabel="Your Pre-Tax balance"
                step={50000}
                showSteppers={true}
                allowEmpty={false}
                testId="input-pretax-a"
                onChange={(v) => onChange({ preTaxA: v ?? 0 })}
              />
            </div>
            {isCouple && (
              <div className="field">
                <label htmlFor="pretax-b">Your Spouse&apos;s Pre-Tax (401k / Traditional IRA)</label>
                <CurrencyInput
                  id="pretax-b"
                  value={plan.preTaxB}
                  ariaLabel="Your Spouse's Pre-Tax balance"
                  step={50000}
                  showSteppers={true}
                  allowEmpty={false}
                  testId="input-pretax-b"
                  onChange={(v) => onChange({ preTaxB: v ?? 0 })}
                />
              </div>
            )}
          </div>
          {isCouple && combinedPreTax > 0 && (
            <div className="field-hint" style={{ marginBottom: 12 }} data-testid="combined-pretax">
              Combined pre-tax balance: <strong>{fmtUsd(combinedPreTax)}</strong>
            </div>
          )}

          <div className="grid-3">
            <div className="field">
              <label htmlFor="roth-bal">Roth IRA / Roth 401(k)</label>
              <CurrencyInput
                id="roth-bal"
                value={plan.rothBal}
                ariaLabel="Roth balance"
                step={25000}
                showSteppers={true}
                allowEmpty={false}
                testId="input-roth"
                onChange={(v) => onChange({ rothBal: v ?? 0 })}
              />
            </div>
            <div className="field">
              <label htmlFor="brok-bal">Taxable Brokerage</label>
              <CurrencyInput
                id="brok-bal"
                value={plan.brokerageBal}
                ariaLabel="Taxable brokerage balance"
                step={50000}
                showSteppers={true}
                allowEmpty={false}
                testId="input-brokerage"
                onChange={(v) => {
                  const nextBal = v ?? 0;
                  const patch: Partial<PlanInput> = { brokerageBal: nextBal };
                  if (plan.brokerageBasisMode === "estimate") {
                    const ratio =
                      plan.brokerageBasisPreset === "mostly_gains"
                        ? 0.35
                        : plan.brokerageBasisPreset === "recent_deposits"
                        ? 0.85
                        : 0.65;
                    patch.brokerageBasis = Math.round(nextBal * ratio);
                  }
                  onChange(patch);
                }}
              />
            </div>
            <div className="field">
              <label htmlFor="cash-bal">Cash / High-Yield / T-Bills</label>
              <CurrencyInput
                id="cash-bal"
                value={plan.cashBal}
                ariaLabel="Cash balance"
                step={25000}
                showSteppers={true}
                allowEmpty={false}
                testId="input-cash"
                onChange={(v) => onChange({ cashBal: v ?? 0 })}
              />
            </div>
          </div>

          <CostBasisField
            idPrefix="brok"
            balance={plan.brokerageBal}
            mode={plan.brokerageBasisMode ?? "estimate"}
            preset={plan.brokerageBasisPreset ?? "mixed"}
            exactBasis={plan.brokerageBasis}
            onChange={({ mode, preset, basis }) =>
              onChange({
                brokerageBasisMode: mode,
                brokerageBasisPreset: preset,
                brokerageBasis: basis,
              })
            }
          />


          <div className="optional-accounts-block" style={{ marginTop: 18 }}>
            <div className="section-mini-head">Optional accounts</div>
            <div className="addon-chip-row">
              {!hsaOpen && (
                <AddOnChip
                  label="+ Add an HSA"
                  testId="chip-hsa"
                  onAdd={() =>
                    onChange({
                      hsa: plan.hsa ?? {
                        balanceA: 0,
                        balanceB: 0,
                        annualContribA: 0,
                        annualContribB: 0,
                        coverageType: isCouple ? "family" : "self",
                        useForMedicalInRetirement: true,
                      },
                      intakeAdded: { ...(plan.intakeAdded || {}), hsa: true },
                    })
                  }
                />
              )}
              {!iraBasisOpen && (
                <AddOnChip
                  label="+ Add after-tax IRA basis"
                  testId="chip-ira-basis"
                  onAdd={() =>
                    onChange({
                      intakeAdded: { ...(plan.intakeAdded || {}), iraBasis: true },
                    })
                  }
                />
              )}
              {stillWorking && !contribsOpen && (
                <AddOnChip
                  label="+ Add retirement contributions until you retire"
                  testId="chip-contributions"
                  onAdd={() =>
                    onChange({
                      intakeAdded: { ...(plan.intakeAdded || {}), contributions: true },
                    })
                  }
                />
              )}
            </div>

            {!stillWorking && hasContribData && !showContribsAnyway && (
              <div className="info-banner" role="status" style={{ marginTop: 8 }}>
                <span>
                  {isCouple
                    ? "You're both at or past your retirement ages, so retirement contributions aren't used. We kept what you entered."
                    : "You're at or past your retirement age, so retirement contributions aren't used. We kept what you entered."}
                </span>
                <button type="button" className="btn-link" onClick={() => setShowContribsAnyway(true)}>
                  Show anyway
                </button>
              </div>
            )}

            {hsaOpen && (
              <HsaCard
                hsa={plan.hsa}
                household={plan.household}
                birthYearA={plan.birthYearA}
                birthYearB={plan.birthYearB}
                activeState={plan.homeState}
                context="intake"
                onChange={(hsa) => onChange({ hsa })}
                onRemove={() =>
                  onChange({
                    hsa: undefined,
                    intakeAdded: { ...(plan.intakeAdded || {}), hsa: false },
                  })
                }
              />
            )}

            {iraBasisOpen && (
              <IraBasisCard
                household={plan.household}
                iraBasisA={plan.iraBasisA}
                iraBasisB={plan.iraBasisB}
                context="intake"
                onChange={(patch) => onChange(patch)}
                onRemove={() =>
                  onChange({
                    iraBasisA: 0,
                    iraBasisB: 0,
                    intakeAdded: { ...(plan.intakeAdded || {}), iraBasis: false },
                  })
                }
              />
            )}

            {(stillWorking || showContribsAnyway) && contribsOpen && (
              <ContributionsCard
                plan={plan}
                context="intake"
                onChange={onChange}
                onRemove={() =>
                  onChange({
                    contribPreTaxA: 0,
                    contribPreTaxB: 0,
                    employerMatchA: 0,
                    employerMatchB: 0,
                    contribRothA: 0,
                    contribRothB: 0,
                    contribBrokerage: 0,
                    intakeAdded: { ...(plan.intakeAdded || {}), contributions: false },
                  })
                }
              />
            )}
          </div>

          <h2 className="section-subhead" style={{ marginTop: 22 }}>
            Property &amp; major assets
          </h2>
          <PropertyList
            properties={props}
            homeState={plan.homeState}
            propertyRegime={plan.propertyRegime}
            filingStatus={plan.filingStatus}
            onChange={(nextProps) =>
              onChange({
                properties: nextProps,
                showHomeFields: nextProps.length > 0,
              })
            }
          />

          <div className="row" style={{ marginTop: 18 }}>
            <button type="button" className="btn" onClick={() => onStepChange(1)}>
              ← Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="step-2-next"
              disabled={hasInvalidNumbers && !hasEarlyErrors}
              onClick={() => onStepChange(3)}
            >
              Continue to Spending &amp; Income →
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div data-testid="intake-step-3">
          <p className="takeaway-line" style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 600 }}>Add what you spend and the income you expect, including Social Security.</p>
          {claimAttempted && hasHouseholdErrors && (
            <div className="alert-warn" role="alert" style={{ marginBottom: 12 }} data-testid="step3-error-summary">
              <strong>Please fix the following before continuing:</strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {Object.values(householdErrors).map((msg) => <li key={msg}>{msg}</li>)}
              </ul>
            </div>
          )}
          <SpendingPresets
            household={plan.household}
            amount={plan.personalSpending}
            selectedPreset={plan.spendingPreset}
            spendingSource={plan.spendingSource}
            error={spendingError}
            restoredNote={restoredSpendingNote}
            migrationNote={plan.migratedSpendingNote}
            onDismissMigrationNote={() => onChange({ migratedSpendingNote: null })}
            onChange={(patch) => {
              setSpendingError(null);
              onChange(patch);
            }}
          />

          <div style={{ marginTop: 14 }}>
            <PreMedicareCallout
              plan={plan}
              context="intake"
              usedEstimatedBenchmark={usedEstimatedBenchmark}
              onChange={onChange}
            />
          </div>

          {mortgagedProps.length > 0 && (
            <div className="info-note" style={{ marginTop: 12 }} data-testid="step3-mortgage-summary">
              Mortgage payments: <strong>{fmtUsd(totalAnnualMortgage)}/yr</strong> across{" "}
              {mortgagedProps.length} {mortgagedProps.length === 1 ? "property" : "properties"}
              {maxPayoffYear > 0 ? ` until ${maxPayoffYear}` : ""}.{" "}
              <button type="button" className="btn-link" onClick={() => onStepChange(2)}>
                Edit in Step 2
              </button>
            </div>
          )}

          {stillWorking && (
            <div style={{ marginTop: 16 }} data-testid="wages-group">
              <h3 className="section-subhead" style={{ fontSize: 13, marginBottom: 8 }}>Pay from work (stops when you retire)</h3>
              <div className={isCouple ? "grid-2" : "form-grid-1"}>
                <div className="field">
                  <label htmlFor="wages-a">
                    Your yearly pay from work{" "}
                    <InfoPopover symbol="?" label="What counts as pay from work?">
                      Salary or wages from a job. We count it each year until you reach the retirement age you entered in Step 1, then it stops. Not a pension.
                    </InfoPopover>
                  </label>
                  <CurrencyInput
                    id="wages-a"
                    value={plan.preRetireWagesA}
                    ariaLabel="Your yearly pay from work"
                    step={10000}
                    suffix="/yr"
                    allowEmpty={false}
                    onChange={(v) => onChange({ preRetireWagesA: v ?? 0 })}
                  />
                  {plan.retireAgeA <= curAgeA && (
                    <div className="field-hint">Already retired? Leave this at $0.</div>
                  )}
                </div>
                {isCouple && (
                  <div className="field">
                    <label htmlFor="wages-b">
                      Your spouse&apos;s yearly pay from work{" "}
                      <InfoPopover symbol="?" label="What counts as your spouse's pay from work?">
                        Your spouse&apos;s salary or wages from a job. We count it until your spouse reaches their retirement age, then it stops. Not a pension.
                      </InfoPopover>
                    </label>
                    <CurrencyInput
                      id="wages-b"
                      value={plan.preRetireWagesB}
                      ariaLabel="Your spouse's yearly pay from work"
                      step={10000}
                      suffix="/yr"
                      allowEmpty={false}
                      onChange={(v) => onChange({ preRetireWagesB: v ?? 0 })}
                    />
                    {plan.retireAgeB <= curAgeB && (
                      <div className="field-hint">Already retired? Leave this at $0.</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          <div style={{ marginTop: 16 }} data-testid="other-income-group">
            <h3 className="section-subhead" style={{ fontSize: 13, marginBottom: 8 }}>Income that continues (every year, for life)</h3>
            <div className="field" style={{ maxWidth: 420 }}>
              <label htmlFor="other-income">
                Other yearly income, such as rent, royalties, or business{" "}
                <InfoPopover symbol="?" label="What counts as other yearly income?">
                  Income that keeps coming every year for life, even after you retire. Enter today&apos;s amount; we raise it each year with inflation (2.5% a year). Business income entered here is taxed as regular income, and we don&apos;t add self-employment tax. Don&apos;t include job pay, pensions, or Social Security here. For part-time work that ends in a set year, use &ldquo;Part-time or bridge income&rdquo; under &ldquo;Anything else we should know?&rdquo;.
                </InfoPopover>
              </label>
              <CurrencyInput
                id="other-income"
                value={plan.otherIncome}
                ariaLabel="Other yearly income, such as rent, royalties, or business"
                step={5000}
                suffix="/yr"
                allowEmpty={false}
                onChange={(v) => onChange({ otherIncome: v ?? 0 })}
              />
              <div className="field-hint">Pensions and Social Security go in the section below.</div>
            </div>
          </div>


          <div className="retirement-income-block" style={{ marginTop: 20 }}>
            <h2 className="section-subhead" style={{ marginBottom: 6 }}>
              Retirement Income
            </h2>
            <SocialSecurityBlock
              plan={plan}
              context="intake"
              onChange={onChange}
              claimErrors={claimAttempted ? { A: householdErrors.ssClaimAgeA, B: householdErrors.ssClaimAgeB } : undefined}
            />
            <div style={{ marginTop: 12 }}>
              <PensionList
                pensions={plan.pensions ?? []}
                plan={plan}
                context="intake"
                migrationNote={plan.migratedPensionNote}
                onDismissMigrationNote={() => onChange({ migratedPensionNote: null })}
                onChange={(pensions) => onChange({ pensions })}
              />
            </div>
          </div>

          <div style={{ marginTop: 18 }}>
            <OptionalExtrasDrawer plan={plan} context="intake" onChange={onChange} />
          </div>

          <div className="assume-box" data-testid="assumed-box">
            <strong>What we assumed for you (editable anytime in Refine Plan)</strong>
            <p className="field-hint" data-testid="assumptions-note" style={{ margin: "6px 0" }}>
              These are starting assumptions; adjust if you like.
            </p>
            <ul>
              {stateHohDisclosures(plan).map((note) => <li key={note} data-testid="intake-state-hoh">{note}</li>)}
              <li>Investment growth (default): 6.0% a year, before inflation.</li>
              <li>Cash interest (default): 3.5% a year.</li>
              <li>Inflation (default): 2.5% a year.</li>
              <li>Today&apos;s dollars: future amounts and lifetime taxes are adjusted for 2.5% inflation a year.</li>
              <li>{plan.strategy === "balanced" ? "Strategy (default): " : "Strategy: "}{STRATEGIES.find((strategy) => strategy.id === plan.strategy)?.name}.</li>
              <li>
                Tax rules: Federal income taxes under current law for 2026 and 2027; extra Medicare charges based on
                income from two years earlier; required withdrawals from traditional retirement accounts; and Washington
                taxes on estates, investment gains, and property sales, plus Washington's 9.9% income tax starting in 2028.
              </li>
              <li>
                {!plan.ssEnabled && plan.ssMode === "unknown"
                  ? "Social Security: not counted yet (counts as $0)."
                  : !plan.ssEnabled
                  ? "Social Security: left out of this plan. Your amounts are saved."
                  : (plan.ssBenefitA || 0) > 0 || (isCouple && (plan.ssBenefitB || 0) > 0)
                  ? isCouple
                    ? `Social Security: included, starting at ${plan.ssClaimAgeA ?? "an age you still need to choose"} for you and ${plan.ssClaimAgeB ?? "an age you still need to choose"} for your spouse (change above).`
                    : `Social Security: included, starting at ${plan.ssClaimAgeA ?? "an age you still need to choose"} (change above).`
                  : "Social Security: included, but no estimate entered yet (counts as $0)."}
              </li>
              <li>
                {isCouple
                  ? `Plan to age: ${plan.deathAgeA} / ${plan.deathAgeB}.`
                  : `Plan to age: ${plan.deathAgeA}.`}
              </li>
              <li>
                Heirs (default: 2): {plan.beneficiaryCount} {plan.beneficiaryCount === 1 ? "person" : "people"}, sharing inherited Traditional IRAs over 10 years.
                {" "}Heirs' tax rates (defaults: 32% federal and 0% state): {plan.heirFedRate}% federal / {plan.heirStateRate}% state.
              </li>
            </ul>
          </div>

          <div className="row" style={{ marginTop: 18 }}>
            <button type="button" className="btn" onClick={() => onStepChange(2)}>
              ← Back
            </button>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="finish-intake-btn"
              disabled={hasInvalidNumbers && !hasHouseholdErrors}
              onClick={handleFinish}
            >
              View Optimization Dashboard →
            </button>
          </div>
        </div>
      )}
      {hasInvalidNumbers && !(
        plan.newPlanChoices && (
          plan.retireAgeA == null || (isCouple && plan.retireAgeB == null)
        )
      ) && (
        <div className="field-error" role="status" data-testid="intake-number-error" style={{ marginTop: 10 }}>
          Correct the highlighted numbers before continuing.
          {invalidRetirement && step !== 1 && (
            <>
              {" "}
              <button type="button" className="btn-link" onClick={() => requestStepChange(1)}>
                Fix retirement age in Step 1
              </button>
            </>
          )}
        </div>
      )}
    </section>
    </NumberValidationContext.Provider>
  );
};
