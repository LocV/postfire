import React from "react";
import {
  resolveDestStates,
  stateNameFromCode,
  type ModelResult,
  type PlanInput,
  type ScenarioId,
} from "@fire/engine";
import { fmtCompact, fmtSignedCompact } from "../utils/format";

interface ScenarioTableProps {
  plan: PlanInput;
  model: ModelResult;
  onSelectScenario: (id: ScenarioId) => void;
  onChooseRelocation: () => void;
}

export const ScenarioTable: React.FC<ScenarioTableProps> = ({
  plan,
  model,
  onSelectScenario,
  onChooseRelocation,
}) => {
  const { baseline, stay_wa, relocate, relocateAlt } = model.summary;
  const dests = resolveDestStates(plan);
  const homeName = stateNameFromCode(plan.homeState) || "WA";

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

  return (
    <section className="card" aria-label="Scenario comparison">
      <h2 className="card-title">3. Scenario Comparison</h2>
      <p className="card-sub">
        All scenarios evaluated under <strong>{model.preset.name}</strong> ({plan.displayReal ? "today's $" : "future $"}).
      </p>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Scenario</th>
              <th className="num">Total Conv.</th>
              <th className="num">Lifetime tax (today's dollars)</th>
              <th className="num">Tax Savings</th>
              <th className="num">Net to Heirs</th>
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
    </section>
  );
};
