import { normalizeStateCode, STATE_CATALOG } from "./presets.js";
import { runScenario } from "./scenario.js";
import type {
  CandidatePolicy,
  PlanInput,
  RankedRelocationState,
  ScenarioRun,
  StateCatalogEntry,
  StrategyId,
} from "./types.js";

const ZERO_TAX_CODES = new Set(["NV", "TX", "FL", "WY", "SD", "TN", "AK", "NH"]);

function cpScore(entry: StateCatalogEntry, isCouple: boolean): number {
  if (!isCouple) return 0;
  if (entry.communityProperty === "statutory") return 2;
  if (entry.communityProperty === "opt_in_trust") return 1;
  return 0;
}

function buildBadges(entry: StateCatalogEntry, isCouple: boolean): string[] {
  const badges: string[] = [];
  if (entry.incomeTax === "none" && entry.estateTax === "none") {
    badges.push("0% income & estate tax");
  }
  if (isCouple && entry.communityProperty === "statutory") {
    badges.push("Community property");
  } else if (isCouple && entry.communityProperty === "opt_in_trust") {
    badges.push("Community property trust option");
  }
  if (entry.effPropertyTax <= 0.0055) {
    badges.push("Low property tax");
  } else if (entry.effPropertyTax >= 0.013) {
    badges.push("High property tax");
  }
  if (entry.pnwProximityRank >= 1 && entry.pnwProximityRank <= 4) {
    badges.push("Close to WA");
  }
  return badges;
}

function buildWhyLine(entry: StateCatalogEntry, isCouple: boolean): string {
  const parts: string[] = [];
  if (entry.incomeTax === "none" && entry.estateTax === "none") {
    parts.push("No state income or estate tax");
  } else {
    parts.push(entry.incomeTaxSummary);
  }
  if (isCouple && entry.communityProperty === "statutory") {
    parts.push("statutory community property (full step-up at first death)");
  } else if (isCouple && entry.communityProperty === "opt_in_trust") {
    parts.push("opt-in community property trust available");
  }
  parts.push(`${(entry.effPropertyTax * 100).toFixed(2)}% avg property tax`);
  return parts.join(" · ");
}

/**
 * Dynamically ranks all modeled candidate states (excluding current domicile)
 * using John's v1.2 Domain Spec §4.2 primary score + 5 deterministic tiebreakers.
 */
export function rankRelocationStates(params: {
  st: PlanInput;
  strategyId: StrategyId;
  stayRun: ScenarioRun;
  policy?: CandidatePolicy;
}): RankedRelocationState[] {
  const { st, strategyId, stayRun, policy } = params;
  const homeCode = normalizeStateCode(st.homeState) || "WA";
  const isCouple = st.household === "couple";

  const candidates = STATE_CATALOG.filter((s) => s.supported && s.code !== homeCode);

  // All 8 zero-income/zero-estate states produce identical tax numbers; run once and reuse
  let zeroTaxRun: ScenarioRun | null = null;
  const scored: { entry: StateCatalogEntry; run: ScenarioRun }[] = [];

  for (const entry of candidates) {
    let run: ScenarioRun;
    if (ZERO_TAX_CODES.has(entry.code)) {
      if (!zeroTaxRun) {
        zeroTaxRun = runScenario(st, "relocate", strategyId, true, policy, {
          destStateOverride: entry.code,
        });
      }
      run = zeroTaxRun;
    } else {
      run = runScenario(st, "relocate", strategyId, true, policy, {
        destStateOverride: entry.code,
      });
    }
    scored.push({ entry, run });
  }

  // Sort by John §4.2: primary netHeirsPV (tie within $1,000), then 5 tiebreakers
  scored.sort((a, b) => {
    const diff = b.run.metrics.netHeirs - a.run.metrics.netHeirs;
    if (Math.abs(diff) >= 1000) return diff;

    // Tiebreak 1: community property score (couples only)
    const cpDiff = cpScore(b.entry, isCouple) - cpScore(a.entry, isCouple);
    if (cpDiff !== 0) return cpDiff;

    // Tiebreak 2: lower effective property tax rate
    if (Math.abs(a.entry.effPropertyTax - b.entry.effPropertyTax) > 1e-6) {
      return a.entry.effPropertyTax - b.entry.effPropertyTax;
    }

    // Tiebreak 3: lower combined sales tax rate
    if (Math.abs(a.entry.combinedSalesTax - b.entry.combinedSalesTax) > 1e-6) {
      return a.entry.combinedSalesTax - b.entry.combinedSalesTax;
    }

    // Tiebreak 4: regional proximity for WA/PNW users
    if (a.entry.pnwProximityRank !== b.entry.pnwProximityRank) {
      return a.entry.pnwProximityRank - b.entry.pnwProximityRank;
    }

    // Tiebreak 5: alphabetical by 2-letter code
    return a.entry.code.localeCompare(b.entry.code);
  });

  return scored.map(({ entry, run }) => ({
    code: entry.code,
    name: entry.name,
    netHeirs: run.metrics.netHeirs,
    pvTotalTax: run.metrics.pvTotalTax,
    realStateTax: run.metrics.realStateTax,
    realPreMoveStateTax: run.metrics.realPreMoveStateTax,
    stateEstate: run.metrics.stateEstate,
    waSitusEstateTax: run.metrics.waSitusEstateTax ?? 0,
    orSitusEstateTax: run.metrics.orSitusEstateTax ?? 0,
    deltaVsStay: run.metrics.netHeirs - stayRun.metrics.netHeirs,
    pvTaxSavingsVsStay: stayRun.metrics.pvTotalTax - run.metrics.pvTotalTax,
    badges: buildBadges(entry, isCouple),
    why: buildWhyLine(entry, isCouple),
  }));
}
