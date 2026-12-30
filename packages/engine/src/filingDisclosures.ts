import { normalizeStateCode, stateNameFromCode } from "./presets.js";
import { resolveDestStates } from "./scenario.js";
import type { PlanInput } from "./types.js";

export const QSS_UNSUPPORTED_NOTE = "Qualifying surviving spouse isn't supported yet; this plan uses Single.";

// These states distinguish head of household, but the engine currently uses single rates (v1.5 backlog).
const HOH_AS_SINGLE = new Set(["CA", "OR", "AZ", "ID", "CO"]);

/** Application boundary: plans cannot calculate as qualifying surviving spouse in this release. */
export function disableUnsupportedFilingStatus(plan: PlanInput): PlanInput {
  if (plan.filingStatus !== "Qualifying surviving spouse") return plan;
  return { ...plan, filingStatus: "Single", qssNormalizedToSingle: true };
}

export function stateHohDisclosures(plan: PlanInput): string[] {
  if (plan.filingStatus !== "Head of household") return [];
  const states = [plan.homeState, ...(plan.scenario === "relocate" ? resolveDestStates(plan) : [])];
  const seen = new Set<string>();
  const notes: string[] = [];
  for (const state of states) {
    const code = normalizeStateCode(state);
    if (!code || seen.has(code) || !HOH_AS_SINGLE.has(code)) continue;
    seen.add(code);
    notes.push("State tax uses single rates for head of household in " + stateNameFromCode(code) + ".");
  }
  return notes;
}
