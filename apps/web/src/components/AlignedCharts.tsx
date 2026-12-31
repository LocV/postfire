import React, { useMemo, useRef, useState } from "react";
import {
  resolveDestStates,
  stateNameFromCode,
  type NetWorthPoint,
  type PlanInput,
  type ScenarioId,
  type ScenarioRun,
  type ScheduleRow,
} from "@fire/engine";
import { fmtCompact, fmtUsd } from "../utils/format";
import { normalizeMilestoneLabel, selectChartMilestones } from "./milestoneLayout";
import { InfoPopover } from "./InfoPopover";

interface AlignedChartsProps {
  plan: PlanInput;
  run: ScenarioRun;
  baselineRun: ScenarioRun;
  onSelectScenario: (id: ScenarioId) => void;
  onChooseRelocation: () => void;
  onInspectYear: (row: ScheduleRow) => void;
  cliffStrip?: React.ReactNode;
}

export const AlignedCharts: React.FC<AlignedChartsProps> = ({
  plan,
  run,
  baselineRun,
  onSelectScenario,
  onChooseRelocation,
  onInspectYear,
  cliffStrip,
}) => {
  const dests = resolveDestStates(plan);
  const isCouple = plan.household === "couple";
  const homeShort = stateNameFromCode(plan.homeState) || "WA";
  const relocTabLabel =
    dests.length === 0
      ? "Relocate → choose state"
      : dests.length === 1
      ? `Relocate → ${stateNameFromCode(dests[0])} (${plan.moveYear})`
      : `Relocate → ${stateNameFromCode(dests[0])} / ${stateNameFromCode(dests[1])} (${plan.moveYear})`;

  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
  const barRefs = useRef<(SVGGElement | null)[]>([]);

  const nw = run.netWorth;
  const baseNw = baselineRun.netWorth;
  const sched = run.schedule;
  const n = sched.length;
  const W = 1120;
  const padL = 62;
  const padR = 16;
  const plotW = W - padL - padR;
  const stepX = n > 0 ? plotW / n : 20;
  const barW = Math.max(4, stepX - 3);
  const segGap = 1.5;

  const scaleNw = (p: NetWorthPoint, val: number) => (plan.displayReal ? val * p.realFac : val);
  const hasAnyTaxable = useMemo(() => nw.some((p) => p.taxable + (p.hsa ?? 0) > 0), [nw]);

  const milestoneLabels = useMemo(
    () => selectChartMilestones(nw, isCouple, padL, stepX, barW, plotW, 4),
    [nw, isCouple, stepX, barW, plotW]
  );
  const MILESTONE_ROWS = Math.max(1, ...milestoneLabels.map((m) => m.row + 1));
  const MILESTONE_ROW_H = 18;
  const topPadT = 12 + MILESTONE_ROWS * MILESTONE_ROW_H;
  const topPadB = 34;
  const topPlotH = 220;
  const topH = topPadT + topPlotH + topPadB;

  const maxNw = Math.max(
    100000,
    ...nw.map((p) => scaleNw(p, p.traditional + p.roth + p.taxable + (p.hsa ?? 0))),
    ...baseNw.map((p) => scaleNw(p, p.traditional + p.roth + p.taxable + (p.hsa ?? 0)))
  );

  const firstRmdIdx = useMemo(() => sched.findIndex((r) => r.rmd > 0), [sched]);
  const rmdBandX = firstRmdIdx >= 0 ? padL + firstRmdIdx * stepX - 1 : null;
  const rmdBandW = rmdBandX != null ? padL + n * stepX - rmdBandX : 0;

  const baselinePath = useMemo(() => {
    if (baseNw.length === 0) return "";
    return baseNw
      .map((p, i) => {
        const tot = scaleNw(p, p.traditional + p.roth + p.taxable + (p.hsa ?? 0));
        const x = padL + i * stepX + barW / 2;
        const y = topPadT + topPlotH - (tot / maxNw) * topPlotH;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }, [baseNw, plan.displayReal, maxNw, stepX, barW, topPadT]);

  const botPadT = 18;
  const botPadB = 38;
  const botPlotH = 148;
  const botH = botPadT + botPlotH + botPadB;
  const maxConv = Math.max(50000, ...sched.map((r) => r.convTotal));

  const startYear = sched[0]?.year ?? plan.planStartYear ?? 2026;
  const endYear = sched[n - 1]?.year ?? startYear;
  const startTotal = n > 0 ? scaleNw(nw[0], nw[0].traditional + nw[0].roth + nw[0].taxable + (nw[0].hsa ?? 0)) : 0;
  const endTotal = n > 0 ? scaleNw(nw[n - 1], nw[n - 1].traditional + nw[n - 1].roth + nw[n - 1].taxable + (nw[n - 1].hsa ?? 0)) : 0;
  const savingsTakeaway =
    endTotal >= startTotal
      ? `Savings grow from ${fmtCompact(startTotal)} to ${fmtCompact(endTotal)} by ${endYear}.`
      : `Savings fall from ${fmtCompact(startTotal)} to ${fmtCompact(endTotal)} by ${endYear}.`;

  const convYears = sched.filter((r) => r.convTotal > 0);
  const convTakeaway =
    convYears.length > 0
      ? `The plan converts ${fmtCompact(run.metrics.totalConv)} to Roth between ${convYears[0].year} and ${convYears[convYears.length - 1].year}.`
      : "The plan makes no Roth conversions.";

  const labelStep = n > 30 ? 5 : n > 18 ? 3 : 2;
  const focusedRow = activeIdx !== null ? sched[activeIdx] : null;
  const focusedNw = activeIdx !== null ? nw[activeIdx] : null;

  const handleBarKeyDown = (idx: number, e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setActiveIdx(idx);
      setMousePos(null);
      onInspectYear(sched[idx]);
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      const next = Math.min(n - 1, idx + 1);
      setActiveIdx(next);
      setMousePos(null);
      barRefs.current[next]?.focus();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      const prev = Math.max(0, idx - 1);
      setActiveIdx(prev);
      setMousePos(null);
      barRefs.current[prev]?.focus();
    } else if (e.key === "Escape") {
      setActiveIdx(null);
      setMousePos(null);
    }
  };

  return (
    <section className="card chart-stack" aria-label="Savings and Roth conversion charts" data-testid="aligned-charts">
      <div className="row" style={{ marginBottom: 8, gap: 10 }}>
        <div>
          <h2 className="card-title">Your savings over time</h2>
          <p className="card-sub" style={{ marginBottom: 0 }}>
            {savingsTakeaway}
          </p>
        </div>
        <div className="pill-group" role="tablist" aria-label="Scenario tabs">
          <button
            type="button"
            role="tab"
            aria-selected={plan.scenario === "baseline"}
            className={"pill" + (plan.scenario === "baseline" ? " active" : "")}
            onClick={() => onSelectScenario("baseline")}
          >
            Baseline (No Conv.)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={plan.scenario === "stay_wa"}
            className={"pill" + (plan.scenario === "stay_wa" ? " active" : "")}
            onClick={() => onSelectScenario("stay_wa")}
          >
            Optimized Stay in {homeShort}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={plan.scenario === "relocate"}
            className={"pill" + (plan.scenario === "relocate" ? " active" : "")}
            data-testid="scenario-tab-relocate"
            onClick={() => {
              if (dests.length === 0) {
                onChooseRelocation();
              } else {
                onSelectScenario("relocate");
              }
            }}
          >
            {relocTabLabel}
          </button>
        </div>
      </div>

      {cliffStrip}

      <div className="chart-legend-bar">
        <div className="chart-legend">
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "var(--bar-trad)" }} />
            Traditional IRA
          </span>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "var(--bar-a)" }} />
            Roth IRA
          </span>
          {hasAnyTaxable ? (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "var(--bar-taxable)" }} />
              Taxable (Cash + Brokerage)
            </span>
          ) : (
            <span className="legend-item" style={{ color: "var(--text-secondary)" }}>
              No taxable savings in this plan.
            </span>
          )}
          <span className="legend-item" data-testid="legend-cash-on-hand">
            Cash on hand at start: <strong>{fmtCompact(plan.cashBal || 0)}</strong>
            <InfoPopover label="About cash on hand">
              Cash on hand is your cash and savings, separate from brokerage in the model. It is included in Taxable (Cash + Brokerage) and grows at 3.5% a year.
            </InfoPopover>
          </span>
          <span className="legend-item">
            <span className="legend-dash" aria-hidden="true" />
            Doing nothing (total)
          </span>
          {firstRmdIdx >= 0 && (
            <span className="legend-item">
              <span className="legend-swatch legend-rmd-swatch" />
              RMD years
            </span>
          )}
        </div>

        <div className="dollar-basis-caption" data-testid="dollar-basis-caption">
          {plan.displayReal
            ? "Shown in today's dollars: future amounts adjusted for 2.5% inflation."
            : "Shown in future dollars: the actual amounts in each year, before adjusting for inflation."}{" "}
          <InfoPopover label="About today's dollars and future dollars" align="right" testId="dollar-basis-info">
            <strong>Today&apos;s dollars</strong> show future amounts in today&apos;s buying power, so you can compare them with prices now.{" "}
            <strong>Future dollars</strong> show the actual amounts in each year, which look bigger because prices rise over time. We assume 2.5% inflation a year. Lifetime tax is always shown in today&apos;s dollars.
          </InfoPopover>
        </div>
      </div>

      <div className="chart-svg-wrap" onMouseLeave={() => { setActiveIdx(null); setMousePos(null); }}>
        <svg
          className="chart-svg"
          viewBox={`0 0 ${W} ${topH}`}
          role="img"
          aria-label={`Your savings over time from ${startYear} to ${endYear}`}
        >
          {[0, 0.5, 1].map((frac) => {
            const val = maxNw * frac;
            const y = topPadT + topPlotH - frac * topPlotH;
            return (
              <g key={frac}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
                <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">
                  {fmtCompact(val)}
                </text>
              </g>
            );
          })}

          {rmdBandX != null && rmdBandW > 0 && (
            <g className="rmd-band" data-testid="rmd-band-top">
              <rect x={rmdBandX} y={topPadT} width={rmdBandW} height={topPlotH} fill="var(--rmd-band-fill)" />
              <line x1={rmdBandX} x2={rmdBandX} y1={topPadT} y2={topPadT + topPlotH} stroke="var(--rmd-band-edge)" strokeWidth="2" />
              <line x1={rmdBandX} x2={rmdBandX + rmdBandW} y1={topPadT} y2={topPadT} stroke="var(--rmd-band-edge)" strokeWidth="2" />
              <text x={rmdBandX + 8} y={topPadT + 15} fontSize="12" fontWeight="600" fill="var(--rmd-band-text)">
                RMD years
              </text>
            </g>
          )}

          {milestoneLabels.map((m) => {
            const labelY = 12 + m.row * MILESTONE_ROW_H;
            const estW = Math.max(40, m.text.length * 6.8);
            const textX = Math.max(padL + estW / 2, Math.min(W - padR - estW / 2, m.x));
            return (
              <g key={`${m.i}-${m.text}`} className="milestone-callout" data-testid="chart-milestone">
                <line
                  x1={m.x}
                  x2={m.x}
                  y1={labelY + 4}
                  y2={topPadT + topPlotH}
                  stroke="var(--milestone-color)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <text
                  x={textX}
                  y={labelY}
                  textAnchor="middle"
                  fontSize="12"
                  fontWeight="600"
                  fill="var(--milestone-color)"
                >
                  {m.text}
                </text>
              </g>
            );
          })}

          {nw.map((p, i) => {
            const x = padL + i * stepX;
            const trad = scaleNw(p, p.traditional);
            const roth = scaleNw(p, p.roth);
            const tax = scaleNw(p, p.taxable + (p.hsa ?? 0));
            const hTrad = (trad / maxNw) * topPlotH;
            const hRoth = (roth / maxNw) * topPlotH;
            const hTax = (tax / maxNw) * topPlotH;
            const baseY = topPadT + topPlotH;
            const yTrad = baseY - hTrad;
            const yRoth = yTrad - hRoth;
            const yTax = yRoth - hTax;
            const inRmd = firstRmdIdx >= 0 && i >= firstRmdIdx;
            const gapFill = inRmd ? "var(--rmd-band-fill)" : "var(--bg-card)";
            const r = sched[i];
            const isSel = activeIdx === i;

            return (
              <g
                key={p.year}
                className={"chart-bar-group" + (isSel ? " is-active" : "")}
                style={{ cursor: "pointer" }}
                onMouseMove={(e) => {
                  setActiveIdx(i);
                  setMousePos({ x: e.clientX, y: e.clientY });
                }}
                onClick={() => {
                  setActiveIdx(i);
                  setMousePos(null);
                  onInspectYear(r);
                }}
              >
                {isSel && (
                  <rect x={x - 1} y={topPadT} width={barW + 2} height={topPlotH} fill="var(--accent-soft)" opacity="0.45" />
                )}
                {hTrad > 0 && <rect x={x} y={yTrad} width={barW} height={hTrad} fill="var(--bar-trad)" />}
                {hRoth > 0 && (
                  <rect
                    x={x}
                    y={yRoth}
                    width={barW}
                    height={Math.max(0, hRoth - (hTrad > 0 ? segGap : 0))}
                    fill="var(--bar-a)"
                  />
                )}
                {hTax > 0 && (
                  <rect
                    x={x}
                    y={yTax}
                    width={barW}
                    height={Math.max(0, hTax - (hTrad + hRoth > 0 ? segGap : 0))}
                    fill="var(--bar-taxable)"
                  />
                )}
                {hTrad > 0 && hRoth > 0 && (
                  <rect x={x} y={yTrad - segGap} width={barW} height={segGap} fill={gapFill} />
                )}
                {hTax > 0 && (hRoth > 0 || hTrad > 0) && (
                  <rect x={x} y={yRoth - segGap} width={barW} height={segGap} fill={gapFill} />
                )}
              </g>
            );
          })}

          {baselinePath && (
            <path
              d={baselinePath}
              fill="none"
              stroke="var(--text-primary)"
              strokeWidth="2"
              strokeDasharray="6 4"
              opacity="0.85"
              pointerEvents="none"
            />
          )}

          {nw.map((p, i) => {
            if (i % labelStep !== 0 && i !== n - 1) return null;
            const x = padL + i * stepX + barW / 2;
            return (
              <g key={"tx-" + p.year}>
                <text x={x} y={topPadT + topPlotH + 14} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                  Age {p.ageA}
                </text>
                <text x={x} y={topPadT + topPlotH + 27} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
                  {p.year}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div style={{ marginTop: 18 }}>
        <h3 className="card-title" style={{ fontSize: 15 }}>Roth conversions by year</h3>
        <p className="takeaway-line" style={{ margin: "0 0 2px", fontSize: 13, fontWeight: 600 }}>
          {convTakeaway}
        </p>
        <p className="card-sub" style={{ marginBottom: 8 }}>
          Each bar is the Roth conversion planned for that year, from {startYear} through {endYear}. The shaded band marks the years when required minimum distributions apply. Select a year for details.
        </p>

        <div className="chart-legend" style={{ marginBottom: 6 }}>
          <span className="legend-item">
            <span className="legend-swatch" style={{ background: "var(--bar-a)" }} />
            Your Conversion
          </span>
          {isCouple && (
            <span className="legend-item">
              <span className="legend-swatch" style={{ background: "var(--bar-b)" }} />
              Your Spouse&apos;s Conversion
            </span>
          )}
          {firstRmdIdx >= 0 && (
            <span className="legend-item">
              <span className="legend-swatch legend-rmd-swatch" />
              RMD years
            </span>
          )}
        </div>

        <div className="chart-svg-wrap" onMouseLeave={() => { setActiveIdx(null); setMousePos(null); }}>
          <svg
            className="chart-svg"
            viewBox={`0 0 ${W} ${botH}`}
            role="img"
            aria-label={`Roth conversions by year from ${startYear} to ${endYear}`}
          >
            {[0, 0.5, 1].map((frac) => {
              const val = maxConv * frac;
              const y = botPadT + botPlotH - frac * botPlotH;
              return (
                <g key={frac}>
                  <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border)" strokeWidth="1" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-secondary)">
                    {fmtCompact(val)}
                  </text>
                </g>
              );
            })}

            {rmdBandX != null && rmdBandW > 0 && (
              <g className="rmd-band" data-testid="rmd-band-bottom">
                <rect x={rmdBandX} y={botPadT} width={rmdBandW} height={botPlotH} fill="var(--rmd-band-fill)" />
                <line x1={rmdBandX} x2={rmdBandX} y1={botPadT} y2={botPadT + botPlotH} stroke="var(--rmd-band-edge)" strokeWidth="2" />
                <line x1={rmdBandX} x2={rmdBandX + rmdBandW} y1={botPadT} y2={botPadT} stroke="var(--rmd-band-edge)" strokeWidth="2" />
                <text x={rmdBandX + 8} y={botPadT + 15} fontSize="12" fontWeight="600" fill="var(--rmd-band-text)">
                  RMD years
                </text>
              </g>
            )}

            {sched.map((r, i) => {
              const x = padL + i * stepX;
              const hA = (r.convA / maxConv) * botPlotH;
              const hB = (r.convB / maxConv) * botPlotH;
              const baseY = botPadT + botPlotH;
              const isSel = activeIdx === i;
              const ariaLabel = `${r.year}, age ${r.ageA}, conversion ${fmtUsd(r.convTotal)}, RMD ${fmtUsd(r.rmd)}`;

              return (
                <g
                  key={r.year}
                  ref={(el) => { barRefs.current[i] = el; }}
                  tabIndex={0}
                  role="button"
                  aria-label={ariaLabel}
                  className={"chart-bar-group" + (isSel ? " is-active" : "")}
                  style={{ cursor: "pointer" }}
                  onMouseMove={(e) => {
                    setActiveIdx(i);
                    setMousePos({ x: e.clientX, y: e.clientY });
                  }}
                  onFocus={() => {
                    setActiveIdx(i);
                    setMousePos(null);
                  }}
                  onClick={() => {
                    setActiveIdx(i);
                    setMousePos(null);
                    onInspectYear(r);
                  }}
                  onKeyDown={(e) => handleBarKeyDown(i, e)}
                >
                  <rect x={x} y={botPadT} width={barW} height={botPlotH} fill="transparent" />
                  {isSel && (
                    <rect x={x - 1} y={botPadT} width={barW + 2} height={botPlotH} fill="var(--accent-soft)" opacity="0.45" />
                  )}
                  {hA > 0 && <rect x={x} y={baseY - hA} width={barW} height={hA} fill="var(--bar-a)" />}
                  {hB > 0 && <rect x={x} y={baseY - hA - hB} width={barW} height={hB} fill="var(--bar-b)" />}
                </g>
              );
            })}

            {sched.map((r, i) => {
              if (i % labelStep !== 0 && i !== n - 1) return null;
              const x = padL + i * stepX + barW / 2;
              return (
                <g key={"bx-" + r.year}>
                  <text x={x} y={botPadT + botPlotH + 14} textAnchor="middle" fontSize="11" fill="var(--text-primary)">
                    Age {r.ageA}
                  </text>
                  <text x={x} y={botPadT + botPlotH + 27} textAnchor="middle" fontSize="10" fill="var(--text-secondary)">
                    {r.year}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {focusedRow && focusedNw && !mousePos && (
          <div className="chart-focus-readout" role="status" aria-live="polite" data-testid="chart-focus-readout">
            <strong>{focusedRow.year} (Age {focusedRow.ageA}{isCouple ? ` / ${focusedRow.ageB}` : ""})</strong>
            {" · "}Savings: <strong>{fmtCompact(scaleNw(focusedNw, focusedNw.traditional + focusedNw.roth + focusedNw.taxable + (focusedNw.hsa ?? 0)))}</strong>
            {" · "}Conversion: <strong>{fmtUsd(focusedRow.convTotal)}</strong>
            {focusedRow.rmd > 0 && <>{" · "}RMD: <strong>{fmtUsd(focusedRow.rmd)}</strong></>}
            {focusedNw.milestones.length > 0 && (
              <>{" · "}Milestones: {focusedNw.milestones.map((m) => normalizeMilestoneLabel(m, isCouple)).join(", ")}</>
            )}
            <button type="button" className="btn-link" style={{ marginLeft: 8 }} onClick={() => onInspectYear(focusedRow)}>
              Why this amount?
            </button>
          </div>
        )}

        <details style={{ marginTop: 10 }} data-testid="charts-show-as-table">
          <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 600, color: "var(--accent)" }}>
            Show as table
          </summary>
          <div className="table-wrap" style={{ marginTop: 8, maxHeight: 340, overflowY: "auto" }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Year</th>
                  <th>Age</th>
                  <th className="num">Savings ({plan.displayReal ? "today's $" : "future $"})</th>
                  <th className="num">Roth conversion</th>
                  <th className="num">RMD</th>
                  <th>Milestones</th>
                </tr>
              </thead>
              <tbody>
                {sched.map((r, i) => {
                  const p = nw[i];
                  const tot = p ? scaleNw(p, p.traditional + p.roth + p.taxable + (p.hsa ?? 0)) : 0;
                  const ms = p ? p.milestones.map((m) => normalizeMilestoneLabel(m, isCouple)).join(", ") : "";
                  return (
                    <tr key={r.year} style={{ cursor: "pointer" }} onClick={() => onInspectYear(r)}>
                      <td><strong>{r.year}</strong></td>
                      <td>{isCouple ? `${r.ageA} / ${r.ageB}` : r.ageA}</td>
                      <td className="num">{fmtUsd(Math.round(tot))}</td>
                      <td className="num">{fmtUsd(r.convTotal)}</td>
                      <td className="num">{r.rmd > 0 ? fmtUsd(r.rmd) : "$0"}</td>
                      <td>{ms || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      </div>

      {focusedRow && focusedNw && mousePos && (
        <div
          className="chart-tooltip"
          style={{
            position: "fixed",
            left: Math.min(window.innerWidth - 260, mousePos.x + 14),
            top: Math.max(12, mousePos.y - 12),
            pointerEvents: "none",
            zIndex: 50,
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {focusedRow.year} · Age {focusedRow.ageA}{isCouple ? ` / ${focusedRow.ageB}` : ""} ({focusedRow.activeState})
          </div>
          <div>Traditional: {fmtCompact(scaleNw(focusedNw, focusedNw.traditional))}</div>
          <div>Roth: {fmtCompact(scaleNw(focusedNw, focusedNw.roth))}</div>
          <div>Taxable: {fmtCompact(scaleNw(focusedNw, focusedNw.taxable + (focusedNw.hsa ?? 0)))}</div>
          <div style={{ marginTop: 4, borderTop: "1px solid var(--border)", paddingTop: 4 }}>
            Conversion: <strong>{fmtUsd(focusedRow.convTotal)}</strong>
          </div>
          {focusedRow.rmd > 0 && <div>RMD: <strong>{fmtUsd(focusedRow.rmd)}</strong></div>}
          {focusedNw.milestones.length > 0 && (
            <div style={{ marginTop: 4, color: "var(--accent)", fontSize: 11 }}>
              {focusedNw.milestones.map((m) => normalizeMilestoneLabel(m, isCouple)).join(" · ")}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
