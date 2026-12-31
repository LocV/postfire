import { MODELED_FEDERAL_NOTE, UNMODELED_ITEMS, stateHohDisclosures } from "@fire/engine";
import React from "react";
import {
  formatPlanStartYearNote,
  resolveDestStates,
  resolvePlanStartYear,
  type ModelResult,
  type PlanInput,
  type PropertyType,
} from "@fire/engine";
import { RelocationStatePicker } from "./RelocationStatePicker";
import { PlanStatusChip } from "./PlanStatusChip";
import { StateComparisonTable } from "./StateComparisonTable";
import { resolveSsMode } from "./SocialSecurityBlock";
import { fmtCompact, fmtSignedCompact, fmtUsd } from "../utils/format";

interface PlanReportProps {
  plan: PlanInput;
  model: ModelResult;
  onChangePlan: (patch: Partial<PlanInput>) => void;
  onOpenIntakeStep: (step: 1 | 2 | 3) => void;
  onInspectYear?: (year: number) => void;
}

function absCompact(n: number): string {
  return fmtCompact(Math.abs(n));
}

function taxPhrase(savings: number): string {
  if (Math.round(savings) === 0) return "leaves lifetime taxes about unchanged";
  if (savings > 0) return "lowers lifetime taxes by about " + absCompact(savings);
  return "raises lifetime taxes by about " + absCompact(savings);
}

function heirsPhrase(delta: number): string {
  if (Math.round(delta) === 0) return "leaves your heirs about the same amount";
  if (delta > 0) return "leaves your heirs " + absCompact(delta) + " more";
  return "leaves your heirs " + absCompact(delta) + " less";
}

const PROP_TYPE_LABEL: Record<PropertyType, string> = {
  primary_residence: "Primary home",
  vacation_home: "Vacation home / cabin",
  rental_property: "Rental property",
  other_major_asset: "Other major asset",
};

