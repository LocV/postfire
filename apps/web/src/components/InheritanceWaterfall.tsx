import React from "react";
import type { PlanInput, ScenarioRun } from "@fire/engine";
import { fmtCompact } from "../utils/format";

interface InheritanceWaterfallProps {
  plan: PlanInput;
  run: ScenarioRun;
}

/** Same display threshold used for tiny leftover Traditional IRA balances. */
export function displayTinyAmount(value: number): number {
  return Math.abs(value) < 500 ? 0 : value;
}

export const InheritanceWaterfall: React.FC<InheritanceWaterfallProps> = ({ plan, run }) => {
  const m = run.metrics;
  const maxVal = Math.max(1, m.grossEstate);
  const basisLabel = plan.displayReal ? "Today's $" : "Future $";
  const heirTax = displayTinyAmount(m.heirTax);

  const rows = [
    { label: "Total left behind (" + run.secondDeathYear + ")", val: m.grossEstate, color: "var(--bar-a)" },
    { label: "− Federal Estate Tax", val: -m.fedEstate, color: "var(--danger)" },
    { label: "− " + (run.stateEstateLabel ?? "State Estate Tax (" + run.finalState + ")"), val: -m.stateEstate, color: "var(--warning)" },
    { label: "− Income tax on inherited IRAs (" + plan.beneficiaryCount + " heirs)", val: heirTax === 0 ? 0 : -heirTax, color: "var(--danger)" },
    { label: "= Left for your heirs after taxes", val: m.netHeirs, color: "var(--success)" },
  ];

  return (
    <section className="card" aria-label="Inheritance waterfall">
      <h3 className="card-title">What your heirs receive ({basisLabel})</h3>
      <p className="takeaway-line" style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 600 }}>
        After estate tax and your heirs&apos; tax on inherited IRAs, your heirs keep {fmtCompact(m.netHeirs)}.
      </p>
      <p className="card-sub">
        Traditional retirement accounts {fmtCompact(displayTinyAmount(m.endTrad))} + Roth accounts {fmtCompact(m.endRoth)} + taxable savings {fmtCompact(m.endTaxable)} + home and property {fmtCompact(m.endHomeEq)}. Inherited IRA income tax is an estimate over 10 years.
      </p>
      {rows.map((r) => {
        const pct = Math.min(100, (Math.abs(r.val) / maxVal) * 100);
        return (
          <div key={r.label} className="wf-row">
            <span style={{ fontWeight: r.label.startsWith("=") ? 700 : 500 }}>{r.label}</span>
            <div className="wf-bar-track">
              <div className="wf-bar-fill" style={{ width: pct + "%", background: r.color }} />
            </div>
            <strong style={{ textAlign: "right" }}>{r.val < 0 ? "−" + fmtCompact(Math.abs(r.val)) : fmtCompact(r.val)}</strong>
          </div>
        );
      })}
    </section>
  );
};
