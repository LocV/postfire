import { describe, expect, it } from "vitest";
import {
  calcLtcgTax,
  calcTotalYearTax,
  computeModel,
  defaultState,
  federalLawParams,
  getFedBracketTop,
  isTaxSavingsLiquiditySafe,
  runScenario,
  SEARCH_POLICIES,
  AGE_65_ADDITION_2027,
  FED_BRACKETS_2027,
  FED_ESTATE_EXEMPTION_2027,
  LTCG_THRESHOLDS_2027,
  QCD_LIMIT_2027,
  STD_DEDUCTION_2027,
  type PlanInput,
} from "../index.js";

const baseTax = {
  ssGross: 0,
  year: 2026,
  idx: 1,
  inf: 0.025,
  seniors65Count: 0,
  seniorSunset2028: true,
  stateName: "Washington",
  waTaxActive: false,
  enrolledInPlus2: 0,
  isMFJPlus2: true,
};

describe("QA regressions — John production audit", () => {
  it("P0-1: unused standard deduction offsets LTCG before the 0%/15% stack", () => {
    const r = calcTotalYearTax({
      ...baseTax,
      ordNoSS: 0,
      ltcg: 120000,
      isMFJ: true,
    });
    expect(r.totalDed).toBe(32200);
    expect(r.taxableOrd).toBe(0);
    // Taxable LTCG = 120,000 - 32,200 = 87,800, entirely inside the 2026 MFJ 0% band (98,900).
    expect(r.ltcgTax).toBe(0);

    const partial = calcTotalYearTax({
      ...baseTax,
      ordNoSS: 10000,
      ltcg: 150000,
      isMFJ: true,
    });
    const unused = Math.max(0, partial.totalDed - 10000);
    const expected = calcLtcgTax(Math.max(0, 150000 - unused), partial.taxableOrd, true, 1);
    expect(partial.ltcgTax).toBeCloseTo(expected, 2);
    const withoutOffset = calcLtcgTax(150000, partial.taxableOrd, true, 1);
    expect(partial.ltcgTax).toBeLessThan(withoutOffset);
  });

  it("P0-2: inheritance override cannot bypass the liquidity guardrail at 8x, 10x, or Trad-heavy", () => {
    const scaled = (mult: number): PlanInput => ({
      ...defaultState(),
      strategy: "tax_savings",
      preTaxA: 1680000 * mult,
      preTaxB: 1120000 * mult,
      rothBal: 400000 * mult,
      cashBal: 300000 * mult,
      brokerageBal: 2200000 * mult,
      brokerageBasis: 1430000 * mult,
    });
    const tradHeavy: PlanInput = {
      ...defaultState(),
      strategy: "tax_savings",
      preTaxA: 6000000,
      preTaxB: 4000000,
      cashBal: 200000,
      brokerageBal: 300000,
      brokerageBasis: 250000,
      brokerageBasisMode: "exact",
    };
    for (const st of [scaled(8), scaled(10), tradHeavy]) {
      const m = computeModel(st);
      const ts = m.runs.stay_wa;
      expect(isTaxSavingsLiquiditySafe(st, ts)).toBe(true);
      const inh = m.presetPreviews.inheritance;
      // If the inheritance candidate is itself unsafe, tax savings must not have adopted it.
      if (inh && !isTaxSavingsLiquiditySafe(st, runScenario(st, "stay_wa", "inheritance"))) {
        expect(ts.policyId).not.toBe(inh.policyId);
      }
    }
  });

  it("P1-1: 2027 tables match Rev. Proc. 2026-35 and 2028+ index from the 2027 base", () => {
    expect(STD_DEDUCTION_2027).toEqual({ mfj: 33200, single: 16600, hoh: 24925 });
    expect(AGE_65_ADDITION_2027).toEqual({ mfj: 1700, single: 2100, hoh: 2100 });
    expect(QCD_LIMIT_2027).toBe(114000);
    expect(FED_ESTATE_EXEMPTION_2027).toBe(15480000);
    expect(FED_BRACKETS_2027.mfj.map((b) => b[0])).toEqual([25600, 104050, 218250, 416650, 529100, 793650, Infinity]);
    expect(FED_BRACKETS_2027.single.map((b) => b[0])).toEqual([12800, 52025, 109125, 208325, 264550, 661375, Infinity]);
    expect(LTCG_THRESHOLDS_2027.mfj).toEqual({ zeroTop: 102100, fifteenTop: 633600 });
    expect(LTCG_THRESHOLDS_2027.single).toEqual({ zeroTop: 51050, fifteenTop: 563200 });

    const y2027 = federalLawParams(2027, 1.025);
    expect(y2027.std.mfj * y2027.idx).toBe(33200);
    expect(y2027.ageAdd.mfj * y2027.idx).toBe(1700);
    // $416,650 MFJ taxable income is the top of the 24% bracket in 2027, not 32%.
    expect(getFedBracketTop(0.24, true, 1.025, "mfj", 2027)).toBeCloseTo(416650, 0);

    const y2028 = federalLawParams(2028, 1.025 ** 2);
    expect(y2028.idx).toBeCloseTo(1.025, 10);
    expect(y2028.std.mfj * y2028.idx).toBeCloseTo(33200 * 1.025, 6);
    expect(getFedBracketTop(0.24, true, 1.025 ** 2, "mfj", 2028)).toBeCloseTo(416650 * 1.025, 4);

    const ded2027 = calcTotalYearTax({
      ...baseTax,
      ordNoSS: 0,
      ltcg: 0,
      isMFJ: true,
      year: 2027,
      idx: 1.025,
    });
    expect(ded2027.totalDed).toBeCloseTo(33200, 0);
  });

  it("P1-2: wa1mGuard caps final AGI, including realized brokerage LTCG, at $999,999", () => {
    const st: PlanInput = {
      ...defaultState(),
      wa1mGuard: false,
      waTaxMode: "in_force",
      scenario: "stay_wa",
      cashBal: 10000,
      brokerageBal: 8000000,
      brokerageBasis: 50000,
      brokerageBasisMode: "exact",
      preTaxA: 5000000,
      preTaxB: 4000000,
      personalSpending: 200000,
    };
    const fill32 = SEARCH_POLICIES.find((p) => p.id === "fill32");
    expect(fill32).toBeTruthy();
    const unguarded = runScenario(st, "stay_wa", "balanced", true, fill32);
    const guarded = runScenario({ ...st, wa1mGuard: true }, "stay_wa", "balanced", true, fill32);
    const u2028 = unguarded.schedule.find((r) => r.year === 2028)!;
    const g2028 = guarded.schedule.find((r) => r.year === 2028)!;
    expect(u2028.waActiveThisYear).toBe(true);
    expect(u2028.ltcgRealized).toBeGreaterThan(100000);
    expect(u2028.agi).toBeGreaterThan(1000000);
    expect(g2028.bindingConstraint).toBe("wa_1m_guard");
    expect(g2028.ltcgRealized).toBeGreaterThan(0);
    expect(g2028.convTotal).toBeLessThan(u2028.convTotal);
    for (const r of guarded.schedule.filter((row) => row.waActiveThisYear && row.convTotal >= 0)) {
      if (r.year >= 2028 && r.bindingConstraint === "wa_1m_guard") {
        expect(r.agi).toBeLessThanOrEqual(999999);
      }
    }
  });

  it("P1-3: under-59½ ira_withholding includes the 10% penalty in convTaxDelta and upfrontConvTax2627", () => {
    const young: PlanInput = {
      ...defaultState(),
      birthYearA: 1974,
      birthYearB: 1976,
      retireAgeA: 50,
      retireAgeB: 48,
      conversionFunding: "ira_withholding",
    };
    const fill35 = SEARCH_POLICIES.find((p) => p.id === "fill35");
    expect(fill35).toBeTruthy();
    const withheld = runScenario(young, "stay_wa", "inheritance", true, fill35);
    const w0 = withheld.schedule[0];
    const w1 = withheld.schedule[1];
    expect(w0.ageA).toBeLessThan(59.5);
    expect(w0.convTotal).toBeGreaterThan(0);
    expect(w0.iraWithheld).toBeGreaterThan(0);
    expect(w0.earlyWithdrawalPenalty).toBeGreaterThan(0);
    // With no other income, the no-conversion tax is $0, so convTaxDelta equals the full year tax,
    // which includes the 10% withholding penalty. Excluding that penalty would drop the delta by it.
    expect(w0.ltcgRealized).toBe(0);
    expect(Math.abs(w0.convTaxDelta - w0.totalTax)).toBeLessThanOrEqual(1);
    expect(w0.convTaxDelta).toBeGreaterThan(w0.totalTax - w0.earlyWithdrawalPenalty + 1);
    expect(withheld.metrics.upfrontConvTax2627).toBeGreaterThanOrEqual(
      w0.convTaxDelta + w1.convTaxDelta - 2
    );
    expect(withheld.metrics.upfrontConvTax2627).toBeGreaterThan(
      w0.totalTax - w0.earlyWithdrawalPenalty + w1.totalTax - w1.earlyWithdrawalPenalty
    );
  });
});
