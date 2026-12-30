import React from "react";
import {
  getSpendingPresets,
  matchSpendingPreset,
  type HouseholdType,
  type SpendingPresetId,
} from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { fmtCompact } from "../utils/format";

interface SpendingPresetsProps {
  household: HouseholdType;
  amount: number;
  selectedPreset?: SpendingPresetId;
  error?: string | null;
  migrationNote?: string | null;
  onDismissMigrationNote?: () => void;
  onChange: (patch: { personalSpending: number; spendingPreset?: SpendingPresetId }) => void;
}

export const SpendingPresets: React.FC<SpendingPresetsProps> = ({
  household,
  amount,
  selectedPreset,
  error,
  migrationNote,
  onDismissMigrationNote,
  onChange,
}) => {
  const presets = getSpendingPresets(household);
  const derivedPreset =
    amount > 0 ? selectedPreset ?? matchSpendingPreset(amount, household) ?? "custom" : selectedPreset ?? null;

  const handleSelectPreset = (id: SpendingPresetId, annual: number | null) => {
    if (annual !== null) {
      onChange({ personalSpending: annual, spendingPreset: id });
    } else {
      onChange({ personalSpending: amount, spendingPreset: "custom" });
    }
  };

  const handleManualAmount = (val: number | null) => {
    const num = val ?? 0;
    const matched = num > 0 ? matchSpendingPreset(num, household) ?? "custom" : undefined;
    onChange({ personalSpending: num, spendingPreset: matched });
  };

  return (
    <div className="spending-block" data-testid="spending-presets">
      <label htmlFor="personal-spending-input" style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
        Target annual living expenses (after-tax, excluding mortgage &amp; income taxes)
      </label>
      <div className="field-hint" style={{ marginBottom: 10 }}>
        How much do you expect to spend each year in retirement? Pick the closest, then adjust.
      </div>

      {migrationNote && (
        <div className="alert alert-ok" style={{ marginBottom: 10, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span>{migrationNote}</span>
          {onDismissMigrationNote && (
            <button type="button" className="btn btn-sm" onClick={onDismissMigrationNote}>
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="spending-pill-grid" role="radiogroup" aria-label="Target annual living expenses presets">
        {presets.map((p) => {
          const active = derivedPreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={active}
              className={"spending-pill" + (active ? " active" : "")}
              data-testid={"spending-preset-" + p.id}
              onClick={() => handleSelectPreset(p.id, p.annual)}
            >
              <div className="spending-pill-top">
                <strong>{p.label}</strong>
                {p.recommended && <span className="badge badge-ok">Recommended</span>}
              </div>
              <div className="spending-pill-amt">
                {p.annual !== null ? fmtCompact(p.annual) + "/yr" : "Your amount"}
              </div>
              <div className="spending-pill-hint">{p.hint}</div>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 12, maxWidth: 280 }}>
        <label htmlFor="personal-spending-input" style={{ display: "block", fontSize: 12, fontWeight: 600, color: "var(--text-secondary)", marginBottom: 4 }}>
          Amount per year
        </label>
        <CurrencyInput
          id="personal-spending-input"
          value={amount > 0 ? amount : null}
          ariaLabel="Target annual living expenses"
          placeholder="0"
          step={6000}
          suffix="/yr"
          allowEmpty={true}
          invalid={Boolean(error)}
          testId="personal-spending-input"
          onChange={handleManualAmount}
        />
      </div>

      {error && (
        <div className="field-error" style={{ marginTop: 6 }} role="alert">
          {error}
        </div>
      )}

      <div className="field-hint" style={{ marginTop: 6 }}>
        Includes food, utilities, property tax, homeowners insurance, maintenance, healthcare, travel,
        and hobbies. Mortgage payments are counted separately from your property details in Step 2.
        Income taxes and Medicare income surcharges are calculated by the plan.
      </div>
    </div>
  );
};
