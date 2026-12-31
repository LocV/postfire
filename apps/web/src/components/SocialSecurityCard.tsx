import { usePlanYear } from "../utils/planYearContext";
import React, { useState } from "react";
import { AgeInput } from "./NumberInput";
import { ssBenefitAtClaimAge, ssFullRetirementAge, type HouseholdType } from "@fire/engine";
import { PeriodAmountInput } from "./PeriodAmountInput";
import { PillGroup } from "./PillGroup";
import { fmtUsd } from "../utils/format";

export interface SocialSecurityCardProps {
  person: "A" | "B";
  household: HouseholdType;
  annualFraBenefit: number;
  claimAge: number | null;
  requiredError?: string;
  birthYear: number;
  planStartYear?: number;
  context: "intake" | "refine";
  onChange: (patch: { annualFraBenefit?: number; claimAge?: number }) => void;
}

export const SocialSecurityCard: React.FC<SocialSecurityCardProps> = ({
  person,
  annualFraBenefit,
  claimAge,
  requiredError,
  birthYear,
  planStartYear: explicitPlanYear,
  context,
  onChange,
}) => {
  const contextYear = usePlanYear();
  const planStartYear = explicitPlanYear ?? contextYear;
  const isPreset = claimAge === 62 || claimAge === 67 || claimAge === 70;
  const [otherMode, setOtherMode] = useState(!isPreset && claimAge != null);
  const title = person === "A" ? "Your Social Security" : "Your spouse's Social Security";
  const currentAge = planStartYear - birthYear;
  const fra = ssFullRetirementAge(birthYear);
  const annualAtClaim =
    annualFraBenefit > 0 && claimAge != null ? Math.round(ssBenefitAtClaimAge(annualFraBenefit, claimAge, fra)) : 0;
  const monthlyAtClaim = Math.round(annualAtClaim / 12);

  const selectedPill: string | null = otherMode ? "other" : claimAge == null ? null : !isPreset ? "other" : String(claimAge);

  return (
    <div className="ss-card" data-testid={`ss-card-${person.toLowerCase()}`}>
      <div className="ss-card-title">{title}</div>

      <div className="field">
        <label htmlFor={`${context}-ss-amt-${person}`}>{person === "A" ? "Your own estimated benefit" : "Your spouse's estimated benefit"}</label>
        <PeriodAmountInput
          id={`${context}-ss-amt-${person}`}
          annualValue={annualFraBenefit || null}
          onAnnualChange={(annual) => onChange({ annualFraBenefit: annual ?? 0 })}
          ariaLabel={`${title} own estimated benefit`}
          testId={`ss-amount-${person.toLowerCase()}`}
        />
        <div className="field-hint">
          From your SSA.gov statement — your estimate at full retirement age
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <PillGroup
          label="Claiming age"
          idPrefix={`${context}-ss-claim-${person}`}
          value={selectedPill}
          describedBy={requiredError ? context + "-ss-claim-" + person + "-error" : undefined}
          options={[
            { value: "62", label: "62" },
            { value: "67", label: "67" },
            { value: "70", label: "70" },
            { value: "other", label: "Other age" },
          ]}
          onChange={(val) => {
            if (val === "other") {
              setOtherMode(true);
            } else {
              setOtherMode(false);
              onChange({ claimAge: Number(val) });
            }
          }}
        />
        {claimAge == null && !otherMode && !requiredError && (
          <div className="field-hint">Choose the age when you'll claim Social Security.</div>
        )}
        {requiredError && (
          <div className="field-error" role="alert" id={context + "-ss-claim-" + person + "-error"}>{requiredError}</div>
        )}
        {(otherMode || (claimAge != null && !isPreset)) && (
          <div className="field" style={{ marginTop: 8, maxWidth: 160 }}>
            <label htmlFor={`${context}-ss-other-age-${person}`}>Custom claiming age (62–70)</label>
            <AgeInput id={`${context}-ss-other-age-${person}`} value={claimAge} min={62} max={70} onCommit={(n) => onChange({ claimAge: n })} />
          </div>
        )}
      </div>

      {annualAtClaim > 0 && (
        <div className="field-hint" style={{ marginTop: 8 }} aria-live="polite">
          {person === "A" ? "Your own estimated benefit" : "Your spouse's estimated benefit"} starting at {claimAge}: about{" "}
          <strong>{fmtUsd(monthlyAtClaim)}/mo</strong> ({fmtUsd(annualAtClaim)}/yr).
        </div>
      )}

      {annualFraBenefit > 0 && claimAge != null && currentAge > claimAge && (
        <div className="field-hint" style={{ marginTop: 4 }}>
          You&apos;re already past this age, so the plan starts Social Security in {planStartYear}.
        </div>
      )}
    </div>
  );
};
