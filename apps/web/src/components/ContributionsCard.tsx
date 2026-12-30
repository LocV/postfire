import React, { useState } from "react";
import type { PlanInput } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { EffectCue } from "./EffectCue";

export interface ContributionsCardProps {
  plan: PlanInput;
  context: "intake" | "refine";
  onChange: (patch: Partial<PlanInput>) => void;
  onRemove: () => void;
}

export const ContributionsCard: React.FC<ContributionsCardProps> = ({
  plan,
  context,
  onChange,
  onRemove,
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isCouple = plan.household === "couple";
  const hasValues =
    (plan.contribPreTaxA || 0) > 0 ||
    (plan.employerMatchA || 0) > 0 ||
    (plan.contribRothA || 0) > 0 ||
    (plan.contribPreTaxB || 0) > 0 ||
    (plan.employerMatchB || 0) > 0 ||
    (plan.contribRothB || 0) > 0 ||
    (plan.contribBrokerage || 0) > 0;

  const gridCls = context === "refine" ? "form-grid-1" : "form-grid-3";

  return (
    <div className="optional-card" data-testid="contributions-card">
      <div className="optional-card-head">
        <div className="optional-card-title">Retirement contributions until you retire</div>
        {!confirmRemove ? (
          <button
            type="button"
            className="btn-link danger-link"
            onClick={() => {
              if (hasValues) setConfirmRemove(true);
              else onRemove();
            }}
          >
            Remove
          </button>
        ) : (
          <div className="inline-confirm" role="alert">
            <span>Remove retirement contributions?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className="sub-group-title">You</div>
      <div className={gridCls}>
        <div className="field">
          <label htmlFor={`${context}-c-pretax-a`}>Your yearly pre-tax contribution</label>
          <CurrencyInput
            id={`${context}-c-pretax-a`}
            value={plan.contribPreTaxA || null}
            onChange={(v) => onChange({ contribPreTaxA: v ?? 0 })}
            ariaLabel="Your yearly pre-tax contribution"
            suffix="/yr"
          />
        </div>
        <div className="field">
          <label htmlFor={`${context}-c-match-a`}>Your employer match</label>
          <CurrencyInput
            id={`${context}-c-match-a`}
            value={plan.employerMatchA || null}
            onChange={(v) => onChange({ employerMatchA: v ?? 0 })}
            ariaLabel="Your employer match"
            suffix="/yr"
          />
        </div>
        <div className="field">
          <label htmlFor={`${context}-c-roth-a`}>Your yearly Roth contribution</label>
          <CurrencyInput
            id={`${context}-c-roth-a`}
            value={plan.contribRothA || null}
            onChange={(v) => onChange({ contribRothA: v ?? 0 })}
            ariaLabel="Your yearly Roth contribution"
            suffix="/yr"
          />
        </div>
      </div>

      {isCouple && (
        <>
          <div className="sub-group-title" style={{ marginTop: 10 }}>Your spouse</div>
          <div className={gridCls}>
            <div className="field">
              <label htmlFor={`${context}-c-pretax-b`}>Your spouse&apos;s yearly pre-tax contribution</label>
              <CurrencyInput
                id={`${context}-c-pretax-b`}
                value={plan.contribPreTaxB || null}
                onChange={(v) => onChange({ contribPreTaxB: v ?? 0 })}
                ariaLabel="Your spouse's yearly pre-tax contribution"
                suffix="/yr"
              />
            </div>
            <div className="field">
              <label htmlFor={`${context}-c-match-b`}>Your spouse&apos;s employer match</label>
              <CurrencyInput
                id={`${context}-c-match-b`}
                value={plan.employerMatchB || null}
                onChange={(v) => onChange({ employerMatchB: v ?? 0 })}
                ariaLabel="Your spouse's employer match"
                suffix="/yr"
              />
            </div>
            <div className="field">
              <label htmlFor={`${context}-c-roth-b`}>Your spouse&apos;s yearly Roth contribution</label>
              <CurrencyInput
                id={`${context}-c-roth-b`}
                value={plan.contribRothB || null}
                onChange={(v) => onChange({ contribRothB: v ?? 0 })}
                ariaLabel="Your spouse's yearly Roth contribution"
                suffix="/yr"
              />
            </div>
          </div>
        </>
      )}

      <div className="field" style={{ marginTop: 10 }}>
        <label htmlFor={`${context}-c-brok`}>Yearly taxable brokerage savings</label>
        <CurrencyInput
          id={`${context}-c-brok`}
          value={plan.contribBrokerage || null}
          onChange={(v) => onChange({ contribBrokerage: v ?? 0 })}
          ariaLabel="Yearly taxable brokerage savings"
          suffix="/yr"
        />
      </div>

      <div className="field-hint">
        Enter what you put in and any employer match separately. Each person&apos;s contributions stop when that person retires; brokerage savings stop when the last of you retires.
      </div>
      <EffectCue context={context} />
    </div>
  );
};
