import { usePlanYear } from "../utils/planYearContext";
import React, { useRef } from "react";
import type { OneTimeExpense } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { YearInput } from "./YearInput";
import { AddOnChip } from "./AddOnChip";
import { EffectCue } from "./EffectCue";

export interface OneTimeExpenseListProps {
  items: OneTimeExpense[];
  context: "intake" | "refine";
  onChange: (next: OneTimeExpense[]) => void;
}

export const OneTimeExpenseList: React.FC<OneTimeExpenseListProps> = ({
  items,
  context,
  onChange,
}) => {
  const planYear = usePlanYear();
  const addRef = useRef<HTMLButtonElement | null>(null);

  const addItem = () => {
    const next: OneTimeExpense = {
      id: `exp-${Date.now()}-${items.length + 1}`,
      label: "",
      year: planYear + 2,
      amount: 0,
      inflationAdjusted: true,
    };
    onChange([...items, next]);
  };

  const updateAt = (idx: number, patch: Partial<OneTimeExpense>) =>
    onChange(items.map((item, i) => (i === idx ? { ...item, ...patch } : item)));

  const removeAt = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
    requestAnimationFrame(() => addRef.current?.focus());
  };

  return (
    <div className="extras-section" data-testid="one-time-expense-list">
      {items.map((item, idx) => (
        <div key={item.id} className="optional-card">
          <div className="optional-card-head">
            <div className="optional-card-title">{item.label || `One-time big expense #${idx + 1}`}</div>
            <button
              type="button"
              className="btn-link danger-link"
              onClick={() => removeAt(idx)}
            >
              Remove
            </button>
          </div>
          <div className={context === "refine" ? "form-grid-1" : "form-grid-3"}>
            <div className="field">
              <label htmlFor={`${context}-exp-name-${item.id}`}>Name</label>
              <input
                id={`${context}-exp-name-${item.id}`}
                type="text"
                placeholder="New roof, new car, wedding…"
                value={item.label}
                onChange={(e) => updateAt(idx, { label: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor={`${context}-exp-year-${item.id}`}>Year</label>
              <YearInput
                id={`${context}-exp-year-${item.id}`}
                value={item.year}
                min={2026}
                max={2090}
                fallback={planYear}
                ariaLabel="One-time expense year"
                onCommit={(year) => updateAt(idx, { year: year ?? planYear })}
              />
            </div>
            <div className="field">
              <label htmlFor={`${context}-exp-amt-${item.id}`}>Amount (today&apos;s dollars)</label>
              <CurrencyInput
                id={`${context}-exp-amt-${item.id}`}
                value={item.amount || null}
                onChange={(v) => updateAt(idx, { amount: v ?? 0 })}
                ariaLabel="One-time expense amount"
              />
            </div>
          </div>
          <div style={{ marginTop: 8 }}>
            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={item.inflationAdjusted}
                onChange={(e) => updateAt(idx, { inflationAdjusted: e.target.checked })}
              />
              <span>Amount grows with inflation until then</span>
            </label>
          </div>
          <EffectCue context={context} />
        </div>
      ))}
      {items.length > 0 && (
        <AddOnChip
          buttonRef={addRef}
          label="+ Add another one-time expense"
          onAdd={addItem}
        />
      )}
    </div>
  );
};
