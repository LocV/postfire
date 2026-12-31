import { evaluatePropertyTimings } from "./propertyTiming.js";
import { rankRelocationStates } from "./relocation.js";
import { buildPlanReport } from "./report.js";
import { resolveDestStates, resolvePlanStartYear, runScenario } from "./scenario.js";
import { TAX_PARAM_METADATA } from "./taxParams.js";
import { assertHouseholdComplete, planForEngine } from "./household.js";
import type {
  CandidatePolicy,
  ModelResult,
  PlanInput,
  PresetCopy,
  PresetPreview,
  ScenarioId,
  ScenarioRun,
  StrategyId,
  StrategyMeta,
} from "./types.js";

export const STRATEGIES: StrategyMeta[] = [
  {
    id: "tax_savings",
    name: "Maximize Tax Savings",
    recommended: false,
    tagline: "Picks the conversion plan with the lowest lifetime tax in today's dollars.",
    goal: "Minimize lifetime + estate tax drag",
  },
  {
    id: "balanced",
    name: "Balanced Middle",
    recommended: true,
    tagline: "Balances lifetime tax savings, after-tax inheritance, and near-term liquidity.",
    goal: "Balance tax savings and inheritance",
  },
  {
    id: "inheritance",
    name: "Maximize Inheritance",
    recommended: false,
    tagline: "Picks the conversion plan that leaves heirs the largest after-tax legacy.",
    goal: "Maximize after-tax inheritance",
  },
];

export const CANDIDATE_POLICIES: CandidatePolicy[] = [
  { id: "none", none: true },
  { id: "fill10", rate: 0.10 },
  { id: "fill12", rate: 0.12 },
  { id: "fill22", rate: 0.22 },
  { id: "fill24", rate: 0.24 },
  { id: "fill32", rate: 0.32 },
  { id: "fill35", rate: 0.35 },
  { id: "fill12_irmaa", rate: 0.12, irmaaAware: true },
  { id: "fill22_irmaa", rate: 0.22, irmaaAware: true },
  { id: "fill24_irmaa", rate: 0.24, irmaaAware: true },
  { id: "fill32_irmaa", rate: 0.32, irmaaAware: true },
  { id: "pre32_post24", preRate: 0.32, rate: 0.24 },
  { id: "pre35_post24", preRate: 0.35, rate: 0.24 },
  { id: "pre35_post32", preRate: 0.35, rate: 0.32 },
  { id: "pre37_post32", preRate: 0.37, rate: 0.32 },
  { id: "pre35_post24_irmaa", preRate: 0.35, rate: 0.24, irmaaAware: true },
  { id: "fill24_sleeve", rate: 0.24, sleeve: 450000 },
  { id: "fill22_pause", rate: 0.22, pauseRmd: true },
  { id: "fill24_pause_irmaa", rate: 0.24, pauseRmd: true, irmaaAware: true },
  { id: "drain", drain: true },
  { id: "drain_irmaa", drain: true, irmaaAware: true },
];

export const PRESET_WEIGHTS: Record<
  StrategyId,
  { heir: number; tax: number; liq: number; cliff: number; bufferYears: number }
> = {
  tax_savings: { heir: 0.15, tax: 1.00, liq: 0.50, cliff: 1.00, bufferYears: 2 },
  inheritance: { heir: 1.00, tax: 0.05, liq: 0.10, cliff: 0.00, bufferYears: 1 },
  balanced: { heir: 0.65, tax: 0.45, liq: 0.60, cliff: 0.50, bufferYears: 3 },
};

function buildCandidates(): CandidatePolicy[] {
  const list = CANDIDATE_POLICIES.slice();
  for (const r of [0.12, 0.22, 0.24, 0.32]) {
    for (let c = 20000; c <= 160000; c += 10000) {
      list.push({ id: "r" + r + "c" + c, rate: r, annualCap: c });
      list.push({ id: "r" + r + "c" + c + "i", rate: r, annualCap: c, irmaaAware: true });
    }
  }
  for (const r of [0.22, 0.24]) {
    for (const c of [40000, 60000, 80000, 100000]) {
      list.push({ id: "pre35r" + r + "c" + c, rate: r, preRate: 0.35, annualCap: c });
    }
  }
  return list;
}

