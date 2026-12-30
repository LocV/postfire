import React, { useState } from "react";
import type { HouseholdType } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { EffectCue } from "./EffectCue";

export interface IraBasisCardProps {
  household: HouseholdType;
  iraBasisA: number;
  iraBasisB: number;
  context: "intake" | "refine";
  onChange: (patch: { iraBasisA?: number; iraBasisB?: number }) => void;
  onRemove: () => void;
}

export const IraBasisCard: React.FC<IraBasisCardProps> = ({
  household,
  iraBasisA,
  iraBasisB,
  context,
  onChange,
  onRemove,
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isCouple = household === "couple";
  const hasValues = (iraBasisA || 0) > 0 || (isCouple && (iraBasisB || 0) > 0);

  return (
    <div className="optional-card" data-testid="ira-basis-card">
      <div className="optional-card-head">
        <div className="optional-card-title">After-tax IRA basis</div>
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
            <span>Remove after-tax IRA basis?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className={context === "refine" ? "form-grid-1" : "form-grid-2"}>
        <div className="field">
          <label htmlFor={`${context}-ira-basis-a`}>Your after-tax IRA basis</label>
          <CurrencyInput
            id={`${context}-ira-basis-a`}
            value={iraBasisA || null}
            onChange={(v) => onChange({ iraBasisA: v ?? 0 })}
            ariaLabel="Your after-tax IRA basis"
          />
        </div>
        {isCouple && (
          <div className="field">
            <label htmlFor={`${context}-ira-basis-b`}>Your spouse&apos;s after-tax IRA basis</label>
            <CurrencyInput
              id={`${context}-ira-basis-b`}
              value={iraBasisB || null}
              onChange={(v) => onChange({ iraBasisB: v ?? 0 })}
              ariaLabel="Your spouse's after-tax IRA basis"
            />
          </div>
        )}
      </div>

      <div className="field-hint">
        Made backdoor Roth contributions? The after-tax amount you reported on IRS Form 8606 is your basis. It lowers the tax on future Roth conversions and withdrawals.
      </div>
      <div className="field-hint" style={{ marginTop: 4 }}>
        Workplace 401(k) balances are currently grouped with Traditional IRAs in this estimate; if you have both, your actual taxable conversion share may be lower.
      </div>
      <EffectCue context={context} />
    </div>
  );
};
