import React from "react";
import type { PlanInput } from "@fire/engine";
import { SocialSecurityCard } from "./SocialSecurityCard";

export interface SocialSecurityBlockProps {
  plan: PlanInput;
  context: "intake" | "refine";
  onChange: (patch: Partial<PlanInput>) => void;
  claimErrors?: { A?: string; B?: string };
}

export const SocialSecurityBlock: React.FC<SocialSecurityBlockProps> = ({
  plan,
  context,
  onChange,
  claimErrors,
}) => {
  const isCouple = plan.household === "couple";
  const bothBlank =
    (plan.ssBenefitA || 0) <= 0 && (!isCouple || (plan.ssBenefitB || 0) <= 0);

  if (!plan.ssEnabled) {
    return (
      <div className="ss-opted-out" data-testid="ss-opted-out">
        <span>Social Security is left out of this plan. Your amounts are saved.</span>
        <button
          type="button"
          className="btn-link"
          data-testid="ss-include-btn"
          onClick={() => onChange({ ssEnabled: true })}
        >
          Include Social Security
        </button>
      </div>
    );
  }

  return (
    <div className="ss-block" data-testid="ss-block">
      <div className="ss-block-sub">
        Social Security is included. Add your estimate from SSA.gov, or leave it blank for now.
      </div>
      <div className={context === "refine" || !isCouple ? "form-grid-1" : "form-grid-2"}>
        <SocialSecurityCard
          person="A"
          household={plan.household}
          annualFraBenefit={plan.ssBenefitA || 0}
          claimAge={plan.ssClaimAgeA == null && plan.newPlanChoices ? null : plan.ssClaimAgeA || 70}
          requiredError={claimErrors?.A}
          birthYear={plan.birthYearA}
          context={context}
          onChange={(p) =>
            onChange({
              ...(p.annualFraBenefit !== undefined ? { ssBenefitA: p.annualFraBenefit } : {}),
              ...(p.claimAge !== undefined ? { ssClaimAgeA: p.claimAge } : {}),
            })
          }
        />
        {isCouple && (
          <SocialSecurityCard
            person="B"
            household={plan.household}
            annualFraBenefit={plan.ssBenefitB || 0}
            claimAge={plan.ssClaimAgeB == null && plan.newPlanChoices ? null : plan.ssClaimAgeB || 70}
            requiredError={claimErrors?.B}
            birthYear={plan.birthYearB}
            context={context}
            onChange={(p) =>
              onChange({
                ...(p.annualFraBenefit !== undefined ? { ssBenefitB: p.annualFraBenefit } : {}),
                ...(p.claimAge !== undefined ? { ssClaimAgeB: p.claimAge } : {}),
              })
            }
          />
        )}
      </div>
      {bothBlank && (
        <div className="field-hint" style={{ marginTop: 6 }} role="status">
          No estimate yet — Social Security counts as $0 until you add one.
        </div>
      )}
      <div style={{ marginTop: 6 }}>
        <button
          type="button"
          className="btn-link muted-link"
          data-testid="ss-optout-btn"
          onClick={() => onChange({ ssEnabled: false })}
        >
          I don&apos;t expect Social Security
        </button>
      </div>
    </div>
  );
};
