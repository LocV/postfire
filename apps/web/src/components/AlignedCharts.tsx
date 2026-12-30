import React, { useMemo, useState } from "react";
import { resolveDestStates, stateNameFromCode, type NetWorthPoint, type PlanInput, type RankedRelocationState, type ScenarioId, type ScenarioRun, type ScheduleRow } from "@fire/engine";
import { RelocationStatePicker } from "./RelocationStatePicker";
import { fmtCompact, fmtUsd } from "../utils/format";
import { layoutMilestones } from "./milestoneLayout";

interface AlignedChartsProps {
  plan: PlanInput;
  run: ScenarioRun;
  topRelocationStates: RankedRelocationState[];
  onChangePlan: (patch: Partial<PlanInput>) => void;
  onSelectScenario: (id: ScenarioId) => void;
  onInspectYear: (row: ScheduleRow) => void;
  cliffStrip?: React.ReactNode;
}

export const AlignedCharts: React.FC<AlignedChartsProps> = ({
  plan,
  run,
  topRelocationStates,
  onChangePlan,
  onSelectScenario,
  onInspectYear,
  cliffStrip,
}) => {
  const dests = resolveDestStates(plan);
  const homeShort = stateNameFromCode(plan.homeState) || "WA";
  const relocTabLabel =
    dests.length === 0
      ? "Relocate → choose state"
      : dests.length === 1
      ? `Relocate → ${stateNameFromCode(dests[0])} (${plan.moveYear})`
      : `Relocate → ${stateNameFromCode(dests[0])} / ${stateNameFromCode(dests[1])} (${plan.moveYear})`;
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const nw = run.netWorth;
  const sched = run.schedule;
  const n = sched.length;
  const W = 1120;
  const padL = 62;
  const padR = 16;
  const plotW = W - padL - padR;
  const stepX = n > 0 ? plotW / n : 20;
  const barW = Math.max(4, stepX - 3);

  const milestoneLabels = useMemo(
    () => layoutMilestones(nw, padL, stepX, barW),
    [nw, stepX, barW]
  );
  const MILESTONE_ROWS = Math.max(3, ...milestoneLabels.map((m) => m.row + 1));
  const MILESTONE_ROW_H = 17;
  const topH = 220 + MILESTONE_ROWS * MILESTONE_ROW_H;
  const topPadT = 8 + MILESTONE_ROWS * MILESTONE_ROW_H;
  const topPadB = 10;
  const topPlotH = topH - topPadT - topPadB;
  const scaleNw = (p: NetWorthPoint, val: number) => (plan.displayReal ? val * p.realFac : val);
  const maxNw = Math.max(
    100000,
    ...nw.map((p) => scaleNw(p, p.traditional + p.roth + p.taxable + (p.hsa ?? 0)))
  );

  const botH = 200;
  const botPadT = 16;
  const botPadB = 42;
  const botPlotH = botH - botPadT - botPadB;
  const maxConv = Math.max(50000, ...sched.map((r) => Math.max(r.convTotal, r.rmd)));

  const handleMove = (idx: number, e: React.MouseEvent) => {
    setHoverIdx(idx);
    setMousePos({ x: e.clientX, y: e.clientY });
  };

  const labelStep = n > 30 ? 5 : n > 18 ? 3 : 2;
  const hoveredRow = hoverIdx !== null ? sched[hoverIdx] : null;
  const hoveredNw = hoverIdx !== null ? nw[hoverIdx] : null;
  return (
    <section className="card chart-stack" aria-label="Aligned projection charts">
      <div className="row" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="card-title">2. Net Worth &amp; Optimal Roth Conversion Schedule</h2>
          <p className="card-sub" style={{ marginBottom: 0 }}>
            Aligned on one shared age timeline. Click any year bar to inspect &ldquo;Why this amount?&rdquo; &amp; binding constraints.
          </p>
        </div>
        <div className="pill-group" role="tablist" aria-label="Scenario tabs">
          <button type="button" className={"pill" + (plan.scenario === "baseline" ? " active" : "")} onClick={() => onSelectScenario("baseline")}>
            Baseline (No Conv.)
          </button>
          <button type="button" className={"pill" + (plan.scenario === "stay_wa" ? " active" : "")} onClick={() => onSelectScenario("stay_wa")}>
            Optimized Stay in {homeShort}
          </button>
          <button type="button" className={"pill" + (plan.scenario === "relocate" ? " active" : "")} data-testid="scenario-tab-relocate" onClick={() => onSelectScenario("relocate")}>
            {relocTabLabel}
          </button>
        </div>
      </div>

      {plan.scenario === "relocate" && (
        <div style={{ marginBottom: 12 }}>
          <RelocationStatePicker
            value={dests}
            moveYear={plan.moveYear}
            homeState={plan.homeState}
            topStates={topRelocationStates}
            variant="inline"
            onChange={onChangePlan}
          />
        </div>
      )}
      {!(plan.scenario === "relocate" && dests.length === 0) && cliffStrip}

      <div className="chart-scroll">
      <div className="legend">
        <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-other)" }} />Traditional IRA</span>
        <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-a)" }} />Roth IRA</span>
        <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-b)" }} />Taxable (Cash + Brokerage)</span>
        <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--text-tertiary)" }}>
          Display: {plan.displayReal ? "Today's $" : "Future $"}
        </span>
      </div>

      <svg viewBox={"0 0 " + W + " " + topH} className="chart-svg" role="img" aria-label="Net worth by tax bucket">
        <g aria-label="Milestones" data-testid="milestone-lane">
          {milestoneLabels.map((m) => {
            const yText = 14 + m.row * MILESTONE_ROW_H;
            return (
              <g key={m.i + "-" + m.row + "-" + m.text} data-milestone={m.text}>
                <line x1={padL + m.i * stepX + 1.5 + barW / 2} x2={padL + m.i * stepX + 1.5 + barW / 2} y1={yText + 3} y2={topPadT - 2} stroke="var(--warning)" strokeOpacity={0.55} strokeDasharray="2 2" />
                <text className="milestone-label" x={m.x} y={yText} textAnchor="middle" fontSize="12" fontWeight="600" fill="var(--warning)">
                  {m.text}
                </text>
              </g>
            );
          })}
        </g>
        {[0, 0.5, 1].map((frac) => {
          const y = topPadT + topPlotH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="12" fill="var(--text-tertiary)">
                {fmtCompact(maxNw * frac)}
              </text>
            </g>
          );
        })}
        {nw.map((p, i) => {
          const x = padL + i * stepX + 1.5;
          const vTrad = scaleNw(p, p.traditional);
          const vRoth = scaleNw(p, p.roth);
          const vTax = scaleNw(p, p.taxable + (p.hsa ?? 0));
          const hTrad = (vTrad / maxNw) * topPlotH;
          const hRoth = (vRoth / maxNw) * topPlotH;
          const hTax = (vTax / maxNw) * topPlotH;
          const yTrad = topPadT + topPlotH - hTrad;
          const yRoth = yTrad - hRoth;
          const yTax = yRoth - hTax;
          const isHov = hoverIdx === i;
          return (
            <g
              key={p.year}
              style={{ cursor: "pointer" }}
              onMouseMove={(e) => handleMove(i, e)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => onInspectYear(sched[i])}
            >
              {isHov && (
                <rect x={x - 1.5} y={topPadT} width={stepX} height={topPlotH} fill="var(--accent-subtle)" />
              )}
              <rect x={x} y={yTrad} width={barW} height={Math.max(0, hTrad)} fill="var(--bar-other)" opacity={isHov ? 1 : 0.85} />
              <rect x={x} y={yRoth} width={barW} height={Math.max(0, hRoth)} fill="var(--bar-a)" opacity={isHov ? 1 : 0.9} />
              <rect x={x} y={yTax} width={barW} height={Math.max(0, hTax)} fill="var(--bar-b)" opacity={isHov ? 1 : 0.88} />
            </g>
          );
        })}
      </svg>

      <div className="legend" style={{ marginTop: 10 }}>
        <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-a)" }} />Your Conversion</span>
        {plan.household === "couple" && (
          <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-b)" }} />Your Spouse's Conversion</span>
        )}
        <span className="legend-item"><span className="swatch" style={{ background: "var(--bar-home)" }} />RMD Marker</span>
      </div>

      <svg viewBox={"0 0 " + W + " " + botH} className="chart-svg" role="img" aria-label="Optimal Roth conversion schedule">
        {[0, 0.5, 1].map((frac) => {
          const y = botPadT + botPlotH * (1 - frac);
          return (
            <g key={frac}>
              <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 3" />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="12" fill="var(--text-tertiary)">
                {fmtCompact(maxConv * frac)}
              </text>
            </g>
          );
        })}
        {sched.map((r, i) => {
          const x = padL + i * stepX + 1.5;
          const hA = (r.convA / maxConv) * botPlotH;
          const hB = (r.convB / maxConv) * botPlotH;
          const yA = botPadT + botPlotH - hA;
          const yB = yA - hB;
          const yRmd = botPadT + botPlotH - (r.rmd / maxConv) * botPlotH;
          const isHov = hoverIdx === i;
          const showTick =
            (i === 0 || i === n - 1 || i % labelStep === 0) &&
            !(i !== n - 1 && n - 1 - i < labelStep) &&
            !(i !== 0 && i < labelStep);
          return (
            <g
              key={r.year}
              style={{ cursor: "pointer" }}
              onMouseMove={(e) => handleMove(i, e)}
              onMouseLeave={() => setHoverIdx(null)}
              onClick={() => onInspectYear(r)}
            >
              {isHov && (
                <rect x={x - 1.5} y={botPadT} width={stepX} height={botPlotH} fill="var(--accent-subtle)" />
              )}
              <rect x={x} y={yA} width={barW} height={Math.max(0, hA)} fill="var(--bar-a)" opacity={isHov ? 1 : 0.9} />
              <rect x={x} y={yB} width={barW} height={Math.max(0, hB)} fill="var(--bar-b)" opacity={isHov ? 1 : 0.9} />
              {r.rmd > 0 && (
                <circle cx={x + barW / 2} cy={yRmd} r={3} fill="var(--bar-home)" />
              )}
              {showTick && (
                <g>
                  <text x={x + barW / 2} y={botPadT + botPlotH + 15} textAnchor="middle" fontSize="12" fill="var(--text-secondary)">
                    Age {r.ageA}
                  </text>
                  <text x={x + barW / 2} y={botPadT + botPlotH + 28} textAnchor="middle" fontSize="12" fill="var(--text-tertiary)">
                    {r.year}
                  </text>
                </g>
              )}
            </g>
          );
        })}
      </svg>
      </div>

      {hoveredRow && hoveredNw && (
        <div
          className="chart-tooltip"
          style={{ left: Math.min(mousePos.x + 14, window.innerWidth - 290), top: Math.max(12, mousePos.y - 120) }}
        >
          <div style={{ fontWeight: 700, marginBottom: 4 }}>
            {hoveredRow.year} · Age {hoveredRow.ageA}{plan.household === "couple" ? " / " + hoveredRow.ageB : ""} ({hoveredRow.isMFJ ? "MFJ" : "Single"})
          </div>
          <div>Portfolio: <strong>{fmtCompact(scaleNw(hoveredNw, hoveredNw.total))}</strong> (Trad {fmtCompact(scaleNw(hoveredNw, hoveredNw.traditional))} · Roth {fmtCompact(scaleNw(hoveredNw, hoveredNw.roth))} · Tax {fmtCompact(scaleNw(hoveredNw, hoveredNw.taxable))})</div>
          <div>Conversion: <strong>{fmtUsd(hoveredRow.convTotal)}</strong> · RMD: {fmtUsd(hoveredRow.rmd)}</div>
          <div>Bracket: <strong>{hoveredRow.bracketRate}%</strong> (eff. marginal {hoveredRow.marginalRate}%)</div>
          <div style={{ color: "var(--text-secondary)", marginTop: 3 }}>Constraint: {hoveredRow.limiter}</div>
          <div style={{ fontSize: 12, color: "var(--accent)", marginTop: 4 }}>Click bar for full &ldquo;Why this amount?&rdquo; breakdown</div>
        </div>
      )}
    </section>
  );
};
