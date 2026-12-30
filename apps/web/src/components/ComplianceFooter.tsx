import { MODELED_FEDERAL_NOTE, UNMODELED_ITEMS, stateHohDisclosures } from "@fire/engine";
import React from "react";
import {
  ENGINE_VERSION,
  formatPlanStartYearNote,
  isProjectedStartYear,
  resolvePlanStartYear,
  type ModelResult,
  type PlanInput,
} from "@fire/engine";

interface ComplianceFooterProps {
  plan: PlanInput;
  model: ModelResult;
}

export const ComplianceFooter: React.FC<ComplianceFooterProps> = ({ plan, model }) => {
  const { meta } = model;
  const startYear = resolvePlanStartYear(plan);
  const projected = isProjectedStartYear(startYear);

  return (
    <footer className="compliance-footer" aria-label="Tax law parameters, sources, and disclaimer">
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <strong>Active Enacted Tax Parameters &amp; Guardrails</strong>
        <span>
          Engine v{meta.engineVersion} · Tax Params {meta.paramsVersion} · Verified {meta.verifiedDate}
        </span>
      </div>
      <div style={{ marginBottom: 8 }} data-testid="plan-start-year-note">
        {projected && (
          <span className="badge" style={{ marginRight: 6, background: "var(--warning-subtle)", color: "var(--warning)" }}>
            Projected
          </span>
        )}
        <span>{formatPlanStartYearNote(startYear)}</span>
      </div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
        <span className="badge">
          Temporary senior deduction: Scheduled to end after 2028
        </span>
        <span className="badge">
          Funding:{" "}
          {plan.conversionFunding === "cash_high_basis"
            ? "Cash/Brokerage"
            : plan.conversionFunding === "brokerage_only"
            ? "Brokerage First"
            : "IRA Withholding"}
        </span>
        <span className="badge">
          Heirs: {plan.beneficiaryCount} beneficiaries ({plan.heirFedRate}% fed / {plan.heirStateRate}% state)
        </span>
        {plan.irmaaGuard && <span className="badge badge-ok">Medicare surcharge guard ON</span>}
        {plan.bracket24Guard && <span className="badge badge-ok">24% Guard ON</span>}
        {plan.wa1mGuard && <span className="badge badge-ok">WA $1M Guard ON</span>}
      </div>
      {stateHohDisclosures(plan).length > 0 && (
        <div style={{ marginBottom: 6 }} data-testid="dashboard-state-hoh">
          {stateHohDisclosures(plan).map((note) => <div key={note}>{note}</div>)}
        </div>
      )}
      <div style={{ marginBottom: 6 }}>
        <strong>Modeled law &amp; assumptions:</strong>{" "}
        {meta.uncertainFlags.map((f) => f.label + " (" + f.status + ")").join(" · ")}
      </div>
      <div style={{ marginBottom: 6 }}>
        <strong>v{ENGINE_VERSION.split(".")[0]}.{ENGINE_VERSION.split(".")[1]} scope:</strong>{" "}
        {MODELED_FEDERAL_NOTE} This plan doesn't cover:
        <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
          {UNMODELED_ITEMS.map((item) => <li key={item}>{item}</li>)}
          {stateHohDisclosures(plan).map((note) => <li key={note}>{note}</li>)}
        </ul>
      </div>
      <details className="sources-details" style={{ marginBottom: 8 }} data-testid="dashboard-sources">
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>
          Sources ({meta.sources.length})
        </summary>
        <ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>
          {meta.sources.map((src, i) => (
            <li key={i} style={{ marginBottom: 3 }}>{src}</li>
          ))}
        </ul>
      </details>
      <div>
        <strong>Disclaimer:</strong> PostFIRE provides educational planning estimates only—not tax,
        legal, or investment advice. Verify all figures and strategies with a qualified CPA or
        estate attorney before executing Roth conversions, property sales, relocations, or trust
        elections. All financial inputs stay local in your browser.
      </div>
    </footer>
  );
};
