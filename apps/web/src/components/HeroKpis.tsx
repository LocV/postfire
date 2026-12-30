import React from "react";
import { resolveDestStates, resolvePlanStartYear, stateNameFromCode, type ModelResult, type PlanInput } from "@fire/engine";
import { fmtCompact, fmtSignedCompact } from "../utils/format";

interface HeroKpisProps {
  plan: PlanInput;
  model: ModelResult;
  onChooseRelocation: () => void;
}

export const HeroKpis: React.FC<HeroKpisProps> = ({ plan, model, onChooseRelocation }) => {
  const active = model.activeRun.metrics;
  const base = model.runs.baseline.metrics;
  const taxSavingsPv = base.pvTotalTax - active.pvTotalTax;
  const heirsDelta = active.netHeirs - base.netHeirs;
  const startYear = resolvePlanStartYear(plan);
  const convFirstYear = model.activeRun.schedule.find((row) => row.year === startYear)?.convTotal ?? 0;
  const dests = resolveDestStates(plan);
  const homeShort = stateNameFromCode(plan.homeState) || "WA";

  return (
    <section className="kpi-grid" aria-label="Headline outcomes">
      <div className="kpi">
        <div className="kpi-label">Lifetime Tax Savings</div>
        <div className={"kpi-val " + (taxSavingsPv >= 0 ? "delta-pos" : "delta-neg")}>
          {fmtSignedCompact(taxSavingsPv)}
        </div>
        <div className="kpi-sub">
          Lifetime tax (today's dollars): {fmtCompact(active.pvTotalTax)} vs. {fmtCompact(base.pvTotalTax)} baseline
        </div>
      </div>

      <div className="kpi">
        <div className="kpi-label">Projected Net to Heirs</div>
        <div className="kpi-val">{fmtCompact(active.netHeirs)}</div>
        <div className="kpi-sub">
          <span className={heirsDelta >= 0 ? "delta-pos" : "delta-neg"}>
            {fmtSignedCompact(heirsDelta)}
          </span>{" "}
          vs. baseline ({plan.displayReal ? "today's $" : "future $"})
        </div>
      </div>

      <div className="kpi">
        <div className="kpi-label">{startYear} Recommended Conversion</div>
        <div className="kpi-val">{fmtCompact(convFirstYear)}</div>
        <div className="kpi-sub">
          Total lifetime conversions: {fmtCompact(active.totalConv)} · Peak {active.peakFedBracket || 0}% fed
        </div>
      </div>

      {dests.length === 0 ? (
        <button
          type="button"
          className="kpi kpi-action"
          data-testid="kpi-choose-relocation"
          onClick={onChooseRelocation}
        >
          <div className="kpi-label">Relocation</div>
          <div className="kpi-val" style={{ fontSize: 18 }}>
            Choose a state →
          </div>
          <div className="kpi-sub">Which state(s) are you considering?</div>
        </button>
      ) : dests.length === 1 ? (
        <div className="kpi">
          <div className="kpi-label">
            Relocate to {stateNameFromCode(dests[0])} vs. Stay in {homeShort}
          </div>
          <div
            className={
              "kpi-val " + (model.summary.relocDeltaVsStay >= 0 ? "delta-pos" : "delta-neg")
            }
          >
            {fmtSignedCompact(model.summary.relocDeltaVsStay)}
          </div>
          <div className="kpi-sub">
            Net-to-heirs delta (move {plan.moveYear})
          </div>
        </div>
      ) : (
        <div className="kpi">
          <div className="kpi-label">Relocate vs. Stay in {homeShort} (move {plan.moveYear})</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 4 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>
              {stateNameFromCode(dests[0])}:{" "}
              <span className={model.summary.relocDeltaVsStay >= 0 ? "delta-pos" : "delta-neg"}>
                {fmtSignedCompact(model.summary.relocDeltaVsStay)}
              </span>
            </div>
            {model.summary.relocAltDeltaVsStay != null && (
              <div style={{ fontSize: 15, fontWeight: 700 }}>
                {stateNameFromCode(dests[1])}:{" "}
                <span
                  className={model.summary.relocAltDeltaVsStay >= 0 ? "delta-pos" : "delta-neg"}
                >
                  {fmtSignedCompact(model.summary.relocAltDeltaVsStay)}
                </span>
              </div>
            )}
          </div>
          <div className="kpi-sub">Net-to-heirs delta vs. staying</div>
        </div>
      )}
    </section>
  );
};
