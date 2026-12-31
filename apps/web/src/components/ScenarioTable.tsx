import React from "react";
import {
  resolveDestStates,
  stateNameFromCode,
  type ModelResult,
  type PlanInput,
  type ScenarioId,
} from "@fire/engine";
import { fmtCompact, fmtSignedCompact } from "../utils/format";
import { RelocationStatePicker } from "./RelocationStatePicker";
import { StateComparisonTable } from "./StateComparisonTable";

interface ScenarioTableProps {
  plan: PlanInput;
  model: ModelResult;
  onSelectScenario: (id: ScenarioId) => void;
  onChangePlan: (patch: Partial<PlanInput>) => void;
  onChooseRelocation: () => void;
}

export const ScenarioTable: React.FC<ScenarioTableProps> = ({
  plan,
  model,
  onSelectScenario,
  onChangePlan,
  onChooseRelocation,
}) => {
  const { baseline, stay_wa, relocate, relocateAlt } = model.summary;
  const dests = resolveDestStates(plan);
  const homeName = stateNameFromCode(plan.homeState) || "WA";
  const basisLabel = plan.displayReal ? "today's dollars" : "future dollars";

  const rows: {
    id: ScenarioId;
    label: string;
    m: typeof baseline;
    clickable: boolean;
  }[] = [
    { id: "baseline", label: "Baseline (No Conversions)", m: baseline, clickable: true },
    { id: "stay_wa", label: `Optimized Stay in ${homeName}`, m: stay_wa, clickable: true },
  ];

  if (dests.length >= 1) {
    rows.push({
      id: "relocate",
      label: `Optimized Relocate → ${stateNameFromCode(dests[0])} (${plan.moveYear})`,
      m: relocate,
      clickable: true,
    });
  }

  const relocDelta = dests.length >= 1 ? relocate.netHeirs - stay_wa.netHeirs : 0;
  const takeaway =
    dests.length >= 1
      ? relocDelta >= 0
        ? `Moving to ${stateNameFromCode(dests[0])} in ${plan.moveYear} could leave your heirs ${fmtCompact(relocDelta)} more than staying in ${homeName}.`
        : `Moving to ${stateNameFromCode(dests[0])} in ${plan.moveYear} could leave your heirs ${fmtCompact(-relocDelta)} less than staying in ${homeName}.`
      : `Choose a state below to compare moving with staying in ${homeName}.`;

  return (
    <section id="scenario-comparison" className="card" aria-label="Scenario comparison" data-testid="scenario-comparison">
      <h2 className="card-title">Scenario comparison</h2>
      <p className="takeaway-line" style={{ margin: "0 0 4px", fontSize: 13, fontWeight: 600 }}>
        {takeaway}
      </p>
      <p className="card-sub">
        Stay vs. relocate, under <strong>{model.preset.name}</strong>. Lifetime tax &amp; tax savings are in today&apos;s dollars; Net to heirs is in {basisLabel}.
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Scenario</th>
              <th className="num">Total conversions</th>
              <th className="num">Lifetime tax (today&apos;s dollars)</th>
              <th className="num">Tax savings (today&apos;s dollars)</th>
              <th className="num">Net to heirs ({basisLabel})</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const active = plan.scenario === r.id;
              return (
                <tr
                  key={r.id}
                  className={active ? "active-row" : ""}
                  style={{ cursor: r.clickable ? "pointer" : "default" }}
                  onClick={() => r.clickable && onSelectScenario(r.id)}
                >
                  <td>
                    <strong>{r.label}</strong>
                  </td>
                  <td className="num">{fmtCompact(r.m.totalConv)}</td>
                  <td className="num">{fmtCompact(r.m.pvTotalTax)}</td>
                  <td className="num">
                    <span className={r.m.savingsVsBase >= 0 ? "delta-pos" : "delta-neg"}>
                      {fmtSignedCompact(r.m.savingsVsBase)}
                    </span>
                  </td>
                  <td className="num">
                    <strong>{fmtCompact(r.m.netHeirs)}</strong>
                  </td>
                </tr>
              );
            })}
            {dests.length >= 2 && relocateAlt && (
              <tr>
                <td>
                  <strong>
                    Optimized Relocate → {stateNameFromCode(dests[1])} ({plan.moveYear})
                  </strong>
                </td>
                <td className="num">{fmtCompact(relocateAlt.totalConv)}</td>
                <td className="num">{fmtCompact(relocateAlt.pvTotalTax)}</td>
                <td className="num">
                  <span className={relocateAlt.savingsVsBase >= 0 ? "delta-pos" : "delta-neg"}>
                    {fmtSignedCompact(relocateAlt.savingsVsBase)}
                  </span>
                </td>
                <td className="num">
                  <strong>{fmtCompact(relocateAlt.netHeirs)}</strong>
                </td>
              </tr>
            )}
            {dests.length === 0 && (
              <tr>
                <td>
                  <span className="field-hint">Relocation: </span>
                  <button
                    type="button"
                    className="btn-link"
                    onClick={onChooseRelocation}
                  >
                    Choose a state to compare
                  </button>
                </td>
                <td className="num">—</td>
                <td className="num">—</td>
                <td className="num">—</td>
                <td className="num">—</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div id="scenario-comparison-picker" style={{ marginTop: 18 }} data-testid="dashboard-relocation-picker">
        <h3 style={{ fontSize: 14, margin: "0 0 8px" }}>Compare moving to another state</h3>
        <RelocationStatePicker
          value={dests}
          moveYear={plan.moveYear}
          homeState={plan.homeState}
          topStates={model.topRelocationStates}
          selectedRows={model.report.relocation.selected}
          variant="card"
          onChange={(patch) => onChangePlan(patch)}
        />
      </div>

      <StateComparisonTable plan={plan} model={model} mode="dashboard" />
    </section>
  );
};