export const SEARCH_POLICIES: CandidatePolicy[] = buildCandidates();

const KEEP = new Set([
  "none", "fill10", "fill12", "fill22", "fill24", "fill32", "fill35",
  "fill12_irmaa", "fill22_irmaa", "fill24_irmaa", "fill32_irmaa",
  "pre32_post24", "pre35_post24", "pre35_post32", "pre37_post32",
  "fill24_sleeve", "drain",
  "r0.22c40000i", "r0.22c60000i", "r0.22c90000i", "r0.22c100000i", "r0.22c120000i",
  "r0.24c40000i", "r0.24c60000i", "r0.24c90000i", "r0.24c100000i", "r0.24c120000i",
  "r0.24c40000", "r0.22c100000", "r0.12c40000", "r0.12c60000",
]);

function displayEndTrad(n: number): number {
  return Math.abs(n) < 500 ? 0 : n;
}

function compactUsd(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return "$" + (n / 1_000_000).toFixed(2) + "M";
  if (abs >= 1_000) return "$" + Math.round(n / 1_000) + "k";
  return "$" + Math.round(n);
}

export function isTaxSavingsLiquiditySafe(st: PlanInput, run: ScenarioRun): boolean {
  const isCouple = st.household === "couple";
  const initTrad = Math.max(0, st.preTaxA || 0) + (isCouple ? Math.max(0, st.preTaxB || 0) : 0);
  const initLiquid = Math.max(1, (st.cashBal || 0) + (st.brokerageBal || 0));
  if (initTrad <= 0) return true;
  for (const row of run.schedule) {
    if (row.convTotal > 0.5 * initTrad && row.bracketRate >= 35) {
      return false;
    }
  }
  if (initTrad > 4_000_000 && run.metrics.upfrontConvTax2627 > 0.35 * initLiquid) {
    return false;
  }
  return true;
}

export function scoreCandidate(st: PlanInput, r: ScenarioRun, strategyId: StrategyId): number {
  const w = PRESET_WEIGHTS[strategyId] || PRESET_WEIGHTS.balanced;
  const isCouple = st.household === "couple";
  const initTrad = (st.preTaxA || 0) + (isCouple ? st.preTaxB || 0 : 0);
  const W0 = Math.max(
    1,
    initTrad + (st.rothBal || 0) + (st.cashBal || 0) + (st.brokerageBal || 0)
  );
  const heirBase = r.metrics.netHeirsNom;
  const annualSpend = Math.max(1, (st.personalSpending || 0) + (st.mortgage || 0));
  const rows = r.schedule;
  let liqShort = 0;
  let cliffYears = 0;
  let counted = 0;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const liquid = r.netWorth[i].taxable;
    const need = w.bufferYears * annualSpend;
    if (liquid < need) liqShort += (need - liquid) / need;
    counted++;
  }
  for (const row of rows) if (row.irmaaCliffDeadzone) cliffYears++;
  const P_liq = counted > 0 ? liqShort / counted : 0;
  const P_cliff = rows.length > 0 ? cliffYears / rows.length : 0;
  const extremeDrainPenalty =
    strategyId === "tax_savings" && !isTaxSavingsLiquiditySafe(st, r) ? 0.5 : 0;

  return (
    w.heir * (heirBase / W0) -
    w.tax * (r.metrics.pvTotalTax / W0) -
    w.liq * P_liq -
    w.cliff * P_cliff -
    extremeDrainPenalty
  );
}

