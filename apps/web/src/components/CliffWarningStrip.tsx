import React from "react";
import type { AcaCliffSummary, PlanInput, ScenarioRun } from "@fire/engine";
import { retiresBeforeMedicare } from "./PreMedicareCallout";
import { fmtUsd } from "../utils/format";

export interface CliffWarningStripProps {
  plan: PlanInput;
  run: ScenarioRun;
  acaCliff?: AcaCliffSummary | null;
  onChange: (patch: Partial<PlanInput>) => void;
}

export const CliffWarningStrip: React.FC<CliffWarningStripProps> = ({
  plan,
  run,
  acaCliff,
  onChange,
}) => {
  const preMed = plan.preMedicareHealth;
  const acaEligible =
    !!preMed?.enabled &&
    (preMed.coverageType === "aca_marketplace" || preMed.coverageType === "cobra") &&
    retiresBeforeMedicare(plan);
  const showAcaCliff =
    acaEligible &&
    !!acaCliff &&
    (acaCliff.crossingYears.length > 0 ||
      acaCliff.guardActive ||
      !!plan.acaCliffGuard ||
      acaCliff.guardCannotHelpYears.length > 0);
  const showAcaMedicaid =
    acaEligible && !!acaCliff && acaCliff.medicaidRangeYears.length > 0;

  const irmaaYears = run.schedule.filter((r) => r.irmaaCaused > 0);
  const waYears = run.schedule.filter((r) => r.waActiveThisYear && r.agi > 1000000);
  const showIrmaa = irmaaYears.length > 0 || plan.irmaaGuard;
  const showWa = waYears.length > 0 || plan.wa1mGuard;

  if (!showAcaCliff && !showAcaMedicaid && !showIrmaa && !showWa) return null;

  const irmaaList = irmaaYears
    .slice(0, 4)
    .map((r) => r.year + " (age " + r.ageA + ", " + fmtUsd(r.irmaaCaused) + " Medicare surcharge)")
    .join("; ");
  const waList = waYears
    .slice(0, 4)
    .map((r) => r.year + " (age " + r.ageA + ", " + fmtUsd(r.agi - 1000000) + " over $1M of income)")
    .join("; ");

  return (
    <div className="cliff-strip" data-testid="cliff-strip" role="status">
      {showAcaCliff && acaCliff && (
        <div className="cliff-item" data-testid="cliff-aca">
          <div>
            <strong>ACA subsidy cliff.</strong>{" "}
            {acaCliff.guardCannotHelpYears.length > 0 && plan.acaCliffGuard ? (
              <>
                Even without Roth conversions, your income is over the subsidy cutoff in{" "}
                {acaCliff.guardCannotHelpYears.join(", ")}. The guard can&apos;t keep the subsidy in{" "}
                {acaCliff.guardCannotHelpYears.length === 1 ? "that year" : "those years"}.
              </>
            ) : plan.acaCliffGuard ? (
              <>
                Guard is on — conversions are limited so your income stays under the subsidy cutoff
                before Medicare.
              </>
            ) : (
              <>
                {acaCliff.crossingYears.length}{" "}
                {acaCliff.crossingYears.length === 1 ? "year" : "years"} before Medicare{" "}
                {acaCliff.crossingYears.length === 1 ? "goes" : "go"} over the subsidy cutoff:{" "}
                {acaCliff.crossingYears.join(", ")}. About {fmtUsd(acaCliff.totalLostSubsidy)} in
                subsidies lost in total. Roth conversions count toward this income.
              </>
            )}
            {acaCliff.usedEstimatedBenchmark && (
              <div className="field-hint" style={{ marginTop: 3 }}>
                Estimated — add your local Silver plan quote for exact numbers
              </div>
            )}
          </div>
          <button
            type="button"
            className={"btn btn-sm" + (plan.acaCliffGuard ? " btn-primary" : "")}
            aria-pressed={!!plan.acaCliffGuard}
            data-testid="aca-cliff-toggle"
            onClick={() => onChange({ acaCliffGuard: !plan.acaCliffGuard })}
          >
            {plan.acaCliffGuard ? "ACA guard on" : "Keep me under"}
          </button>
        </div>
      )}

      {showAcaMedicaid && acaCliff && (
        <div className="cliff-item" data-testid="cliff-medicaid">
          <div>
            <strong>Low-income years before Medicare.</strong> In{" "}
            {acaCliff.medicaidRangeYears.join(", ")}, income is in the Medicaid range (below 138%
            of the federal poverty level). Check your state&apos;s Medicaid rules.
          </div>
        </div>
      )}

      {showIrmaa && (
        <div className="cliff-item">
          <div>
            <strong>Medicare surcharge cliff.</strong>{" "}
            {plan.irmaaGuard
              ? "Guard is on — conversions are capped below the next Medicare surcharge tier."
              : irmaaYears.length +
                " projected year" +
                (irmaaYears.length === 1 ? "" : "s") +
                " cross a Medicare surcharge tier: " +
                irmaaList +
                (irmaaYears.length > 4 ? "…" : "")}
          </div>
          <button
            type="button"
            className={"btn btn-sm" + (plan.irmaaGuard ? " btn-primary" : "")}
            aria-pressed={plan.irmaaGuard}
            onClick={() => onChange({ irmaaGuard: !plan.irmaaGuard })}
          >
            {plan.irmaaGuard ? "Medicare surcharge guard on" : "Keep me under"}
          </button>
        </div>
      )}

      {showWa && (
        <div className="cliff-item">
          <div>
            <strong>WA $1M cliff.</strong>{" "}
            {plan.wa1mGuard
              ? "Guard is on — conversions are capped so income stays at or below $999,999."
              : waYears.length +
                " projected year" +
                (waYears.length === 1 ? "" : "s") +
                " exceed $1M of income: " +
                waList +
                (waYears.length > 4 ? "…" : "")}
          </div>
          <button
            type="button"
            className={"btn btn-sm" + (plan.wa1mGuard ? " btn-primary" : "")}
            aria-pressed={plan.wa1mGuard}
            onClick={() => onChange({ wa1mGuard: !plan.wa1mGuard })}
          >
            {plan.wa1mGuard ? "WA $1M guard on" : "Keep me under"}
          </button>
        </div>
      )}
    </div>
  );
};
