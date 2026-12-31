import React from "react";
import { STRATEGIES, type ModelResult, type StrategyId } from "@fire/engine";
import { fmtCompact } from "../utils/format";

interface StrategyPickerProps {
  active: StrategyId;
  previews: ModelResult["presetPreviews"];
  baselineMetrics: ModelResult["runs"]["baseline"]["metrics"];
  firstYearConvByStrategy?: Partial<Record<StrategyId, number>>;
  startYear?: number;
  onSelect: (id: StrategyId) => void;
}

export const StrategyPicker: React.FC<StrategyPickerProps> = ({
  active,
  previews,
  baselineMetrics,
  firstYearConvByStrategy,
  startYear = 2026,
  onSelect,
}) => {
  return (
    <section className="card" aria-label="Adjust your strategy" data-testid="strategy-picker">
      <div className="row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="card-title">Adjust your strategy</h2>
          <p className="card-sub" style={{ marginBottom: 0 }}>
            We started you on Balanced Middle, our recommended strategy. Pick a different goal if you like; your result above updates.
          </p>
        </div>
      </div>
      <div className="grid-3">
        {STRATEGIES.map((s) => {
          const p = previews[s.id];
          const isAct = active === s.id;
          const taxSaved = baselineMetrics.pvTotalTax - p.pvTotalTax;
          const heirsMore = p.netHeirs - baselineMetrics.netHeirs;
          const yr1Conv = firstYearConvByStrategy?.[s.id];

          const headline =
            s.id === "tax_savings"
              ? taxSaved >= 1000
                ? `${fmtCompact(taxSaved)} less tax`
                : "About same tax"
              : heirsMore >= 1000
              ? `${fmtCompact(heirsMore)} more to heirs`
              : fmtCompact(p.netHeirs) + " to heirs";

          const subLine =
            s.id === "tax_savings"
              ? `Heirs keep ${fmtCompact(p.netHeirs)}${yr1Conv != null ? ` · Converts ${fmtCompact(yr1Conv)} in ${startYear}` : ""}`
              : `${fmtCompact(Math.max(0, taxSaved))} less lifetime tax${yr1Conv != null ? ` · Converts ${fmtCompact(yr1Conv)} in ${startYear}` : ""}`;

          return (
            <button
              key={s.id}
              type="button"
              className={"strategy-card" + (isAct ? " active" : "")}
              onClick={() => onSelect(s.id)}
              aria-pressed={isAct}
            >
              <div className="row" style={{ width: "100%", gap: 6 }}>
                <strong style={{ fontSize: 14 }}>{s.name}</strong>
                <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                  {s.recommended && <span className="badge badge-rec">Recommended</span>}
                  {isAct && <span className="badge badge-selected">Selected</span>}
                </span>
              </div>
              <div
                className="strategy-headline-num"
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: isAct ? "var(--success)" : "var(--text-primary)",
                }}
              >
                {headline}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{subLine}</div>
              {p.copy.liquidityWarning && (
                <div className="alert-warn" style={{ marginTop: 2, padding: "6px 8px" }}>
                  {p.copy.liquidityWarning}
                </div>
              )}
              <div style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)", marginTop: "auto" }}>
                {isAct ? "Selected strategy" : "Use this strategy"}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