export function generatePresetCopy(
  strategyId: StrategyId,
  run: ScenarioRun,
  allRuns: Record<StrategyId, ScenarioRun>,
  st: PlanInput
): PresetCopy {
  const meta = STRATEGIES.find((s) => s.id === strategyId) ?? STRATEGIES[1];
  const m = run.metrics;
  const startYear = resolvePlanStartYear(st);
  const c26 = run.schedule.find((row) => row.year === startYear)?.convTotal ?? 0;
  const initLiquid = Math.max(1, (st.cashBal || 0) + (st.brokerageBal || 0));
  const upfrontPctLiquid = (m.upfrontConvTax2627 / initLiquid) * 100;

  const tRun = allRuns.tax_savings.metrics;
  const iRun = allRuns.inheritance.metrics;

  const sameAsBal = strategyId !== "balanced" && run.policyId === allRuns.balanced.policyId;
  const sameAsInh = strategyId !== "inheritance" && run.policyId === allRuns.inheritance.policyId;

  let summary = "";
  let tradeoff = "";

  if (m.totalConv === 0) {
    summary = "Holds off on Roth conversions; preserves full brokerage basis for step-up in basis.";
    tradeoff = "Leaves " + compactUsd(displayEndTrad(m.endTrad)) + " in Traditional IRA subject to late-life RMDs and heirs' 10-yr tax.";
  } else {
    summary =
      "Converts " + compactUsd(c26) + " in " + startYear + ", " +
      compactUsd(m.totalConv) + " total.";

    if (strategyId === "tax_savings") {
      const heirGap = iRun.netHeirs - m.netHeirs;
      if (heirGap > 1000) {
        tradeoff = "Lower lifetime tax, " + compactUsd(heirGap) + " less to heirs than Inheritance.";
      } else {
        tradeoff = "Matches the top inheritance outcome on this household while minimizing lifetime tax in today's dollars (" + compactUsd(m.pvTotalTax) + ").";
      }
    } else if (strategyId === "inheritance") {
      const taxGap = m.pvTotalTax - tRun.pvTotalTax;
      if (sameAsBal) {
        tradeoff = "Same schedule as Balanced.";
      } else if (m.endTaxable > tRun.endTaxable + 50_000 && m.upfrontConvTax2627 < tRun.upfrontConvTax2627) {
        tradeoff = "Smaller conversions leave more brokerage for heirs' step-up in basis, with higher lifetime tax.";
      } else if (m.upfrontConvTax2627 > tRun.upfrontConvTax2627 + 5000) {
        tradeoff = "Higher near-term tax to leave more to heirs.";
      } else {
        tradeoff = "Adds " + compactUsd(taxGap) + " in lifetime tax in today's dollars vs. Tax Savings to leave " + compactUsd(m.netHeirs) + " net to heirs.";
      }
    } else {
      if (sameAsInh) {
        tradeoff =
          "Same schedule as Inheritance.";
      } else {
        tradeoff = "Balances lifetime tax and what heirs receive.";
      }
    }
  }

  let liquidityWarning: string | null = null;
  if (upfrontPctLiquid > 30) {
    liquidityWarning =
      startYear + "–" + String(startYear + 1).slice(-2) + " conversion tax is " + compactUsd(m.upfrontConvTax2627) + ", a large share of cash and brokerage.";
  } else if (m.tradFallbackYears > 0) {
    liquidityWarning =
      "Draws from Traditional IRA for spending in " + m.tradFallbackYears +
      " late-life year(s) after liquid & Roth accounts reach $0.";
  }

  return {
    ...meta,
    summary,
    tradeoff,
    liquidityWarning,
  };
}

function evaluateCandidates(
  st: PlanInput,
  scenarioId: ScenarioId,
  waForce: boolean,
  destStateOverride?: string
): { policy: CandidatePolicy; run: ScenarioRun }[] {
  return SEARCH_POLICIES.filter((p) => KEEP.has(p.id)).map((p) => ({
    policy: p,
    run: runScenario(st, scenarioId, "balanced", waForce, p, destStateOverride ? { destStateOverride } : undefined),
  }));
}

