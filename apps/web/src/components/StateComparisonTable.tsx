import React from "react";
import {
  normalizeStateCode,
  resolveDestStates,
  resolveProperties,
  STATE_CATALOG,
  stateNameFromCode,
  type ModelResult,
  type PlanInput,
} from "@fire/engine";
import { fmtCompact, fmtSignedCompact, fmtUsd } from "../utils/format";

interface StateComparisonTableProps {
  plan: PlanInput;
  model: ModelResult;
  mode: "dashboard" | "report";
}

export const StateComparisonTable: React.FC<StateComparisonTableProps> = ({
  plan,
  model,
  mode,
}) => {
  const homeCode = normalizeStateCode(plan.homeState) || "WA";
  const homeName = stateNameFromCode(homeCode) || homeCode;
  const dests = resolveDestStates(plan);
  const props = resolveProperties(plan);
  const hasWaProp = homeCode === "WA" || (props.some((p) => p.state === "WA") && plan.keepWaRealEstate);
  const basisLabel = plan.displayReal ? "today's dollars" : "future dollars";
  const startYear = model.runs.stay_wa.schedule[0]?.year ?? plan.planStartYear ?? 2026;
  const hasPreMoveYears = plan.moveYear > startYear;
  const homeCatalog = STATE_CATALOG.find((s) => s.code === homeCode);
  const homeHasIncomeTax = homeCatalog ? homeCatalog.incomeTax !== "none" : true;

  const stay = model.runs.stay_wa.metrics;
  const ranked = model.topRelocationStates;

  // In report mode show all 14 modeled states (Stay + all 13 others).
  // In dashboard mode show Stay + selected + top 3 (McKenzie item 8).
  const shownRanked =
    mode === "report"
      ? ranked
      : (() => {
          const seen = new Set<string>();
          const pick: typeof ranked = [];
          const add = (r: (typeof ranked)[number]) => {
            if (!seen.has(r.code)) {
              seen.add(r.code);
              pick.push(r);
            }
          };
          for (const code of dests) {
            const m = ranked.find((r) => r.code === code);
            if (m) add(m);
          }
          for (const r of ranked.slice(0, 3)) add(r);
          return pick;
        })();

  // Selected states show their fully re-optimized result; others show the faster estimate.
  const selectedRows = model.report.relocation.selected;
  const displayedDelta = (r: (typeof ranked)[number]) => {
    const sel = selectedRows.find((s) => s.code === r.code);
    return sel ? sel.deltaVsStay : r.deltaVsStay;
  };

  const renderIncomeCell = (
    code: string,
    name: string,
    realStateTax: number,
    realPreMoveStateTax: number,
    isStay: boolean
  ) => {
    const cat = STATE_CATALOG.find((s) => s.code === code);
    const destNoIncomeTax = cat?.incomeTax === "none";

    if (isStay) {
      if (realStateTax === 0 && code === "WA") {
        return (
          <>
            <div><strong>$0</strong></div>
            <div className="cell-sub">Below Washington tax thresholds</div>
          </>
        );
      }
      if (realStateTax === 0 && destNoIncomeTax) {
        return <strong>No income tax</strong>;
      }
      return <strong>{fmtUsd(realStateTax)}</strong>;
    }

    // Relocation row
    if (destNoIncomeTax) {
      if (hasPreMoveYears && homeHasIncomeTax) {
        return (
          <>
            <div><strong>{fmtUsd(realStateTax)}</strong></div>
            <div className="cell-sub">
              {fmtUsd(realPreMoveStateTax)} in {homeName} before {plan.moveYear}; no income tax in {name} after
            </div>
          </>
        );
      }
      if (realStateTax === 0) {
        return <strong>No income tax</strong>;
      }
      return <strong>{fmtUsd(realStateTax)}</strong>;
    }

    return <strong>{fmtUsd(realStateTax)}</strong>;
  };

  const renderEstateCell = (
    code: string,
    name: string,
    stateEstate: number,
    waSitus: number,
    orSitus: number
  ) => {
    const cat = STATE_CATALOG.find((s) => s.code === code);
    const destNoEstateTax = cat?.estateTax === "none";
    if (stateEstate === 0 && destNoEstateTax) {
      return <span>No estate tax</span>;
    }
    if (stateEstate > 0 && destNoEstateTax) {
      // BUG-011: split estate tax owed to Washington and to other states (e.g. Oregon property).
      const wa = Math.max(0, Math.min(waSitus, stateEstate));
      const or = Math.max(0, Math.min(orSitus, stateEstate - wa));
      const other = Math.max(0, stateEstate - wa - or);
      const parts: string[] = [];
      if (wa > 0) parts.push(`${fmtCompact(wa)} Washington tax on property kept there`);
      if (or > 0) parts.push(`${fmtCompact(or)} Oregon estate tax on property kept there`);
      if (other > 0) parts.push(`${fmtCompact(other)} estate tax on property kept in other states`);
      return (
        <>
          <div>{fmtCompact(stateEstate)}</div>
          <div className="cell-sub">
            {parts.length > 0
              ? `${name} has no estate tax; this is ${parts.join(" + ")}.`
              : `${name} has no estate tax; this is estate tax on property kept in another state.`}
          </div>
        </>
      );
    }
    return <span>{fmtCompact(stateEstate)}</span>;
  };

  // BUG-010: the headline describes the selected state, using the same value as its displayed row.
  const selectedHeadline = dests
    .map((code) => ranked.find((r) => r.code === code))
    .find((r) => !!r);
  const best = selectedHeadline ?? ranked[0];
  const bestDelta = best ? displayedDelta(best) : 0;
  const worst = ranked[ranked.length - 1];
  const worstDelta = worst ? displayedDelta(worst) : 0;

  return (
    <div style={{ marginTop: 18 }} data-testid="state-comparison-table">
      <h3 style={{ fontSize: 14, margin: "0 0 4px" }}>State comparison</h3>
      {best && (
        <p className="card-sub" style={{ marginBottom: 10 }}>
          For this household, moving to {best.name} could leave your heirs about {fmtCompact(Math.abs(bestDelta))}{" "}
          {bestDelta >= 0 ? "more" : "less"} than staying in {homeName}.
          {worst && worst.code !== best.code && worstDelta < -1000
            ? ` ${worst.name} comes out about ${fmtCompact(-worstDelta)} lower.`
            : ""}
        </p>
      )}
      {mode === "report" && (
        <p className="field-hint" style={{ margin: "6px 0 4px" }} data-testid="state-comparison-why">
          Why: the same plan can leave different amounts to your heirs depending on the state you live in.
        </p>
      )}
      <div className="table-wrap state-comparison-scroll">
        <table className="data-table state-comparison-grid">
          <thead>
            <tr>
              <th>State</th>
              <th className="num">State income tax, lifetime (today&apos;s dollars)</th>
              <th className="num">State estate tax ({basisLabel})</th>
              {hasWaProp && <th className="num">WA property estate tax ({basisLabel})</th>}
              <th className="num">Net to heirs ({basisLabel})</th>
              <th className="num">Difference vs. staying ({basisLabel})</th>
            </tr>
          </thead>
          <tbody>
            <tr className="active-row">
              <td><strong>Stay in {homeName}</strong></td>
              <td className="num">{renderIncomeCell(homeCode, homeName, stay.realStateTax, 0, true)}</td>
              <td className="num">{renderEstateCell(homeCode, homeName, stay.stateEstate, stay.waSitusEstateTax ?? 0, stay.orSitusEstateTax ?? 0)}</td>
              {hasWaProp && <td className="num">{homeCode === "WA" ? "Included" : fmtCompact(stay.waSitusEstateTax ?? 0)}</td>}
              <td className="num"><strong>{fmtCompact(stay.netHeirs)}</strong></td>
              <td className="num">$0</td>
            </tr>
            {shownRanked.map((r) => {
              // Use re-optimized metrics if this state is selected
              const sel = model.report.relocation.selected.find((s) => s.code === r.code);
              const realStateTax = sel ? sel.realStateTax : r.realStateTax;
              const realPreMove = sel ? sel.realPreMoveStateTax : r.realPreMoveStateTax;
              const stateEstate = sel ? sel.stateEstate : r.stateEstate;
              const waSitus = sel ? sel.waPropertyEstateTax : r.waSitusEstateTax;
              const orSitus = sel ? sel.orPropertyEstateTax ?? 0 : r.orSitusEstateTax ?? 0;
              const netHeirs = sel ? sel.netHeirs : r.netHeirs;
              const delta = sel ? sel.deltaVsStay : r.deltaVsStay;
              return (
                <tr key={r.code}>
                  <td>{r.name}</td>
                  <td className="num">{renderIncomeCell(r.code, r.name, realStateTax, realPreMove, false)}</td>
                  <td className="num">{renderEstateCell(r.code, r.name, stateEstate, waSitus, orSitus)}</td>
                  {hasWaProp && <td className="num">{waSitus > 0 ? fmtCompact(waSitus) : "$0"}</td>}
                  <td className="num"><strong>{fmtCompact(netHeirs)}</strong></td>
                  <td className="num">
                    <span className={delta >= 0 ? "delta-pos" : "delta-neg"}>
                      {fmtSignedCompact(delta)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="field-hint" style={{ marginTop: 8 }}>
        State estate tax includes tax on property kept in any state. WA property estate tax is the part of that total due to property in Washington; it is already included.
      </p>
    </div>
  );
};
