import { describe, expect, it } from "vitest";
import { computeModel, defaultState, runScenario, SEARCH_POLICIES, type PlanInput, type ScenarioId, type StrategyId } from "../index.js";

const V05_SCENARIOS: Record<string, PlanInput> = {
  default: defaultState(),
  single: { ...defaultState(), household: "single", filingStatus: "Single", preTaxA: 2800000 },
  "heir 37% + CA 13.3%": { ...defaultState(), heirFedRate: 37, heirStateRate: 13.3 },
  "heir 22%": { ...defaultState(), heirFedRate: 22 },
  "SS on": { ...defaultState(), ssEnabled: true },
  "WA struck down": { ...defaultState(), waTaxMode: "struck_down" },
  "5x assets": {
    ...defaultState(),
    preTaxA: 1680000 * 5,
    preTaxB: 1120000 * 5,
    rothBal: 2000000,
    cashBal: 1500000,
    brokerageBal: 11000000,
    brokerageBasis: 7150000,
  },
  "small balances": {
    ...defaultState(),
    preTaxA: 300000,
    preTaxB: 200000,
    brokerageBal: 400000,
    cashBal: 100000,
  },
  "credit shelter": { ...defaultState(), creditShelter: true },
  "IRMAA guard": { ...defaultState(), irmaaGuard: true },
  "nominal $": { ...defaultState(), displayReal: false },
  "relocate NV": { ...defaultState(), scenario: "relocate" },
  "relocate OR": { ...defaultState(), scenario: "relocate", destState: "Oregon (9.9% / $1M est.)" },
};

function presetRows(s: PlanInput) {
  const key = s.scenario === "relocate" ? "relocate" : "stay_wa";
  const out = {} as Record<StrategyId, ReturnType<typeof computeModel>["summary"]["stay_wa"] & { policyId: string; c26: number }>;
  for (const sid of ["tax_savings", "balanced", "inheritance"] as StrategyId[]) {
    const m = computeModel({ ...s, strategy: sid });
    out[sid] = { ...m.summary[key], policyId: m.runs[key].policyId, c26: m.runs[key].schedule[0].convTotal };
  }
  return out;
}