export function choosePresetRuns(
  st: PlanInput,
  scenarioId: ScenarioId,
  waForce: boolean,
  destStateOverride?: string
): Record<StrategyId, ScenarioRun> {
  const cands = evaluateCandidates(st, scenarioId, waForce, destStateOverride);
  const safeCands = cands.filter((c) => isTaxSavingsLiquiditySafe(st, c.run));
  const taxPool = safeCands.length > 0 ? safeCands : cands;

  const pick: Record<StrategyId, { policy: CandidatePolicy; run: ScenarioRun }> = {
    tax_savings: taxPool[0],
    balanced: cands[0],
    inheritance: cands[0],
  };

  for (const sid of ["tax_savings", "balanced", "inheritance"] as StrategyId[]) {
    const pool = sid === "tax_savings" ? taxPool : cands;
    let best = pool[0];
    let bestJ = -Infinity;
    for (const c of pool) {
      const J = scoreCandidate(st, c.run, sid);
      if (J > bestJ + 1e-12) {
        bestJ = J;
        best = c;
      }
    }
    pick[sid] = best;
  }

  let minTax = taxPool[0];
  for (const c of taxPool) {
    if (c.run.metrics.pvTotalTax < minTax.run.metrics.pvTotalTax) minTax = c;
  }
  if (pick.tax_savings.run.metrics.pvTotalTax > minTax.run.metrics.pvTotalTax) {
    pick.tax_savings = minTax;
  }

  let maxHeir = cands[0];
  for (const c of cands) {
    if (c.run.metrics.netHeirs > maxHeir.run.metrics.netHeirs) maxHeir = c;
  }
  if (pick.inheritance.run.metrics.netHeirs < maxHeir.run.metrics.netHeirs) {
    pick.inheritance = maxHeir;
  }

  // P0-2: never let the Inheritance winner bypass the Tax Savings liquidity guardrail
  if (
    isTaxSavingsLiquiditySafe(st, pick.inheritance.run) &&
    pick.inheritance.run.metrics.pvTotalTax < pick.tax_savings.run.metrics.pvTotalTax
  ) {
    pick.tax_savings = pick.inheritance;
  }

  const tTax = pick.tax_savings.run.metrics.pvTotalTax;
  const iTax = pick.inheritance.run.metrics.pvTotalTax;
  const tH = pick.tax_savings.run.metrics.netHeirs;
  const iH = pick.inheritance.run.metrics.netHeirs;
  const b = pick.balanced.run.metrics;
  const between = (m: ScenarioRun["metrics"]) =>
    m.pvTotalTax >= tTax &&
    m.pvTotalTax <= Math.max(iTax, tTax) &&
    m.netHeirs <= iH &&
    m.netHeirs >= Math.min(tH, iH);

  if (!between(b)) {
    let best: { policy: CandidatePolicy; run: ScenarioRun } | null = null;
    let bestJ = -Infinity;
    for (const c of cands) {
      if (!between(c.run.metrics)) continue;
      const J = scoreCandidate(st, c.run, "balanced");
      if (J > bestJ) {
        bestJ = J;
        best = c;
      }
    }
    if (best) pick.balanced = best;
  }

  return {
    tax_savings: { ...pick.tax_savings.run, strategyId: "tax_savings", policyId: pick.tax_savings.policy.id },
    balanced: { ...pick.balanced.run, strategyId: "balanced", policyId: pick.balanced.policy.id },
    inheritance: { ...pick.inheritance.run, strategyId: "inheritance", policyId: pick.inheritance.policy.id },
  };
}

