import { usePlanYear } from "../utils/planYearContext";
import React, { useRef } from "react";
import type { ExpectedInheritance, InheritanceAssetType } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { YearInput } from "./YearInput";
import { PillGroup } from "./PillGroup";
import { AddOnChip } from "./AddOnChip";
import { EffectCue } from "./EffectCue";

export interface InheritanceListProps {
  items: ExpectedInheritance[];
  context: "intake" | "refine";
  onChange: (next: ExpectedInheritance[]) => void;
}

const TYPE_LABELS: Record<InheritanceAssetType, string> = {
  cash_or_stepped_up_brokerage: "Cash or brokerage",
  property: "Property",
  inherited_traditional_ira: "Inherited Traditional IRA",
  inherited_roth_ira: "Inherited Roth IRA",
};

export const InheritanceList: React.FC<InheritanceListProps> = ({
  items,
  context,
  onChange,
}) => {
  const planYear = usePlanYear();
  const addRef = useRef<HTMLButtonElement | null>(null);

  const addItem = () => {
    const next: ExpectedInheritance = {
      id: `inh-${Date.now()}-${items.length + 1}`,
      label: "Cash or brokerage",
      year: planYear + 4,
      amount: 0,
      inflationAdjusted: true,
      type: "cash_or_stepped_up_brokerage",
      recipient: "A",
      decedentWasTakingRmds: true,
      distributionStrategy: "even_10yr",
    };
    onChange([...items, next]);
  };

  const updateAt = (idx: number, patch: Partial<ExpectedInheritance>) =>
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  const removeAt = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
    requestAnimationFrame(() => addRef.current?.focus());
  };

  return (
    <div className="extras-section" data-testid="inheritance-list">
      {items.map((item, idx) => {
        const isIra =
          item.type === "inherited_traditional_ira" || item.type === "inherited_roth_ira";
        const deathYearInvalid =
          item.inheritedIraOriginalDeathYear != null &&
          (item.inheritedIraOriginalDeathYear < 1920 ||
            item.inheritedIraOriginalDeathYear > item.year);
        return (
          <div key={item.id} className="optional-card">
            <div className="optional-card-head">
              <div className="optional-card-title">
                Expected inheritance #{idx + 1}
              </div>
              <button
                type="button"
                className="btn-link danger-link"
                onClick={() => removeAt(idx)}
              >
                Remove
              </button>
            </div>

            <div className={context === "refine" ? "form-grid-1" : "form-grid-2"}>
              <div className="field">
                <label htmlFor={`${context}-inh-year-${item.id}`}>Year received</label>
                <YearInput
                  id={`${context}-inh-year-${item.id}`}
                  value={item.year}
                  min={2026}
                  max={2090}
                  fallback={planYear}
                  ariaLabel="Year received"
                  onCommit={(year) => updateAt(idx, { year: year ?? planYear })}
                />
              </div>
              <div className="field">
                <label htmlFor={`${context}-inh-amt-${item.id}`}>Amount</label>
                <CurrencyInput
                  id={`${context}-inh-amt-${item.id}`}
                  value={item.amount || null}
                  onChange={(v) => updateAt(idx, { amount: v ?? 0 })}
                  ariaLabel="Expected inheritance amount"
                />
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <PillGroup<InheritanceAssetType>
                label="Type"
                idPrefix={`${context}-inh-type-${item.id}`}
                value={item.type}
                options={[
                  { value: "cash_or_stepped_up_brokerage", label: "Cash or brokerage" },
                  { value: "property", label: "Property" },
                  { value: "inherited_traditional_ira", label: "Inherited Traditional IRA" },
                  { value: "inherited_roth_ira", label: "Inherited Roth IRA" },
                ]}
                onChange={(type) => updateAt(idx, { type, label: TYPE_LABELS[type] })}
              />
            </div>

            {isIra && (
              <div className="field" style={{ marginTop: 10 }}>
                <label htmlFor={`${context}-inh-death-${item.id}`}>
                  Year the original owner died (optional)
                </label>
                <YearInput
                  id={`${context}-inh-death-${item.id}`}
                  value={item.inheritedIraOriginalDeathYear ?? null}
                  min={1920}
                  max={item.year}
                  allowEmpty
                  placeholder={String(item.year)}
                  ariaInvalid={deathYearInvalid}
                  ariaLabel="Year the original owner died"
                  onCommit={(year) =>
                    updateAt(idx, { inheritedIraOriginalDeathYear: year ?? undefined })
                  }
                />
                {deathYearInvalid && (
                  <div className="field-error" role="alert">
                    Enter the year the original owner died.
                  </div>
                )}
                <div className="field-hint">
                  Most people who inherit an IRA from someone other than a spouse must empty it within 10 years after the year of death. Withdrawals from an inherited Traditional IRA are taxable.
                </div>
              </div>
            )}
            <EffectCue context={context} />
          </div>
        );
      })}
      {items.length > 0 && (
        <AddOnChip
          buttonRef={addRef}
          label="+ Add another expected inheritance"
          onAdd={addItem}
        />
      )}
    </div>
  );
};
