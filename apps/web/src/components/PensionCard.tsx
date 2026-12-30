import React, { useState } from "react";
import { AgeInput } from "./NumberInput";
import { changePensionOwner } from "./pensionOwner";
import type { HouseholdType, PensionColaType, PensionStream } from "@fire/engine";
import { PeriodAmountInput } from "./PeriodAmountInput";
import { PillGroup } from "./PillGroup";
import { EffectCue } from "./EffectCue";

export interface PensionCardProps {
  pension: PensionStream;
  index: number;
  household: HouseholdType;
  birthYearA: number;
  birthYearB: number;
  retireAgeA: number;
  retireAgeB: number;
  context: "intake" | "refine";
  onChange: (p: PensionStream) => void;
  onRemove: () => void;
}

export const PensionCard: React.FC<PensionCardProps> = ({
  pension,
  index,
  household,
  birthYearA,
  birthYearB,
  retireAgeA,
  retireAgeB,
  context,
  onChange,
  onRemove,
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [moreOpen, setMoreOpen] = useState(!!pension.stateTaxExempt);
  const isCouple = household === "couple";
  const ownerBirth = pension.owner === "B" && isCouple ? birthYearB : birthYearA;
  const startYear = ownerBirth + pension.startAge;
  const ownerPronoun = pension.owner === "B" && isCouple ? "your spouse is" : "you're";
  const hasValues = pension.annualAmount > 0;

  const dollarBasisHint =
    pension.colaType === "inflation"
      ? "Amount in today's dollars"
      : "Amount in the year it starts";

  return (
    <div className="optional-card" data-testid={`pension-card-${index}`}>
      <div className="optional-card-head">
        <div className="optional-card-title">{pension.label || `Pension ${index + 1}`}</div>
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
            <span>Remove this pension?</span>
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
        <div className="field" style={{ marginBottom: 8 }}>
          <label htmlFor={`${context}-pen-name-${pension.id}`}>Pension name (optional)</label>
          <input
            id={`${context}-pen-name-${pension.id}`}
            type="text"
            value={pension.label}
            onChange={(e) => onChange({ ...pension, label: e.target.value })}
            placeholder={`Pension ${index + 1}`}
          />
        </div>
      )}

      {isCouple && (
        <div style={{ marginBottom: 10 }}>
          <PillGroup
            label="Who receives it"
            idPrefix={`${context}-pen-owner-${pension.id}`}
            value={pension.owner}
            options={[
              { value: "A", label: "You" },
              { value: "B", label: "Your spouse" },
            ]}
            onChange={(owner) => onChange(changePensionOwner(pension, owner, retireAgeA, retireAgeB))}
          />
        </div>
      )}

      <div className={context === "refine" ? "form-grid-1" : "form-grid-2"}>
        <div className="field">
          <label htmlFor={`${context}-pen-amt-${pension.id}`}>Amount</label>
          <PeriodAmountInput
            id={`${context}-pen-amt-${pension.id}`}
            annualValue={pension.annualAmount || null}
            onAnnualChange={(annual) => onChange({ ...pension, annualAmount: annual ?? 0 })}
            ariaLabel={`${pension.label || "Pension"} amount`}
          />
          <div className="field-hint">{dollarBasisHint}</div>
        </div>

        <div className="field">
          <label htmlFor={`${context}-pen-age-${pension.id}`}>Start age</label>
          <AgeInput
            id={`${context}-pen-age-${pension.id}`}
            min={40}
            max={80}
            value={pension.startAge}
            preserveExisting={pension.startAgeTouched !== true}
            onEdit={() => {
              if (pension.startAgeTouched !== true) onChange({ ...pension, startAgeTouched: true });
            }}
            onCommit={(startAge) => onChange({ ...pension, startAge, startAgeTouched: true })}
          />
          <div className="field-hint">
            Starts in {startYear}, when {ownerPronoun} {pension.startAge}.
          </div>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <PillGroup<PensionColaType>
          label="Yearly cost-of-living increase"
          idPrefix={`${context}-pen-inc-${pension.id}`}
          value={pension.colaType}
          options={[
            { value: "none", label: "None" },
            { value: "inflation", label: "Matches inflation" },
            { value: "fixed", label: "Custom %" },
          ]}
          onChange={(colaType) =>
            onChange({
              ...pension,
              colaType,
              customColaRate: colaType === "fixed" ? pension.customColaRate ?? 0.02 : undefined,
            })
          }
        />
        {pension.colaType === "fixed" && (
          <div className="field" style={{ marginTop: 8, maxWidth: 180 }}>
            <label htmlFor={`${context}-pen-pct-${pension.id}`}>Yearly increase (%)</label>
            <input
              id={`${context}-pen-pct-${pension.id}`}
              type="number"
              step="0.5"
              min={0}
              max={10}
              value={Number(((pension.customColaRate ?? 0.02) * 100).toFixed(2))}
              onChange={(e) => {
                const pct = Math.max(0, Math.min(10, Number(e.target.value) || 0));
                onChange({ ...pension, customColaRate: pct / 100 });
              }}
            />
          </div>
        )}
      </div>

      {isCouple && (
        <div style={{ marginTop: 10 }}>
          <PillGroup<0 | 50 | 75 | 100>
            label="What would your spouse keep?"
            idPrefix={`${context}-pen-surv-${pension.id}`}
            value={pension.survivorPct}
            options={[
              { value: 100, label: "100%" },
              { value: 75, label: "75%" },
              { value: 50, label: "50%" },
              { value: 0, label: "0%" },
            ]}
            onChange={(survivorPct) => onChange({ ...pension, survivorPct })}
          />
          {pension.survivorPct === null && (
            <div className="field-hint">If you&apos;re not sure, we assume 50%.</div>
          )}
        </div>
      )}

      <div style={{ marginTop: 10 }}>
        <button
          type="button"
          className="btn-link muted-link"
          aria-expanded={moreOpen}
          aria-controls={`${context}-pen-more-${pension.id}`}
          onClick={() => setMoreOpen((o) => !o)}
        >
          More pension options {moreOpen ? "▴" : "▾"}
        </button>
        {moreOpen && (
          <div id={`${context}-pen-more-${pension.id}`} style={{ marginTop: 6 }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={!!pension.stateTaxExempt}
                onChange={(e) => onChange({ ...pension, stateTaxExempt: e.target.checked })}
              />
              <span>Not taxed by my state</span>
            </label>
            <div className="field-hint">
              Some states don&apos;t tax pension income. Leave unchecked if unsure.
            </div>
          </div>
        )}
      </div>

      <EffectCue context={context} />
    </div>
  );
};