export function computeModel(st: PlanInput): ModelResult {
  assertHouseholdComplete(st);
  st = planForEngine(st);
  // v1.2 models current enacted law unconditionally (no WA 2028 struck-down toggle)
  const waForce = true;
  const dests = resolveDestStates(st);
  const baseline = runScenario(st, "baseline", st.strategy, waForce);
  const stayPicks = choosePresetRuns(st, "stay_wa", waForce);
  const stay_wa = stayPicks[st.strategy] || stayPicks.balanced;

  const relocPicks =
    dests.length > 0
      ? choosePresetRuns(st, "relocate", waForce, dests[0])
      : stayPicks;
  const relocate = relocPicks[st.strategy] || relocPicks.balanced;

  let relocateAlt: ScenarioRun | null = null;
  if (dests.length >= 2) {
    const altPicks = choosePresetRuns(st, "relocate", waForce, dests[1]);
    relocateAlt = altPicks[st.strategy] || altPicks.balanced;
  }

  const previewPicks = st.scenario === "relocate" && dests.length > 0 ? relocPicks : stayPicks;
  const presetPreviews = {} as Record<StrategyId, PresetPreview>;
  for (const s of STRATEGIES) {
    const r = previewPicks[s.id];
    const copy = generatePresetCopy(s.id, r, previewPicks, st);
    presetPreviews[s.id] = {
      upfrontTax: r.metrics.upfrontConvTax2627,
      netHeirs: r.metrics.netHeirs,
      pvTotalTax: r.metrics.pvTotalTax,
      endTrad: r.metrics.endTrad,
      endTaxable: r.metrics.endTaxable,
      totalConv: r.metrics.totalConv,
      peakFedBracket: r.metrics.peakFedBracket,
      policyId: r.policyId,
      copy,
    };
  }

  const activeRun =
    st.scenario === "baseline"
      ? baseline
      : st.scenario === "relocate" && dests.length > 0
      ? relocate
      : stay_wa;

  const activePolicy = SEARCH_POLICIES.find((p) => p.id === activeRun.policyId);
  const stayPolicy = SEARCH_POLICIES.find((p) => p.id === stay_wa.policyId);

  const topRelocationStates = rankRelocationStates({
    st,
    strategyId: st.strategy,
    stayRun: stay_wa,
    policy: stayPolicy,
  });

  const propertyTimings = evaluatePropertyTimings({
    st,
    scenarioId: activeRun.scenarioId,
    strategyId: st.strategy,
    policy: activePolicy,
    activeRun,
    destStateOverride: activeRun.scenarioId === "relocate" ? dests[0] : undefined,
  });

  const report = buildPlanReport({
    st,
    preset: presetPreviews[st.strategy].copy,
    activeRun,
    baseline,
    stayWa: stay_wa,
    relocate,
    relocateAlt,
    topRelocationStates,
    propertyTimings,
  });

  return {
    meta: TAX_PARAM_METADATA,
    preset: presetPreviews[st.strategy].copy,
    activeRun,
    runs: { baseline, stay_wa, relocate, relocateAlt },
    presetPreviews,
    summary: {
      baseline: {
        ...baseline.metrics,
        savingsVsBase: 0,
        heirsDeltaVsBase: 0,
      },
      stay_wa: {
        ...stay_wa.metrics,
        savingsVsBase: baseline.metrics.pvTotalTax - stay_wa.metrics.pvTotalTax,
        heirsDeltaVsBase: stay_wa.metrics.netHeirs - baseline.metrics.netHeirs,
      },
      relocate: {
        ...relocate.metrics,
        savingsVsBase: baseline.metrics.pvTotalTax - relocate.metrics.pvTotalTax,
        heirsDeltaVsBase: relocate.metrics.netHeirs - baseline.metrics.netHeirs,
      },
      relocateAlt: relocateAlt
        ? {
            ...relocateAlt.metrics,
            savingsVsBase: baseline.metrics.pvTotalTax - relocateAlt.metrics.pvTotalTax,
            heirsDeltaVsBase: relocateAlt.metrics.netHeirs - baseline.metrics.netHeirs,
          }
        : null,
      relocDeltaVsStay: relocate.metrics.netHeirs - stay_wa.metrics.netHeirs,
      relocAltDeltaVsStay: relocateAlt
        ? relocateAlt.metrics.netHeirs - stay_wa.metrics.netHeirs
        : null,
    },
    topRelocationStates,
    propertyTimings,
    ...(activeRun.acaCliff ? { acaCliff: activeRun.acaCliff } : {}),
    report,
  };
}
