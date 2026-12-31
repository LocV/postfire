import React from "react";
import type { PlanInput } from "@fire/engine";
import { SocialSecurityCard } from "./SocialSecurityCard";

export interface SocialSecurityBlockProps {
  plan: PlanInput;
  context: "intake" | "refine";
  onChange: (patch: Partial<PlanInput>) => void;
  claimErrors?: { A?: string; B?: string };
}

export function resolveSsMode(plan: PlanInput): "estimate" | "unknown" | "none" {
  if (plan.ssMode === "estimate" || plan.ssMode === "unknown" || plan.ssMode === "none") {
    return plan.ssMode;
  }
  return plan.ssEnabled ? "estimate" : "none";
}

export const SocialSecurityBlock: React.FC<SocialSecurityBlockProps> = ({
  plan,
  context,
  onChange,
  claimErrors,
}) => {
  const isCouple = plan.household === "couple";
  const mode = resolveSsMode(plan);

  const selectMode = (next: "estimate" | "unknown" | "none") => {
    if (next === "estimate") {
      onChange({ ssEnabled: true, ssMode: "estimate" });
    } else if (next === "unknown") {
      onChange({ ssEnabled: false, ssMode: "unknown" });
    } else {
      onChange({ ssEnabled: false, ssMode: "none" });
    }
  };

  return (
    <div className="ss-block" data-testid="ss-block">
      <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Social Security</div>
      <div className="ss-mode-group" role="radiogroup" aria-label="Social Security">
        <button
          type="button"
          role="radio"
          aria-checked={mode === "estimate"}
          className={"ss-mode-btn" + (mode === "estimate" ? " active" : "")}
          data-testid="ss-mode-estimate"
          onClick={() => selectMode("estimate")}
        >
          Enter my estimate
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "unknown"}
          className={"ss-mode-btn" + (mode === "unknown" ? " active" : "")}
          data-testid="ss-mode-unknown"
          onClick={() => selectMode("unknown")}
        >
          I don&apos;t know yet
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === "none"}
          className={"ss-mode-btn" + (mode === "none" ? " active" : "")}
          data-testid="ss-mode-none"
          onClick={() => selectMode("none")}
        >
          I don&apos;t expect Social Security
        </button>
      </div>

      {mode === "estimate" && (
        <>
          <div className="ss-block-sub" style={{ marginTop: 8 }}>
            Use the amount from your SSA.gov statement, at full retirement age.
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
                  ssEnabled: true,
                  ssMode: "estimate",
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
                    ssEnabled: true,
                    ssMode: "estimate",
                    ...(p.annualFraBenefit !== undefined ? { ssBenefitB: p.annualFraBenefit } : {}),
                    ...(p.claimAge !== undefined ? { ssClaimAgeB: p.claimAge } : {}),
                  })
                }
              />
            )}
          </div>
        </>
      )}

      {mode === "unknown" && (
        <div className="ss-opted-out" data-testid="ss-unknown-note" style={{ marginTop: 8 }}>
          <span>
            No problem. We&apos;ll count Social Security as $0 for now and remind you to add it later.
            Until then, your later-year taxes and the value of Roth conversions may be understated.
          </span>
        </div>
      )}

      {mode === "none" && (
        <div className="ss-opted-out" data-testid="ss-opted-out" style={{ marginTop: 8 }}>
          <span>Social Security is left out of this plan. Your amounts are saved.</span>
        </div>
      )}
    </div>
  );
};
