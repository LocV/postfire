import React, { useRef } from "react";
import { COST_BASIS_PRESETS, type CostBasisMode, type CostBasisPreset } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { fmtUsd } from "../utils/format";

interface CostBasisFieldProps {
  idPrefix: string;
  balance: number;
  mode: CostBasisMode;
  preset: CostBasisPreset;
  exactBasis: number;
  questionLabel?: string;
  helperText?: string;
  presetLabels?: Partial<Record<CostBasisPreset, string>>;
  hideRefineHint?: boolean;
  onChange: (patch: {
    mode: CostBasisMode;
    preset: CostBasisPreset;
    basis: number;
    basisIsEstimated: boolean;
  }) => void;
}

const PRESET_ORDER: CostBasisPreset[] = ["mostly_gains", "mixed", "recent_deposits"];

export const CostBasisField: React.FC<CostBasisFieldProps> = ({
  idPrefix,
  balance,
  mode,
  preset,
  exactBasis,
  questionLabel = "How much of your brokerage is original cost (cost basis)?",
  helperText = "Usually shown at the bottom of your brokerage Positions tab.",
  presetLabels,
  hideRefineHint = false,
  onChange,
}) => {
  const savedExactRef = useRef<number>(exactBasis);
  if (mode === "exact" && exactBasis > 0) {
    savedExactRef.current = exactBasis;
  }

  if (balance <= 0) return null;

  const activePreset = COST_BASIS_PRESETS[preset] ?? COST_BASIS_PRESETS.mixed;
  const estAmount = Math.round(balance * activePreset.ratio);

  const switchMode = (nextMode: CostBasisMode) => {
    if (nextMode === mode) return;
    if (nextMode === "exact") {
      const prefill = savedExactRef.current > 0 ? savedExactRef.current : estAmount;
      onChange({ mode: "exact", preset, basis: prefill, basisIsEstimated: false });
    } else {
      onChange({ mode: "estimate", preset, basis: estAmount, basisIsEstimated: true });
    }
  };

  const selectPreset = (nextPreset: CostBasisPreset) => {
    const ratio = COST_BASIS_PRESETS[nextPreset].ratio;
    onChange({
      mode: "estimate",
      preset: nextPreset,
      basis: Math.round(balance * ratio),
      basisIsEstimated: true,
    });
  };

  return (
    <div className="basis-block" data-testid={idPrefix + "-basis-block"}>
      <div className="basis-question">{questionLabel}</div>
      <div className="basis-mode-row" role="radiogroup" aria-label={questionLabel}>
        <label className="basis-radio">
          <input
            type="radio"
            name={idPrefix + "-mode"}
            checked={mode === "estimate"}
            onChange={() => switchMode("estimate")}
          />
          <span>I don&apos;t know — estimate it for me</span>
        </label>
        <label className="basis-radio">
          <input
            type="radio"
            name={idPrefix + "-mode"}
            checked={mode === "exact"}
            onChange={() => switchMode("exact")}
          />
          <span>Enter exact cost basis</span>
        </label>
      </div>

      {mode === "estimate" ? (
        <div style={{ marginTop: 8 }}>
          <div className="preset-pills" role="radiogroup" aria-label="Cost basis estimate presets">
            {PRESET_ORDER.map((pid) => {
              const item = COST_BASIS_PRESETS[pid];
              const active = preset === pid;
              return (
                <button
                  key={pid}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={"preset-pill" + (active ? " active" : "")}
                  onClick={() => selectPreset(pid)}
                >
                  {presetLabels?.[pid] ?? item.label}
                </button>
              );
            })}
          </div>
          <div className="field-hint" style={{ marginTop: 6 }}>
            Estimated cost basis: <strong>{fmtUsd(estAmount)}</strong> (
            {Math.round(activePreset.ratio * 100)}% of {fmtUsd(balance)}).
            {hideRefineHint ? "" : " You can enter the exact amount later in Refine Plan."}
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 8, maxWidth: 280 }}>
          <label htmlFor={idPrefix + "-exact"} className="sr-only">
            Exact cost basis
          </label>
          <CurrencyInput
            id={idPrefix + "-exact"}
            value={exactBasis}
            ariaLabel="Exact cost basis"
            step={25000}
            allowEmpty={false}
            onChange={(val) =>
              onChange({
                mode: "exact",
                preset,
                basis: val ?? 0,
                basisIsEstimated: false,
              })
            }
          />
          {exactBasis > balance && (
            <div className="field-warn" style={{ marginTop: 4 }}>
              Cost basis is higher than the balance. We&apos;ll treat gains as $0.
            </div>
          )}
        </div>
      )}

      <div className="field-hint" style={{ marginTop: 4 }}>
        {helperText}
      </div>
    </div>
  );
};
