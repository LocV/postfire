import React, { useEffect, useId, useRef, useState } from "react";
import type { AcaCliffSummary, PlanInput, ScenarioRun } from "@fire/engine";
import { retiresBeforeMedicare } from "./PreMedicareCallout";
import { fmtUsd } from "../utils/format";

export interface CliffWarningStripProps {
  plan: PlanInput;
  run: ScenarioRun;
  acaCliff?: AcaCliffSummary | null;
  onChange: (patch: Partial<PlanInput>) => void;
}

type DrawerKind = "irmaa" | "aca" | "wa";

interface YearRow {
  year: number;
  age: number;
  amount: number;
}

/**
 * Review fixes (McKenzie item 1): short one-line alerts for the banner area under the header.
 * Details and the limit toggle live in a drawer, so the plan is only changed by an explicit toggle.
 */
export const CliffWarningStrip: React.FC<CliffWarningStripProps> = ({
  plan,
  run,
  acaCliff,
  onChange,
}) => {
  const [drawer, setDrawer] = useState<DrawerKind | null>(null);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    if (!drawer) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawer(null);
        openerRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  const closeDrawer = () => {
    setDrawer(null);
    openerRef.current?.focus();
  };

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

  const basis = plan.displayReal ? "today's dollars" : "future dollars";
  const realFacByYear = new Map<number, number>();
  run.netWorth.forEach((p) => realFacByYear.set(p.year, p.realFac));
  const scale = (year: number, v: number) =>
    plan.displayReal ? v * (realFacByYear.get(year) ?? 1) : v;

  const irmaaRows: YearRow[] = run.schedule
    .filter((r) => r.irmaaCaused > 0)
    .map((r) => ({ year: r.year, age: r.ageA, amount: scale(r.year, r.irmaaCaused) }));
  const waRows: YearRow[] = run.schedule
    .filter((r) => r.waActiveThisYear && r.agi > 1000000)
    .map((r) => ({ year: r.year, age: r.ageA, amount: scale(r.year, r.agi - 1000000) }));
  const acaRows: YearRow[] = acaCliff
    ? acaCliff.crossingYears.map((y) => {
        const row = run.schedule.find((r) => r.year === y);
        return { year: y, age: row?.ageA ?? 0, amount: 0 };
      })
    : [];

  const showIrmaa = irmaaRows.length > 0 || plan.irmaaGuard;
  const showWa = waRows.length > 0 || plan.wa1mGuard;

  if (!showAcaCliff && !showAcaMedicaid && !showIrmaa && !showWa) return null;

  const openFrom = (kind: DrawerKind) => (e: React.MouseEvent<HTMLButtonElement>) => {
    openerRef.current = e.currentTarget;
    setDrawer(kind);
  };

  const irmaaN = irmaaRows.length;
  const acaN = acaRows.length;
  const waN = waRows.length;

  const irmaaLine = plan.irmaaGuard
    ? "Medicare surcharge limit on."
    : irmaaN + (irmaaN === 1 ? " year crosses" : " years cross") + " a Medicare surcharge tier.";
  const acaLine = plan.acaCliffGuard
    ? "ACA subsidy limit on."
    : acaN + (acaN === 1 ? " year goes" : " years go") + " over the ACA subsidy cutoff.";
  const waLine = plan.wa1mGuard
    ? "WA $1M income limit on."
    : waN + (waN === 1 ? " year exceeds" : " years exceed") + " $1M of income.";

  const seeLabel = (on: boolean | undefined, n: number) =>
    on ? "See details ›" : n === 1 ? "See year ›" : "See years ›";

  const line = (
    kind: DrawerKind,
    testId: string,
    text: string,
    on: boolean | undefined,
    n: number
  ) => (
    <p className="cliff-alert-line" data-testid={testId}>
      <strong>{text}</strong>{" "}
      <button type="button" className="btn-link" data-testid={testId + "-see"} onClick={openFrom(kind)}>
        {seeLabel(on, n)}
      </button>
    </p>
  );

  const toggle = (
    on: boolean | undefined,
    label: string,
    testId: string,
    patch: (next: boolean) => Partial<PlanInput>
  ) => (
    <label className="cliff-toggle" data-testid={testId}>
      <input
        type="checkbox"
        role="switch"
        checked={!!on}
        onChange={(e) => onChange(patch(e.target.checked))}
      />
      <span>{label}</span>
    </label>
  );

  const yearTable = (rows: YearRow[], amountHeader: string | null, testId: string) =>
    rows.length === 0 ? (
      <p className="field-hint" data-testid={testId + "-empty"}>No years are listed right now.</p>
    ) : (
      <div className="table-wrap">
        <table className="data-table" data-testid={testId}>
          <thead>
            <tr>
              <th>Year</th>
              <th className="num">Age</th>
              {amountHeader && <th className="num">{amountHeader}</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.year}>
                <td>{r.year}</td>
                <td className="num">{r.age}</td>
                {amountHeader && <td className="num">{fmtUsd(Math.round(r.amount))}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );

  const drawerTitle =
    drawer === "irmaa"
      ? "Medicare surcharge years"
      : drawer === "aca"
      ? "ACA subsidy cutoff years"
      : "WA $1M income years";

  return (
    <div className="cliff-alerts no-print" data-testid="cliff-strip" role="region" aria-label="Tax cliff alerts">
      {showIrmaa && line("irmaa", "cliff-irmaa", irmaaLine, plan.irmaaGuard, irmaaN)}
      {showAcaCliff && acaCliff && line("aca", "cliff-aca", acaLine, plan.acaCliffGuard, acaN)}
      {showWa && line("wa", "cliff-wa", waLine, plan.wa1mGuard, waN)}
      {showAcaMedicaid && acaCliff && (
        <p className="cliff-alert-line" data-testid="cliff-medicaid">
          <strong>Low-income years before Medicare.</strong> In {acaCliff.medicaidRangeYears.join(", ")},
          income is in the Medicaid range (below 138% of the federal poverty level). Check your state&apos;s
          Medicaid rules.
        </p>
      )}

      {drawer && (
        <div className="drawer-backdrop no-print" onClick={closeDrawer}>
          <aside
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid="cliff-drawer"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2 className="card-title" id={titleId}>{drawerTitle}</h2>
              <button ref={closeRef} type="button" className="btn btn-sm" onClick={closeDrawer}>
                Close
              </button>
            </div>

            {drawer === "irmaa" && (
              <>
                {yearTable(irmaaRows, "Medicare surcharge (" + basis + ")", "cliff-irmaa-table")}
                <p style={{ marginTop: 12 }}>
                  This limits Roth conversions so they don&apos;t push your income into the next Medicare
                  surcharge tier. If your other income already crosses a tier, some surcharge can remain.
                  Your saved plan updates right away.
                </p>
                {toggle(plan.irmaaGuard, "Limit Roth conversions below the next Medicare surcharge tier", "irmaa-limit-toggle", (next) => ({ irmaaGuard: next }))}
              </>
            )}

            {drawer === "aca" && acaCliff && (
              <>
                {yearTable(acaRows, null, "cliff-aca-table")}
                {acaCliff.totalLostSubsidy > 0 && (
                  <p className="field-hint">
                    About {fmtUsd(Math.round(scale(run.schedule[0]?.year ?? 2026, acaCliff.totalLostSubsidy)))} in
                    subsidies lost in total ({basis}). Roth conversions count toward this income.
                  </p>
                )}
                {acaCliff.guardCannotHelpYears.length > 0 && plan.acaCliffGuard && (
                  <p className="field-hint">
                    Even without Roth conversions, your income is over the subsidy cutoff in{" "}
                    {acaCliff.guardCannotHelpYears.join(", ")}. The limit can&apos;t keep the subsidy in{" "}
                    {acaCliff.guardCannotHelpYears.length === 1 ? "that year" : "those years"}.
                  </p>
                )}
                {acaCliff.usedEstimatedBenchmark && (
                  <p className="field-hint">Estimated — add your local Silver plan quote for exact numbers</p>
                )}
                <p style={{ marginTop: 12 }}>
                  This limits Roth conversions so your income stays under the ACA subsidy cutoff before
                  Medicare. Your saved plan updates right away.
                </p>
                {toggle(plan.acaCliffGuard, "Limit Roth conversions below the ACA subsidy cutoff", "aca-limit-toggle", (next) => ({ acaCliffGuard: next }))}
              </>
            )}

            {drawer === "wa" && (
              <>
                {yearTable(waRows, "Income over $1M (" + basis + ")", "cliff-wa-table")}
                <p style={{ marginTop: 12 }}>
                  This limits Roth conversions so income stays at or below $999,999, under Washington&apos;s
                  $1M threshold. Your saved plan updates right away.
                </p>
                {toggle(plan.wa1mGuard, "Limit Roth conversions so income stays at or below $999,999", "wa-limit-toggle", (next) => ({ wa1mGuard: next }))}
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