export const PlanReport: React.FC<PlanReportProps> = ({
  plan,
  model,
  onChangePlan,
  onOpenIntakeStep,
  onInspectYear,
}) => {
  const { report, meta } = model;
  const { summary, conversionRationale, properties, relocation, checklist } = report;
  const startYear = resolvePlanStartYear(plan);
  const destCodes = resolveDestStates(plan);
  const doneSet = new Set(plan.checklistDone ?? []);

  // Round 2 #10: Modeled health costs in today's dollars (2.5% inflation)
  const sched = model.activeRun.schedule;
  const nw = model.activeRun.netWorth;
  const preMedicareToday = Math.round(
    sched.reduce((sum, r, i) => sum + (r.netHealthPrem ?? 0) * (nw[i]?.realFac ?? 1), 0)
  );
  const irmaaToday = Math.round(
    sched.reduce((sum, r, i) => sum + (r.irmaaCaused + r.priorIrmaaPaid) * (nw[i]?.realFac ?? 1), 0)
  );
  const totalHealthToday = preMedicareToday + irmaaToday;
  const hasPreMedCfg = Boolean(
    plan.preMedicareHealth?.enabled && plan.preMedicareHealth.coverageType !== "none"
  );
  const modeledHealthLine =
    hasPreMedCfg && preMedicareToday === 0
      ? `Modeled health costs: ${fmtUsd(totalHealthToday)} in today's dollars. Pre-Medicare health insurance premiums are $0 in this plan. Medicare income surcharges (IRMAA) are ${fmtUsd(irmaaToday)}. Standard Medicare premiums (Part B and Part D) aren't included.`
      : hasPreMedCfg || preMedicareToday > 0
      ? `Modeled health costs: ${fmtUsd(totalHealthToday)} in today's dollars. This includes ${fmtUsd(preMedicareToday)} for Marketplace, COBRA, or employer or spouse health insurance before Medicare, and ${fmtUsd(irmaaToday)} for Medicare income surcharges (IRMAA). Standard Medicare premiums (Part B and Part D) aren't included.`
      : `Modeled health costs: ${fmtUsd(totalHealthToday)} in today's dollars. No premium was entered for health insurance before Medicare, so none is counted. Medicare income surcharges (IRMAA) are ${fmtUsd(irmaaToday)}. Standard Medicare premiums (Part B and Part D) aren't included.`;

  const ssMode = resolveSsMode(plan);
  const isCouple = plan.household === "couple";
  const ssMissing =
    !plan.isSample &&
    (ssMode === "unknown" ||
      (ssMode === "estimate" && (plan.ssBenefitA || 0) <= 0 && (!isCouple || (plan.ssBenefitB || 0) <= 0)));
  const spendingUntouched = !plan.isSample && plan.spendingSource === "default";

  // Round 2 #9: One-time events totals in today's dollars
  const oteExpenses = (report.oneTimeEvents ?? []).filter((e) => e.kind === "expense");
  const oteInherits = (report.oneTimeEvents ?? []).filter((e) => e.kind === "inheritance");
  const oteExpTotal = oteExpenses.reduce((s, e) => s + (e.amountToday ?? e.amount), 0);
  const oteInhTotal = oteInherits.reduce((s, e) => s + (e.amountToday ?? e.amount), 0);
  const oteCount = (report.oneTimeEvents ?? []).length;
  const oteTakeaway =
    oteExpenses.length > 0 && oteInherits.length > 0
      ? `${oteCount} one-time events are included: ${fmtUsd(oteExpTotal)} in expenses and ${fmtUsd(oteInhTotal)} in inheritances, in today's dollars.`
      : oteExpenses.length > 0
      ? `${oteCount} one-time ${oteCount === 1 ? "event is" : "events are"} included: ${fmtUsd(oteExpTotal)} in expenses, in today's dollars.`
      : `${oteCount} one-time ${oteCount === 1 ? "event is" : "events are"} included: ${fmtUsd(oteInhTotal)} in inheritances, in today's dollars.`;

  const homeName = relocation.stayBaseline.stateName;
  const primaryDest = relocation.selected[0];
  const relocTakeaway = primaryDest
    ? primaryDest.deltaVsStay >= 0
      ? `Moving to ${primaryDest.name} in ${primaryDest.moveYear} could leave your heirs ${fmtCompact(primaryDest.deltaVsStay)} more than staying in ${homeName}.`
      : `Moving to ${primaryDest.name} in ${primaryDest.moveYear} could leave your heirs ${fmtCompact(-primaryDest.deltaVsStay)} less than staying in ${homeName}.`
    : `Choose a state below to compare moving with staying in ${homeName}.`;

  const firstProp = properties[0];
  const propTakeaway = firstProp
    ? (() => {
        const sellBetter = firstProp.bestSellNetHeirsPV >= firstProp.holdNetHeirsPV;
        const delta = Math.abs(firstProp.bestSellNetHeirsPV - firstProp.holdNetHeirsPV);
        return sellBetter
          ? `Selling ${firstProp.propertyName} in ${firstProp.optimalSaleYear ?? startYear} could leave your heirs ${fmtCompact(delta)} more than holding it.`
          : `Holding ${firstProp.propertyName} could leave your heirs ${fmtCompact(delta)} more than selling it.`;
      })()
    : "No property is included in this plan.";
  const dollarLabel = plan.displayReal ? "Today's $" : "Future $";
  const householdLabel = plan.household === "couple" ? "You & your spouse" : "Individual";

  const toggleCheck = (id: string) => {
    const next = new Set(doneSet);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChangePlan({ checklistDone: Array.from(next) });
  };

  const printedDate = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <article className="card report" data-testid="plan-report">
      <div className="report-print-header">
        PostFIRE Plan Report · Printed {printedDate} · Tax parameters {meta.paramsVersion}
      </div>

      <div className="report-head">
        <div>
          <h1 className="report-title">Plan Report</h1>
          <div className="report-meta">
            Prepared for: <strong>{householdLabel}</strong> · Scenario:{" "}
            <strong>{summary.scenarioName ?? summary.strategyName}</strong> · Strategy:{" "}
            <strong>{summary.strategyName}</strong> · Dollars: <strong>{dollarLabel}</strong> ·
            Tax parameters {meta.paramsVersion} (verified {meta.verifiedDate})
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary no-print"
          data-testid="print-report-btn"
          onClick={() => window.print()}
        >
          Print / Save PDF
        </button>
      </div>

      {/* Section 1: Executive Summary & Roth Conversion Strategy */}
      <section className="report-section" data-testid="report-section-1">
        <h2>1. Executive Summary &amp; Roth Conversion Strategy</h2>
        <div style={{ marginBottom: 10 }}>
          <PlanStatusChip run={model.activeRun} />
        </div>
        {(ssMissing || spendingUntouched) && (
          <div className="info-note" style={{ marginBottom: 10 }} data-testid="report-missing-notes">
            {ssMissing && (
              <div>
                <span className="badge" style={{ marginRight: 6 }}>Estimate missing</span>
                Social Security isn&apos;t counted yet, so your later-year taxes and the value of Roth conversions may be understated.
              </div>
            )}
            {spendingUntouched && (
              <div>Spending is an estimate (typical level). Change it to yours in Step 3.</div>
            )}
          </div>
        )}
        <p className="report-takeaway">
          {summary.totalConversions > 0 && summary.conversionYears ? (
            <>
              Under <strong>{summary.scenarioName ?? summary.strategyName}</strong>, converting about{" "}
              <strong>{fmtCompact(summary.totalConversions)}</strong> from your Traditional accounts to
              Roth between{" "}
              <strong>
                {summary.conversionYears.start} and {summary.conversionYears.end}
              </strong>{" "}
              {taxPhrase(summary.lifetimeTaxSavingsPv)} (today's dollars) and{" "}
              {heirsPhrase(summary.heirsDeltaVsBase)} ({dollarLabel}).
            </>
          ) : (
            <>
              Under <strong>{summary.scenarioName ?? summary.strategyName}</strong> and strategy ({summary.strategyName}), no Roth conversions
              are scheduled; projected net to heirs is <strong>{fmtCompact(summary.netHeirs)}</strong>{" "}
              ({dollarLabel}).
            </>
          )}
        </p>

        <p className="field-hint" style={{ margin: "8px 0 4px" }}>
          Why this matters: money moved to Roth is taxed now, often at a lower rate, so less is left in Traditional accounts to be taxed later as required withdrawals or by your heirs.
        </p>
        <div className="table-wrap" style={{ margin: "8px 0 12px" }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Comparison ({dollarLabel})</th>
                <th className="num">Baseline (No Conv.)</th>
                <th className="num">{summary.strategyName}</th>
                <th className="num">Difference</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Lifetime taxes &amp; Medicare surcharges (today's dollars)</td>
                <td className="num">{fmtCompact(summary.pvTotalTaxBaseline)}</td>
                <td className="num">{fmtCompact(summary.pvTotalTax)}</td>
                <td className="num">
                  <span className={summary.lifetimeTaxSavingsPv >= 0 ? "delta-pos" : "delta-neg"}>
                    {fmtSignedCompact(-summary.lifetimeTaxSavingsPv)}
                  </span>
                </td>
              </tr>
              <tr>
                <td>
                  <strong>Projected Net to Heirs</strong>
                </td>
                <td className="num">{fmtCompact(summary.netHeirsBaseline)}</td>
                <td className="num">
                  <strong>{fmtCompact(summary.netHeirs)}</strong>
                </td>
                <td className="num">
                  <strong className={summary.heirsDeltaVsBase >= 0 ? "delta-pos" : "delta-neg"}>
                    {fmtSignedCompact(summary.heirsDeltaVsBase)}
                  </strong>
                </td>
              </tr>
              <tr>
                <td>{startYear} Recommended Conversion</td>
                <td className="num">$0</td>
                <td className="num">{fmtUsd(summary.firstYearConversion)}</td>
                <td className="num">{fmtSignedCompact(summary.firstYearConversion)}</td>
              </tr>
            </tbody>
          </table>
        </div>


        <div className="report-subsection" data-testid="report-income-health">
          <h3>
            Your retirement income and health costs
            {ssMissing && <span className="badge" style={{ marginLeft: 8 }}>Estimate missing</span>}
          </h3>
          <p className="field-hint" style={{ margin: "2px 0 6px" }}>
            Why this matters: health premiums and Medicare income surcharges are paid from the same savings as spending, and conversions can change the surcharge.
          </p>
          <ul>
            {(report.incomeAndHealthNotes ?? []).length > 0 ? (
              report.incomeAndHealthNotes.map((line, i) => <li key={i}>{line}</li>)
            ) : (
              <li>Social Security {plan.ssEnabled ? "is included" : "isn't counted"} in this plan.</li>
            )}
            <li data-testid="report-modeled-health-costs">
              <strong>{modeledHealthLine}</strong>
            </li>
          </ul>
        </div>

        {report.oneTimeEvents && report.oneTimeEvents.length > 0 && (
          <div className="report-subsection" data-testid="report-one-time-events">
            <h3>One-time events</h3>
            <p className="takeaway-line" style={{ margin: "2px 0 4px", fontSize: 13, fontWeight: 600 }}>{oteTakeaway}</p>
            <p className="field-hint" style={{ margin: "0 0 6px" }}>
              Why this matters: a large one-time cost or inheritance changes how much you need to withdraw, and so the tax in that year.
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th>Event</th>
                    <th className="num">Amount (today&apos;s $)</th>
                    <th>How it&apos;s treated</th>
                  </tr>
                </thead>
                <tbody>
                  {report.oneTimeEvents.map((ev, i) => (
                    <tr key={i}>
                      <td>{ev.year}</td>
                      <td>{ev.label}</td>
                      <td className="num">{fmtUsd(ev.amountToday ?? ev.amount)}</td>
                      <td>{ev.treatment}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <h3>Why convert?</h3>
        <ul>
          {conversionRationale.whyConvert.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>

        <h3>Why spread conversions across multiple years?</h3>
        <ul>
          {conversionRationale.pacingReasons.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>

        {conversionRationale.whyPaced.length > 0 && (
          <>
            <h3>Scheduled conversion years</h3>
            <p className="takeaway-line" style={{ margin: "2px 0 4px", fontSize: 13, fontWeight: 600 }}>
              The plan converts in {conversionRationale.whyPaced.length} years, {conversionRationale.whyPaced[0].year} to {conversionRationale.whyPaced[conversionRationale.whyPaced.length - 1].year}.
            </p>
            <p className="field-hint" style={{ margin: "0 0 6px" }}>
              Why these amounts: each year the plan converts up to the limit set by your tax bracket, Medicare surcharge tier, and the cash available to pay the tax.
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Year</th>
                    <th className="num">Your age</th>
                    <th className="num">Conversion</th>
                    <th className="num">Fed bracket</th>
                    <th>Why this amount</th>
                  </tr>
                </thead>
                <tbody>
                  {conversionRationale.whyPaced.map((r) => (
                    <tr key={r.year}>
                      <td>
                        {onInspectYear ? (
                          <button
                            type="button"
                            className="btn-link no-print-link"
                            onClick={() => onInspectYear(r.year)}
                          >
                            {r.year}
                          </button>
                        ) : (
                          r.year
                        )}
                      </td>
                      <td className="num">{r.ageA}</td>
                      <td className="num">{fmtUsd(r.amount)}</td>
                      <td className="num">{r.bracketRate}%</td>
                      <td>{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Section 2: Real Estate & Property Sale-Timing Strategy */}
      <section className="report-section" data-testid="report-section-2">
        <h2>2. Real Estate &amp; Property Sale-Timing Strategy</h2>
        <p className="takeaway-line" style={{ margin: "4px 0 4px", fontSize: 13, fontWeight: 600 }}>{propTakeaway}</p>
        <p className="field-hint" style={{ margin: "0 0 10px" }}>
          Why: the timing of a sale changes the taxable gain, the home-sale exclusion, and any mortgage payments.
        </p>
        {properties.length === 0 ? (
          <p>
            You haven&apos;t added any property or major asset yet.{" "}
            <button
              type="button"
              className="btn-link no-print"
              onClick={() => onOpenIntakeStep(2)}
            >
              Add property in Step 2 →
            </button>
          </p>
        ) : (
          <div className="report-prop-grid">
            {properties.map((pt) => {
              const recLabel =
                pt.recommendation === "hold_for_heirs"
                  ? "Hold for your heirs' step-up in basis"
                  : pt.recommendation === "sell_in_year"
                  ? `Consider selling in ${pt.optimalSaleYear}`
                  : pt.recommendation === "user_planned_sale"
                  ? `Planned sale in ${pt.optimalSaleYear}`
                  : `Close call (Hold vs. sell in ${pt.optimalSaleYear ?? "retirement"})`;
              return (
                <div key={pt.propertyId} className="property-card">
                  <div className="property-card-head">
                    <div>
                      <strong>{pt.propertyName}</strong> · {PROP_TYPE_LABEL[pt.propertyType]} ·{" "}
                      {pt.state}
                    </div>
                    <span className="badge">
                      Value {fmtCompact(pt.currentValue)}
                      {pt.mortgageBalance > 0 ? ` · Mortgage ${fmtCompact(pt.mortgageBalance)}` : ""}
                    </span>
                  </div>
                  <p className="report-takeaway" style={{ margin: "6px 0 10px" }}>
                    Recommendation: {recLabel}
                  </p>
                  <div className="grid-2" style={{ marginBottom: 10 }}>
                    <div className="metric-box">
                      <div className="metric-lbl">Whole-estate net to heirs if held (step-up in basis)</div>
                      <div className="metric-val">{fmtCompact(pt.holdNetHeirsPV)}</div>
                    </div>
                    <div className="metric-box">
                      <div className="metric-lbl">
                        Sell in {pt.optimalSaleYear ?? "best window"}
                      </div>
                      <div className="metric-val">{fmtCompact(pt.bestSellNetHeirsPV)}</div>
                    </div>
                  </div>
                  {pt.strategySplitNote && (
                    <div className="info-note" style={{ marginBottom: 8 }}>
                      {pt.strategySplitNote}
                    </div>
                  )}
                  {pt.liquidityNote && (
                    <div className="alert alert-warn" style={{ marginBottom: 8 }}>
                      {pt.liquidityNote}
                    </div>
                  )}
                  <ul>
                    {pt.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                  {pt.caveats.length > 0 && (
                    <div className="field-hint" style={{ marginTop: 6 }}>
                      Notes: {pt.caveats.join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: State Relocation Strategy */}
      <section className="report-section" data-testid="report-section-3">
        <h2>3. State Relocation Strategy</h2>
        <p className="takeaway-line" style={{ margin: "4px 0 4px", fontSize: 13, fontWeight: 600 }}>{relocTakeaway}</p>
        <p className="field-hint" style={{ margin: "0 0 8px" }}>
          Why: state income tax applies to conversions and withdrawals, and state estate tax applies to what you leave.
        </p>
        <ul>
          {relocation.whyMovingHelps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>

        <h3>Top 3 tax-friendly states for your plan</h3>
        <div className="grid-3 print-only" style={{ marginBottom: 14 }}>
          {relocation.topStates.map((st, idx) => (
            <div key={st.code} className="metric-box">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>
                  #{idx + 1} {st.name}
                </strong>
                <span className={st.deltaVsStay >= 0 ? "delta-pos" : "delta-neg"}>
                  {fmtSignedCompact(st.deltaVsStay)}
                </span>
              </div>
              <div className="field-hint" style={{ marginTop: 4 }}>
                {st.why}
              </div>
            </div>
          ))}
        </div>

        <p className="field-hint no-print" style={{ marginTop: -4, marginBottom: 10 }}>
          Top 3 differences use the fully re-optimized conversion schedule for states you already selected.
          Other states use a faster estimate that keeps the Stay-in-Washington conversion schedule, so a
          selected state can differ slightly from an unselected estimate.
        </p>
        <div className="no-print" style={{ marginBottom: 14 }}>
          <RelocationStatePicker
            value={destCodes}
            moveYear={plan.moveYear}
            homeState={plan.homeState}
            topStates={relocation.topStates}
            variant="inline"
            onChange={(patch) => onChangePlan(patch)}
          />
        </div>

        <p className="field-hint" style={{ margin: "6px 0 4px" }}>
          Why: the same plan can leave different amounts to your heirs depending on the state you live in.
        </p>
        <StateComparisonTable plan={plan} model={model} mode="report" />
        {relocation.selected.length > 0 && false && (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>State Scenario</th>
                  <th className="num">Move Year</th>
                  <th className="num">Lifetime tax (today's dollars)</th>
                  <th className="num">Net to Heirs</th>
                  <th className="num">Difference vs. Staying</th>
                  <th className="num">WA Property Estate Tax</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Stay in {relocation.stayBaseline.stateName}</td>
                  <td className="num">—</td>
                  <td className="num">{fmtCompact(relocation.stayBaseline.pvTotalTax)}</td>
                  <td className="num">{fmtCompact(relocation.stayBaseline.netHeirs)}</td>
                  <td className="num">$0</td>
                  <td className="num">{fmtCompact(relocation.stayBaseline.waPropertyEstateTax)}</td>
                </tr>
                {relocation.selected.map((s) => (
                  <tr key={s.code}>
                    <td>
                      <strong>Relocate → {s.name}</strong>
                    </td>
                    <td className="num">{s.moveYear}</td>
                    <td className="num">{fmtCompact(s.pvTotalTax)}</td>
                    <td className="num">
                      <strong>{fmtCompact(s.netHeirs)}</strong>
                    </td>
                    <td className="num">
                      <strong className={s.deltaVsStay >= 0 ? "delta-pos" : "delta-neg"}>
                        {fmtSignedCompact(s.deltaVsStay)}
                      </strong>
                    </td>
                    <td className="num">{fmtCompact(s.waPropertyEstateTax)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Section 4: Year-by-Year Action Checklist */}
      <section className="report-section" data-testid="report-section-4">
        <h2>4. Year-by-Year Action Checklist</h2>
        <p className="takeaway-line" style={{ margin: "4px 0 4px", fontSize: 13, fontWeight: 600 }}>
          {summary.firstYearConversion > 0
            ? `The first step is a ${fmtUsd(summary.firstYearConversion)} Roth conversion in ${startYear}.`
            : `No Roth conversion is planned for ${startYear}.`}
        </p>
        <p className="field-hint" style={{ margin: "0 0 10px" }}>
          Why: each step is tied to a year in the plan, such as a conversion, Medicare enrollment, or a Social Security start.
        </p>
        <div className="checklist-list">
          {checklist.map((yr) => (
            <div key={yr.year} className="checklist-year">
              <div className="checklist-year-head">
                <strong>{yr.year}</strong>
                <span className="field-hint">{yr.ageLabel}</span>
              </div>
              <ul className="checklist-items">
                {yr.actions.map((act) => {
                  const checked = doneSet.has(act.id);
                  return (
                    <li key={act.id} className={checked ? "checked" : ""}>
                      <label className="check-row" style={{ marginBottom: 4 }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheck(act.id)}
                        />
                        <span>{act.text}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="assume-box" style={{ marginTop: 14 }}>
          <strong>Standing reminders</strong>
          <ul>
            <li>Review this plan with a CPA before executing Roth conversions or property sales.</li>
            <li>
              Review trusts, beneficiary designations, and property titling with an estate attorney.
            </li>
          </ul>
        </div>
      </section>

      <section className="report-section" data-testid="report-limitations" style={{ marginTop: 18 }}>
        <h2>What this plan doesn't model</h2>
        <p className="takeaway-line" style={{ margin: "2px 0 6px", fontSize: 13, fontWeight: 600 }}>These results leave out a few things, listed below.</p>
        <p style={{ marginBottom: 8 }}>{MODELED_FEDERAL_NOTE}</p>
        <p>This plan doesn't model:</p>
        <ul>
          {UNMODELED_ITEMS.map((item) => <li key={item}>{item}</li>)}
          {stateHohDisclosures(plan).map((note) => <li key={note}>{note}</li>)}
        </ul>
      </section>

      <section className="report-section" data-testid="report-sources" style={{ marginTop: 18 }}>
        <h2>Data &amp; Tax Law Sources</h2>
        <p className="takeaway-line" style={{ margin: "2px 0 6px", fontSize: 13, fontWeight: 600 }}>These are the tax rules and data the plan uses.</p>
        <p style={{ marginBottom: 8 }}>{formatPlanStartYearNote(startYear)}</p>
        <ul>
          {meta.sources.map((src, i) => (
            <li key={i}>{src}</li>
          ))}
        </ul>
      </section>

      <footer className="compliance-footer" style={{ marginTop: 20 }}>
        <div>
          <strong>Tax parameters {meta.paramsVersion}</strong> (verified {meta.verifiedDate}).{" "}
          <strong>Disclaimer:</strong> PostFIRE provides educational planning estimates only—not
          tax, legal, or investment advice. All financial data stays locally encrypted in your
          browser.
        </div>
      </footer>
    </article>
  );
};
