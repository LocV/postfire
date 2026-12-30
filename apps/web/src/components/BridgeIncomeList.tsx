import { usePlanYear } from "../utils/planYearContext";
import React, { useRef } from "react";
import type { BridgeIncome, HouseholdType } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { YearInput } from "./YearInput";
import { PillGroup } from "./PillGroup";
import { AddOnChip } from "./AddOnChip";
import { EffectCue } from "./EffectCue";

export interface BridgeIncomeListProps {
  items: BridgeIncome[];
  household: HouseholdType;
  context: "intake" | "refine";
  onChange: (next: BridgeIncome[]) => void;
}

export const BridgeIncomeList: React.FC<BridgeIncomeListProps> = ({
  items,
  household,
  context,
  onChange,
}) => {
  const planYear = usePlanYear();
  const addRef = useRef<HTMLButtonElement | null>(null);
  const isCouple = household === "couple";

  const addItem = () => {
    const next: BridgeIncome = {
      id: `bridge-${Date.now()}-${items.length + 1}`,
      label: "Part-time or bridge income",
      owner: "A",
      annualAmount: 0,
      startYear: planYear,
      endYear: planYear + 2,
      inflationAdjusted: true,
      isSelfEmployment: false,
    };
    onChange([...items, next]);
  };

  const updateAt = (idx: number, patch: Partial<BridgeIncome>) =>
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  const removeAt = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
    requestAnimationFrame(() => addRef.current?.focus());
  };

  return (
    <div className="extras-section" data-testid="bridge-income-list">
      {items.map((item, idx) => {
        const endInvalid = item.endYear < item.startYear;
        return (
          <div key={item.id} className="optional-card">
            <div className="optional-card-head">
              <div className="optional-card-title">Part-time or bridge income #{idx + 1}</div>
              <button
                type="button"
                className="btn-link danger-link"
                onClick={() => removeAt(idx)}
              >
                Remove
              </button>
            </div>

            {isCouple && (
              <div style={{ marginBottom: 8 }}>
                <PillGroup
                  label="Who earns it"
                  idPrefix={`${context}-bridge-owner-${item.id}`}
                  value={item.owner}
                  options={[
                    { value: "A", label: "You" },
                    { value: "B", label: "Your spouse" },
                  ]}
                  onChange={(owner) => updateAt(idx, { owner })}
                />
              </div>
            )}

            <div className={context === "refine" ? "form-grid-1" : "form-grid-3"}>
              <div className="field">
                <label htmlFor={`${context}-bridge-amt-${item.id}`}>Yearly amount</label>
                <CurrencyInput
                  id={`${context}-bridge-amt-${item.id}`}
                  value={item.annualAmount || null}
                  onChange={(v) => updateAt(idx, { annualAmount: v ?? 0 })}
                  ariaLabel="Bridge income yearly amount"
                  suffix="/yr"
                />
              </div>
              <div className="field">
                <label htmlFor={`${context}-bridge-start-${item.id}`}>Start year</label>
                <YearInput
                  id={`${context}-bridge-start-${item.id}`}
                  value={item.startYear}
                  min={2026}
                  max={2090}
                  fallback={planYear}
                  ariaLabel="Bridge income start year"
                  onCommit={(year) => updateAt(idx, { startYear: year ?? planYear })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${context}-bridge-end-${item.id}`}>End year</label>
                <YearInput
                  id={`${context}-bridge-end-${item.id}`}
                  value={item.endYear}
                  min={2026}
                  max={2090}
                  fallback={planYear}
                  ariaInvalid={endInvalid}
                  ariaLabel="Bridge income end year"
                  onCommit={(year) => updateAt(idx, { endYear: year ?? planYear })}
                />
                {endInvalid && (
                  <div className="field-error" role="alert">
                    End year must be the same as or after the start year.
                  </div>
                )}
              </div>
            </div>

            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={item.inflationAdjusted}
                  onChange={(e) => updateAt(idx, { inflationAdjusted: e.target.checked })}
                />
                <span>Grows with inflation</span>
              </label>
              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={!!item.isSelfEmployment}
                  onChange={(e) => updateAt(idx, { isSelfEmployment: e.target.checked })}
                />
                <span>Self-employment income</span>
              </label>
              <div className="field-hint">
                Check this for consulting, freelance, or business income. We include self-employment tax. For income that lasts every year, use Other Yearly Income above.
              </div>
            </div>
            <EffectCue context={context} />
          </div>
        );
      })}
      {items.length > 0 && (
        <AddOnChip
          buttonRef={addRef}
          label="+ Add another part-time or bridge income"
          onAdd={addItem}
        />
      )}
    </div>
  );
};
