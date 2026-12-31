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
  spendingSource?: "default" | "user";
  error?: string | null;
  restoredNote?: string | null;
  migrationNote?: string | null;
  onDismissMigrationNote?: () => void;
  onChange: (patch: { personalSpending: number; spendingPreset?: SpendingPresetId; spendingSource?: "default" | "user" }) => void;
}

export const SpendingPresets: React.FC<SpendingPresetsProps> = ({
  household,
  amount,
  selectedPreset,
  spendingSource,
  error,
  restoredNote,
  migrationNote,
  onDismissMigrationNote,
  onChange,
}) => {
  const presets = getSpendingPresets(household);
  const derivedPreset =
    amount > 0 ? selectedPreset ?? matchSpendingPreset(amount, household) ?? "custom" : selectedPreset ?? null;

  const handleSelectPreset = (id: SpendingPresetId, annual: number | null) => {
    if (annual !== null) {
      onChange({ personalSpending: annual, spendingPreset: id, spendingSource: "user" });
    } else {
      onChange({ personalSpending: amount, spendingPreset: "custom", spendingSource: "user" });
    }
  };

  const handleManualAmount = (val: number | null) => {
    const num = val ?? 0;
    // Unchanged blur on CurrencyInput must not mark an untouched default as user-confirmed
    if (num === amount && spendingSource === "default") return;
    if (num <= 0) {
      onChange({ personalSpending: 0, spendingPreset: undefined, spendingSource: "default" });
      return;
    }
    const matched = matchSpendingPreset(num, household) ?? "custom";
    onChange({ personalSpending: num, spendingPreset: matched, spendingSource: "user" });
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

      <div style={{ marginTop: 12, display: "flex", alignItems: "flex-end", gap: 10, flexWrap: "wrap" }}>
        <div style={{ width: 240 }}>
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
        {spendingSource === "default" && amount > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            data-testid="spending-use-amount-btn"
            onClick={() =>
              onChange({
                personalSpending: amount,
                spendingPreset: derivedPreset ?? "comfortable",
                spendingSource: "user",
              })
            }
          >
            Use this amount
          </button>
        )}
      </div>

      {spendingSource === "default" && (
        <div className="field-hint" style={{ marginTop: 6 }} data-testid="spending-default-note">
          We started you at a typical level. Change it if you like.
        </div>
      )}

      {restoredNote && (
        <div className="field-hint" style={{ marginTop: 4, color: "var(--accent)" }} role="status">
          {restoredNote}
        </div>
      )}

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
