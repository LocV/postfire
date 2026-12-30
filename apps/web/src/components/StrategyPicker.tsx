import React from "react";
import { STRATEGIES, type ModelResult, type StrategyId } from "@fire/engine";
import { fmtCompact } from "../utils/format";

interface StrategyPickerProps {
  active: StrategyId;
  previews: ModelResult["presetPreviews"];
  startYear?: number;
  onSelect: (id: StrategyId) => void;
}

export const StrategyPicker: React.FC<StrategyPickerProps> = ({ active, previews, startYear = 2026, onSelect }) => {
  const twoYrLabel = startYear + "–" + String(startYear + 1).slice(-2) + " Tax";
  return (
    <section className="card" aria-label="Strategy picker">
      <div className="row" style={{ marginBottom: 10 }}>
        <div>
          <h2 className="card-title">1. Choose Your Optimization Strategy</h2>
          <p className="card-sub" style={{ marginBottom: 0 }}>
            Tradeoffs below are computed live from your actual household schedule.
          </p>
        </div>
      </div>
      <div className="grid-3">
        {STRATEGIES.map((s) => {
          const p = previews[s.id];
          const isAct = active === s.id;
          return (
            <button
              key={s.id}
              type="button"
              className={"strategy-card" + (isAct ? " active" : "")}
              onClick={() => onSelect(s.id)}
              aria-pressed={isAct}
            >
              <div className="row" style={{ width: "100%" }}>
                <strong style={{ fontSize: 14 }}>{s.name}</strong>
                {s.recommended && <span className="badge badge-rec">Recommended</span>}
              </div>
              <div style={{ fontSize: 12, color: "var(--text-secondary)" }}>{p.copy.summary}</div>
              <div style={{ fontSize: 12, color: "var(--text-primary)" }}>
                <strong>Tradeoff:</strong> {p.copy.tradeoff}
              </div>
              {p.copy.liquidityWarning && (
                <div className="alert-warn" style={{ marginTop: 2, padding: "6px 8px" }}>
                  {p.copy.liquidityWarning}
                </div>
              )}
              <div className="strategy-metrics">
                <div>
                  <div className="metric-lbl">{twoYrLabel}</div>
                  <div className="metric-val">{fmtCompact(p.upfrontTax)}</div>
                </div>
                <div>
                  <div className="metric-lbl">Lifetime tax (today's dollars)</div>
                  <div className="metric-val">{fmtCompact(p.pvTotalTax)}</div>
                </div>
                <div>
                  <div className="metric-lbl">Net to Heirs</div>
                  <div className="metric-val" style={{ color: "var(--success)" }}>{fmtCompact(p.netHeirs)}</div>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
};
