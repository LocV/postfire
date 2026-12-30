import React, { useState } from "react";
import { getHsaLimits, normalizeStateCode, type HouseholdType, type HsaConfig } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { PillGroup } from "./PillGroup";
import { EffectCue } from "./EffectCue";
import { fmtUsd } from "../utils/format";
import { usePlanYear } from "../utils/planYearContext";

export interface HsaCardProps {
  hsa: HsaConfig | undefined;
  household: HouseholdType;
  birthYearA: number;
  birthYearB: number;
  activeState: string;
  planYear?: number;
  context: "intake" | "refine";
  onChange: (next: HsaConfig) => void;
  onRemove: () => void;
}

export const HsaCard: React.FC<HsaCardProps> = ({
  hsa,
  household,
  birthYearA,
  birthYearB,
  activeState,
  planYear: explicitPlanYear,
  context,
  onChange,
  onRemove,
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isCouple = household === "couple";
  const cfg: HsaConfig = hsa ?? {
    balanceA: 0,
    balanceB: 0,
    annualContribA: 0,
    annualContribB: 0,
    coverageType: isCouple ? "family" : "self",
    useForMedicalInRetirement: true,
  };

  const contextYear = usePlanYear();
  const planYear = explicitPlanYear ?? contextYear;
  const limits = getHsaLimits(planYear);
  const ageA = birthYearA == null ? 0 : planYear - birthYearA;
  const ageB = birthYearB == null ? 0 : planYear - birthYearB;
  const baseLimit = cfg.coverageType === "family" ? limits.family : limits.self;
  const limitLabel = cfg.coverageType === "family" ? "family" : "self-only";
  const capA = baseLimit + (ageA >= 55 ? limits.catchup55 : 0);
  const capB = baseLimit + (ageB >= 55 ? limits.catchup55 : 0);
  const stateCode = normalizeStateCode(activeState);

  const hasValues =
    cfg.balanceA > 0 || cfg.balanceB > 0 || cfg.annualContribA > 0 || cfg.annualContribB > 0;

  const update = (patch: Partial<HsaConfig>) => onChange({ ...cfg, ...patch });

  return (
    <div className="optional-card" data-testid="hsa-card">
      <div className="optional-card-head">
        <div className="optional-card-title">Health Savings Account (HSA)</div>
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
            <span>Remove HSA details?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>

      {context === "refine" && (
        <div style={{ marginBottom: 10 }}>
          <PillGroup
            label="HSA coverage"
            idPrefix="hsa-cov"
            value={cfg.coverageType}
            options={[
              { value: "family", label: "Family" },
              { value: "self", label: "Self-only" },
            ]}
            onChange={(coverageType) => update({ coverageType })}
          />
        </div>
      )}

      <div className={context === "refine" ? "form-grid-1" : "form-grid-2"}>
        <div className="field">
          <label htmlFor={`${context}-hsa-bal-a`}>Your HSA balance</label>
          <CurrencyInput
            id={`${context}-hsa-bal-a`}
            value={cfg.balanceA || null}
            onChange={(v) => update({ balanceA: v ?? 0 })}
            ariaLabel="Your HSA balance"
          />
        </div>
        <div className="field">
          <label htmlFor={`${context}-hsa-contrib-a`}>Your yearly HSA contribution until Medicare</label>
          <CurrencyInput
            id={`${context}-hsa-contrib-a`}
            value={cfg.annualContribA || null}
            onChange={(v) => update({ annualContribA: v ?? 0 })}
            ariaLabel="Your yearly HSA contribution until Medicare"
            suffix="/yr"
            step={500}
          />
          {cfg.annualContribA > capA && (
            <div className="field-warn" role="status">
              That&apos;s above the {planYear} {limitLabel} HSA limit of {fmtUsd(baseLimit)}
              {ageA >= 55 ? ` plus ${fmtUsd(limits.catchup55)} catch-up` : ""}. We&apos;ll cap it at the limit.
            </div>
          )}
        </div>
      </div>

      {isCouple && (
        <div className={context === "refine" ? "form-grid-1" : "form-grid-2"} style={{ marginTop: 8 }}>
          <div className="field">
            <label htmlFor={`${context}-hsa-bal-b`}>Your spouse&apos;s HSA balance</label>
            <CurrencyInput
              id={`${context}-hsa-bal-b`}
              value={cfg.balanceB || null}
              onChange={(v) => update({ balanceB: v ?? 0 })}
              ariaLabel="Your spouse's HSA balance"
            />
          </div>
          <div className="field">
            <label htmlFor={`${context}-hsa-contrib-b`}>Your spouse&apos;s yearly HSA contribution until Medicare</label>
            <CurrencyInput
              id={`${context}-hsa-contrib-b`}
              value={cfg.annualContribB || null}
              onChange={(v) => update({ annualContribB: v ?? 0 })}
              ariaLabel="Your spouse's yearly HSA contribution until Medicare"
              suffix="/yr"
              step={500}
            />
            {cfg.annualContribB > capB && (
              <div className="field-warn" role="status">
                That&apos;s above the {planYear} {limitLabel} HSA limit of {fmtUsd(baseLimit)}
                {ageB >= 55 ? ` plus ${fmtUsd(limits.catchup55)} catch-up` : ""}. We&apos;ll cap it at the limit.
              </div>
            )}
          </div>
        </div>
      )}

      <div className="field-hint">
        Contributions stop when that person starts Medicare. {planYear} limits: {fmtUsd(limits.self)} self-only,{" "}
        {fmtUsd(limits.family)} family, plus {fmtUsd(limits.catchup55)} if 55 or older.
      </div>
      {stateCode === "CA" && (
        <div className="field-warn" role="status" style={{ marginTop: 4 }}>
          California taxes HSA contributions and growth.
        </div>
      )}
      <EffectCue context={context} />
    </div>
  );
};
