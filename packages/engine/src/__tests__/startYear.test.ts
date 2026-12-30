import { describe, expect, it } from "vitest";
import {
  blankState,
  formatPlanStartYearNote,
  getDefaultPlanStartYear,
  isProjectedStartYear,
  LAST_ENACTED_TAX_YEAR,
  LEGACY_DEFAULT_START_YEAR,
  migratePlan,
  resolvePlanStartYear,
  computeModel,
  runScenario,
  sampleState,
  TAX_PARAM_METADATA,
} from "../index.js";

describe("Plan start year & sources metadata (v1.4)", () => {
  it("uses injected browser clock year for new plans and does not clamp past 2027", () => {
    expect(getDefaultPlanStartYear(new Date(2026, 11, 29))).toBe(2026);
    expect(getDefaultPlanStartYear(new Date(2027, 0, 1))).toBe(2027);
    expect(getDefaultPlanStartYear(new Date(2028, 5, 15))).toBe(2028);
    expect(getDefaultPlanStartYear(new Date(2030, 0, 1))).toBe(2030);

    const b2027 = blankState(new Date(2027, 0, 1));
    expect(b2027.planStartYear).toBe(2027);
    expect(isProjectedStartYear(2027)).toBe(false);
    expect(formatPlanStartYearNote(2027)).toContain("Uses published 2027 tax figures");

    const b2028 = blankState(new Date(2028, 0, 1));
    expect(b2028.planStartYear).toBe(2028);
    expect(LAST_ENACTED_TAX_YEAR).toBe(2027);
    expect(isProjectedStartYear(2028)).toBe(true);
    expect(formatPlanStartYearNote(2028)).toContain("projections based on 2027 tax rules");
  });

  it("preserves legacy 2026 start year on saved plans that omit planStartYear", () => {
    const legacyRaw = { household: "couple", birthYearA: 1964, birthYearB: 1966, preTaxA: 500000 };
    const mig = migratePlan(legacyRaw);
    expect(mig.plan.planStartYear).toBe(LEGACY_DEFAULT_START_YEAR);
    expect(resolvePlanStartYear(mig.plan)).toBe(2026);

    const explicit2028 = migratePlan({ ...legacyRaw, planStartYear: 2028 });
    expect(explicit2028.plan.planStartYear).toBe(2028);
    expect(resolvePlanStartYear(explicit2028.plan)).toBe(2028);
  });

  it("starts simulation schedule and prior-year IRMAA lookbacks at planStartYear", () => {
    const st2027 = {
      ...sampleState(new Date(2027, 0, 1)),
      birthYearA: 1960, // age 67 in 2027 -> on Medicare
      birthYearB: 1961, // age 66 in 2027 -> on Medicare
      priorMagiY2: 450000, // 2025 MAGI -> drives 2027 IRMAA
      priorMagiY1: 150000, // 2026 MAGI -> drives 2028 IRMAA
    };
    const run2027 = runScenario(st2027, "baseline", "balanced", true);
    expect(run2027.schedule[0].year).toBe(2027);
    expect(run2027.schedule[0].ageA).toBe(67);
    expect(run2027.schedule[0].priorIrmaaPaid).toBeGreaterThan(0); // driven by priorMagiY2 ($450k)
    expect(run2027.schedule[1].year).toBe(2028);
    expect(run2027.schedule[1].priorIrmaaPaid).toBe(0); // driven by priorMagiY1 ($150k, below MFJ IRMAA)

    const run2027HighY1 = runScenario({ ...st2027, priorMagiY1: 450000 }, "baseline", "balanced", true);
    expect(run2027HighY1.schedule[1].priorIrmaaPaid).toBeGreaterThan(0);

    // 2028 start year runs without clamping back to 2027
    const st2028 = { ...sampleState(new Date(2028, 3, 1)), planStartYear: 2028 };
    const model2028 = computeModel(st2028);
    expect(model2028.activeRun.schedule[0].year).toBe(2028);
    expect(model2028.activeRun.netWorth[0].year).toBe(2028);
  });

  it("includes HHS poverty guidelines, SSA, and Oregon estate tax in TAX_PARAM_METADATA.sources", () => {
    const joined = TAX_PARAM_METADATA.sources.join("\n");
    expect(joined).toContain("HHS");
    expect(joined).toContain("90 FR 5917");
    expect(joined).toContain("Social Security Administration");
    expect(joined).toContain("Oregon");
  });

  it("uses PostFire branding in WA law migration note", () => {
    const mig = migratePlan({ waTaxMode: "struck_down", preTaxA: 100000 });
    expect(mig.plan.migratedWaLawNote).toContain("PostFIRE");
    expect(mig.plan.migratedWaLawNote).not.toContain("FireCrew");
  });
});