describe("v0.5 Reference Engine Invariants (87+ ported assertions)", () => {
  it("P0-1: Scenario Comparison table recomputes per preset and reconciles 100% with Hero KPI", () => {
    const sTax = computeModel({ ...defaultState(), strategy: "tax_savings" });
    const sBal = computeModel({ ...defaultState(), strategy: "balanced" });
    const sInh = computeModel({ ...defaultState(), strategy: "inheritance" });
    expect(sTax.summary.stay_wa.pvTotalTax).not.toBe(sInh.summary.stay_wa.pvTotalTax);
    expect(sTax.summary.stay_wa.savingsVsBase).toBe(sTax.summary.baseline.pvTotalTax - sTax.summary.stay_wa.pvTotalTax);
    expect(sBal.summary.stay_wa.savingsVsBase).toBe(sBal.summary.baseline.pvTotalTax - sBal.summary.stay_wa.pvTotalTax);
    expect(sInh.summary.stay_wa.savingsVsBase).toBe(sInh.summary.baseline.pvTotalTax - sInh.summary.stay_wa.pvTotalTax);
    expect(sInh.summary.stay_wa.netHeirs).toBeGreaterThanOrEqual(sTax.summary.stay_wa.netHeirs);
    expect(sInh.summary.stay_wa.netHeirs).toBeGreaterThanOrEqual(sBal.summary.stay_wa.netHeirs);
    expect(sBal.summary.stay_wa.netHeirs).toBeGreaterThanOrEqual(sTax.summary.stay_wa.netHeirs);
  });

  it("P0-2: Inheritance Waterfall reconciles 100% with terminal buckets + home equity (Real & Nominal)", () => {
    for (const displayReal of [true, false]) {
      const m = computeModel({ ...defaultState(), displayReal });
      const sw = m.summary.stay_wa;
      expect(Math.abs(sw.endTrad + sw.endRoth + sw.endTaxable + sw.endHomeEq - sw.grossEstate)).toBeLessThanOrEqual(3);
      expect(Math.abs(sw.grossEstate - sw.fedEstate - sw.stateEstate - sw.heirTax - sw.netHeirs)).toBeLessThanOrEqual(3);
    }
  });

  it("P0-3: Changing heirs tax rate strictly reduces Net to Heirs and never changes gross estate", () => {
    const fixedPol = SEARCH_POLICIES.find((p) => p.id === "fill12")!;
    const m24 = runScenario({ ...defaultState(), heirFedRate: 24 }, "stay_wa", "tax_savings", true, fixedPol).metrics;
    const m37 = runScenario({ ...defaultState(), heirFedRate: 37 }, "stay_wa", "tax_savings", true, fixedPol).metrics;
    expect(m24.grossEstate).toBe(m37.grossEstate);
    expect(m37.heirTax).toBeGreaterThan(m24.heirTax);
    expect(m37.netHeirs).toBeLessThan(m24.netHeirs);
  });

  it("P0-4: Never convert more than Traditional balance; 100% of RMD subtracted", () => {
    const m = computeModel({ ...defaultState(), strategy: "inheritance" });
    const sched = m.runs.stay_wa.schedule;
    const nw = m.runs.stay_wa.netWorth;
    for (let i = 0; i < sched.length; i++) {
      expect(sched[i].convTotal + sched[i].rmd).toBeLessThanOrEqual(nw[i].traditional + 2);
    }
    expect(m.summary.stay_wa.endTrad).toBeLessThan(m.summary.baseline.endTrad);
  });

  it("P0-5: Displayed marginal bracket matches actual 2026 MFJ brackets for taxableOrd", () => {
    const m = computeModel({ ...defaultState(), strategy: "tax_savings" });
    const y26 = m.runs.stay_wa.schedule[0];
    const ti = y26.taxableOrd;
    const expected = ti <= 24800 ? 10 : ti <= 100800 ? 12 : ti <= 211400 ? 22 : ti <= 403550 ? 24 : ti <= 512450 ? 32 : ti <= 768700 ? 35 : 37;
    expect(y26.bracketRate).toBe(expected);
  });

  it("P0-6: IRMAA 2-year lookback and doubling when both spouses enrolled", () => {
    const m = computeModel({ ...defaultState(), strategy: "inheritance" });
    const y26 = m.runs.stay_wa.schedule.find((r) => r.year === 2026)!;
    const y27 = m.runs.stay_wa.schedule.find((r) => r.year === 2027)!;
    const y29 = m.runs.stay_wa.schedule.find((r) => r.year === 2029)!;
    expect(y26.irmaaEnrolled).toBe(0);
    expect(y26.irmaaCaused).toBe(0);
    expect(y27.irmaaEnrolled).toBe(1);
    expect(y27.irmaaPremYear).toBe(2029);
    expect(y29.irmaaEnrolled).toBe(2);
    expect(y29.irmaaPremYear).toBe(2031);
    const forced = runScenario({ ...defaultState(), strategy: "inheritance" }, "stay_wa", "inheritance", true, SEARCH_POLICIES.find((p) => p.id === "fill32")!);
    const f27 = forced.schedule.find((r) => r.year === 2027)!;
    const f29 = forced.schedule.find((r) => r.year === 2029)!;
    expect(f27.irmaaCaused).toBeGreaterThan(0);
    expect(f29.irmaaCaused).toBeGreaterThan(f27.irmaaCaused);
  });

  it("P0-7: Social Security torpedo ONLY fires when ssEnabled=true", () => {
    const mOff = computeModel({ ...defaultState(), ssEnabled: false });
    expect(mOff.runs.stay_wa.schedule.some((r) => r.ssTorpedo > 0)).toBe(false);
    const mOn = computeModel({ ...defaultState(), ssEnabled: true, ssClaimAgeA: 65, ssClaimAgeB: 65 });
    expect(mOn.runs.stay_wa.schedule.some((r) => r.milestones.some((ms) => ms.startsWith("SS")))).toBe(true);
  });

  it("P0-8: Simulate through second death (survivor Single) + dynamic RMD start ages (73/75)", () => {
    const m = computeModel(defaultState());
    const sched = m.runs.stay_wa.schedule;
    const last = sched[sched.length - 1];
    expect(last.year).toBe(2060);
    expect(last.isMFJ).toBe(false);
    expect(sched.some((r) => r.year === 2039 && r.milestones.includes("RMD A"))).toBe(true);
    expect(sched.some((r) => r.year === 2041 && r.milestones.includes("RMD B"))).toBe(true);
    const m55 = computeModel({ ...defaultState(), birthYearA: 1955 });
    expect(m55.runs.stay_wa.schedule.some((r) => r.year === 2028 && r.milestones.includes("RMD A"))).toBe(true);
  });

  it("P0-10: Relocation destination (NV/OR), move year, and WA-situs real estate", () => {
    const mNv28 = computeModel({ ...defaultState(), destState: "Nevada (0% / 0%)", moveYear: 2028, keepWaRealEstate: true });
    const mNv35 = computeModel({ ...defaultState(), destState: "Nevada (0% / 0%)", moveYear: 2035, keepWaRealEstate: true });
    const mOr28 = computeModel({ ...defaultState(), destState: "Oregon (9.9% / $1M est.)", moveYear: 2028, keepWaRealEstate: false });
    const mNvSell = computeModel({ ...defaultState(), destState: "Nevada (0% / 0%)", moveYear: 2028, keepWaRealEstate: false });
    expect(mNv28.summary.relocate.stateEstate).toBeGreaterThan(0);
    expect(mNvSell.summary.relocate.stateEstate).toBe(0);
    expect(mOr28.summary.relocate.stateEstate).toBeGreaterThan(0);
    expect(mOr28.summary.relocate.netHeirs).toBeLessThan(mNvSell.summary.relocate.netHeirs);
    expect(mNv28.runs.relocate.schedule[2].activeState).not.toBe(mNv35.runs.relocate.schedule[2].activeState);
  });

  it("P0-11: Credit-Shelter Trust reduces WA estate tax for couple, $0 effect for Single or $0 WA estate", () => {
    const sOff = computeModel({ ...defaultState(), household: "single", filingStatus: "Single", creditShelter: false });
    const sOn = computeModel({ ...defaultState(), household: "single", filingStatus: "Single", creditShelter: true });
    expect(sOff.summary.stay_wa.stateEstate).toBe(sOn.summary.stay_wa.stateEstate);
    const relOff = computeModel({ ...defaultState(), destState: "Nevada (0% / 0%)", keepWaRealEstate: false, creditShelter: false });
    const relOn = computeModel({ ...defaultState(), destState: "Nevada (0% / 0%)", keepWaRealEstate: false, creditShelter: true });
    expect(relOff.summary.relocate.netHeirs).toBe(relOn.summary.relocate.netHeirs);
    const cOff = computeModel({ ...defaultState(), creditShelter: false });
    const cOn = computeModel({ ...defaultState(), creditShelter: true });
    expect(cOn.summary.stay_wa.stateEstate).toBeLessThan(cOff.summary.stay_wa.stateEstate);
  });

  it("P0-12: Home equity adds to gross estate without raising lifetime income taxes", () => {
    const noHome = computeModel({ ...defaultState(), showHomeFields: false, mortgage: 0, mortgageBalance: 0 });
    const withHome = computeModel({ ...defaultState(), showHomeFields: true, homeValue: 1400000, mortgageBalance: 0, mortgage: 0 });
    expect(noHome.summary.stay_wa.pvLifetimeIncIrmaa).toBe(withHome.summary.stay_wa.pvLifetimeIncIrmaa);
    expect(withHome.summary.stay_wa.grossEstate).toBeGreaterThan(noHome.summary.stay_wa.grossEstate);
  });

  it("P0-13: 24% Guardrail caps marginal bracket <= 24% and updates PV total tax", () => {
    const big24: PlanInput = { ...defaultState(), strategy: "inheritance", preTaxA: 1680000 * 5, preTaxB: 1120000 * 5, brokerageBal: 2200000 * 5, brokerageBasis: 1430000 * 5, cashBal: 1500000, rothBal: 2000000 };
    const noCap = computeModel({ ...big24, bracket24Guard: false });
    const cap24 = computeModel({ ...big24, bracket24Guard: true });
    expect(cap24.runs.stay_wa.schedule[0].bracketRate).toBeLessThanOrEqual(24);
    expect(cap24.summary.stay_wa.pvTotalTax).not.toBe(noCap.summary.stay_wa.pvTotalTax);
  });

  it("P0-14: Single filer converts less than MFJ couple under fixed bracket policy", () => {
    const pol = SEARCH_POLICIES.find((p) => p.id === "fill24")!;
    const mfj = runScenario(defaultState(), "stay_wa", "balanced", true, pol);
    const sng = runScenario({ ...defaultState(), household: "single", filingStatus: "Single", preTaxA: 2800000 }, "stay_wa", "balanced", true, pol);
    expect(sng.schedule[0].convTotal).toBeLessThan(mfj.schedule[0].convTotal);
  });

  it("P2-5 (v1.2 enacted-law-only): WA 2028 9.9% tax is modeled unconditionally in computeModel and active in runScenario", () => {
    const bigWa: PlanInput = { ...defaultState(), strategy: "inheritance", preTaxA: 1680000 * 5, preTaxB: 1120000 * 5, brokerageBal: 2200000 * 5, brokerageBasis: 1430000 * 5, cashBal: 1500000, rothBal: 2000000 };
    const mIn = computeModel({ ...bigWa, waTaxMode: "in_force" });
    const mLegacy = computeModel({ ...bigWa, waTaxMode: "struck_down" });
    // Enacted law unconditionally: legacy waTaxMode="struck_down" produces identical results
    expect(mIn.summary.stay_wa.pvTotalTax).toBe(mLegacy.summary.stay_wa.pvTotalTax);
    expect(mIn.runs.stay_wa.waTaxActive).toBe(true);
    // Internal runScenario override still proves WA 2028 9.9% tax has real impact at 5x
    // Why not pvTotalTax: in true today's dollars (2.5% deflation, BUG-005), the WA 9.9% tax shrinks the estate,
    // and the estate tax avoided at death (federal 40% top rate plus WA 20% top rate for deaths on or after
    // 7/1/2026 per DOR Table W, $3M exclusion; about 52% combined because WA tax is deductible federally)
    // can slightly outweigh the earlier income tax. So assert income tax, state tax and heirs directly.
    const pol = SEARCH_POLICIES.find((p) => p.id === "fill35")!;
    const rOn = runScenario(bigWa, "stay_wa", "inheritance", true, pol);
    const rOff = runScenario(bigWa, "stay_wa", "inheritance", false, pol);
    expect(rOn.metrics.pvLifetimeIncIrmaa).toBeGreaterThan(rOff.metrics.pvLifetimeIncIrmaa);
    expect(rOn.metrics.realStateTax).toBeGreaterThan(rOff.metrics.realStateTax);
    expect(rOn.metrics.netHeirs).toBeLessThan(rOff.metrics.netHeirs);
  });

  it("Blocker C (C1/C2/C3): Cash-flow conservation ($0 gap) across all 13 scenarios x 3 scenarios x 3 presets", () => {
    let maxGap = 0;
    let unfundedSolvent = 0;
    let ltcgYears = 0;
    let irmaaYears = 0;
    for (const [nm, s] of Object.entries(V05_SCENARIOS)) {
      for (const sc of ["baseline", "stay_wa", "relocate"] as ScenarioId[]) {
        for (const sid of ["tax_savings", "balanced", "inheritance"] as StrategyId[]) {
          const r = computeModel({ ...s, strategy: sid }).runs[sc];
          for (const row of r.schedule) {
            maxGap = Math.max(maxGap, Math.abs(row.cashflowGap));
            if (nm !== "small balances") unfundedSolvent += row.unfundedTax;
            if (row.ltcgRealized > 0) ltcgYears++;
            if (row.irmaaCaused > 0) irmaaYears++;
          }
        }
      }
    }
    expect(maxGap).toBeLessThanOrEqual(1);
    expect(unfundedSolvent).toBe(0);
    expect(ltcgYears).toBeGreaterThan(0);
    expect(irmaaYears).toBeGreaterThan(0);
  }, 15_000);

  it("Blocker B (B1/B2/B3): IRMAA guardrail keeps final MAGI <= cap (0 violations) and never raises PV IRMAA", () => {
    for (const sid of ["tax_savings", "balanced", "inheritance"] as StrategyId[]) {
      for (const sc of ["stay_wa", "relocate"] as ScenarioId[]) {
        const off = computeModel({ ...defaultState(), strategy: sid, irmaaGuard: false }).runs[sc];
        const on = computeModel({ ...defaultState(), strategy: sid, irmaaGuard: true }).runs[sc];
        const capped = on.schedule.filter((r) => r.irmaaGuardCapThr != null);
        const viol = capped.filter((r) => r.agi > r.irmaaGuardCapThr!);
        expect(viol.length).toBe(0);
        expect(on.metrics.pvIrmaa).toBeLessThanOrEqual(off.metrics.pvIrmaa);
      }
    }
    const forced = { ...defaultState(), irmaaGuard: true };
    const forcedRun = computeModel(forced).runs.stay_wa;
    expect(forcedRun.schedule.some((r) => r.irmaaGuardCapThr != null)).toBe(true);
  }, 15_000);

  it("Blocker A (A1..A5): Preset ordering holds across all 13 scenarios", () => {
    for (const [, s] of Object.entries(V05_SCENARIOS)) {
      const rows = presetRows(s);
      expect(rows.tax_savings.pvTotalTax).toBeLessThanOrEqual(rows.balanced.pvTotalTax + 1);
      expect(rows.balanced.netHeirs).toBeLessThanOrEqual(rows.inheritance.netHeirs + 1);
    }
  }, 20_000);
});
