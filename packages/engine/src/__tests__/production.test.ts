import { describe, expect, it } from "vitest";
import { computeModel, defaultState, isTaxSavingsLiquiditySafe, runScenario, SEARCH_POLICIES, type PlanInput } from "../index.js";

describe("John v0.5 Production Requirements (all 5 items)", () => {
  it("John #1: Dynamic Preset Card Copy matches the actual computed schedule (no stale contradictions)", () => {
    const m = computeModel(defaultState());
    const taxCopy = m.presetPreviews.tax_savings.copy;
    const inhCopy = m.presetPreviews.inheritance.copy;

    // On default household, Inheritance has LOWER upfront 2026-27 tax ($1.6k vs $23k) and HIGHER ending Traditional
    expect(m.presetPreviews.inheritance.upfrontTax).toBeLessThan(m.presetPreviews.tax_savings.upfrontTax);
    expect(inhCopy.tradeoff.toLowerCase()).not.toContain("larger upfront tax");
    expect(inhCopy.tradeoff.toLowerCase()).toContain("smaller conversions");
    expect(inhCopy.tradeoff.toLowerCase()).toContain("step-up");

    // Tax Savings drains Traditional near $0, so it must NOT claim "Larger late-life RMDs"
    expect(taxCopy.tradeoff.toLowerCase()).not.toContain("larger late-life rmds");
    expect(taxCopy.summary).toContain("in 2026");
  });

  it("John #2: Accurate Binding Constraint drawer text (reports annual cap instead of unreached bracket)", () => {
    const m = computeModel({ ...defaultState(), strategy: "inheritance" });
    const sched = m.runs.stay_wa.schedule;
    // Inheritance on default picks r0.24c40000 -> annual cap binds in early years while bracket is 10%/12%
    const cappedRows = sched.filter((r) => r.bindingConstraint === "annual_cap");
    expect(cappedRows.length).toBeGreaterThan(0);
    for (const r of cappedRows) {
      expect(r.limiter).toContain("Annual conversion cap");
      expect(r.limiter).not.toContain("Fill to top of");
    }

    // Whenever limiter says "Fill to top of X% federal bracket" and conversion > 0, bracketRate must match X%
    const fill24Run = runScenario(defaultState(), "stay_wa", "balanced", true, SEARCH_POLICIES.find((p) => p.id === "fill24")!);
    for (const r of fill24Run.schedule) {
      const match = r.limiter.match(/Fill to top of (\d+)% federal bracket/);
      if (match && r.convTotal > 0) {
        expect(r.bracketRate).toBe(Number(match[1]));
      }
    }
  });

  it("John #3: Late-life Traditional IRA spending fallback covers spending once cash/brokerage/Roth hit $0", () => {
    // Household with small liquid/Roth but large Traditional IRA & high spending
    const st: PlanInput = {
      ...defaultState(),
      birthYearA: 1960,
      birthYearB: 1962,
      preTaxA: 1800000,
      preTaxB: 1200000,
      rothBal: 50000,
      cashBal: 50000,
      brokerageBal: 100000,
      brokerageBasis: 100000,
      brokerageBasisMode: "exact",
      personalSpending: 160000,
      mortgage: 0,
    };
    const r = runScenario(st, "baseline", "balanced", true);
    const fallbackRows = r.schedule.filter((row) => row.fromTradFallback > 0);
    expect(fallbackRows.length).toBeGreaterThan(0);
    // While Traditional still has balance, unfundedTax must be 0 and cashflowGap <= $1
    for (let i = 0; i < r.schedule.length; i++) {
      const row = r.schedule[i];
      if (row.fromTradFallback > 0) {
        expect(Math.abs(row.cashflowGap)).toBeLessThanOrEqual(1);
        const nextTrad = r.netWorth[i + 1]?.traditional ?? 0;
        if (nextTrad > 100) expect(row.unfundedTax).toBe(0);
      }
    }

    // Early withdrawal (<60) triggers 10% penalty when Traditional fallback is needed before age 60
    const young: PlanInput = {
      ...st,
      birthYearA: 1974, // age 52 in 2026
      birthYearB: 1976,
      retireAgeA: 50,
      retireAgeB: 50,
      cashBal: 0,
      brokerageBal: 0,
      rothBal: 0,
    };
    const rYoung = runScenario(young, "baseline", "balanced", true);
    expect(rYoung.schedule[0].fromTradFallback).toBeGreaterThan(0);
    expect(rYoung.schedule[0].earlyWithdrawalPenalty).toBeGreaterThan(0);
    expect(Math.abs(rYoung.schedule[0].cashflowGap)).toBeLessThanOrEqual(1);
  });

  it("John #4: High-wealth (5x assets) Tax Savings liquidity guardrail blocks 1-yr $14M 37% liquidation", () => {
    const big5x: PlanInput = {
      ...defaultState(),
      strategy: "tax_savings",
      preTaxA: 1680000 * 5,
      preTaxB: 1120000 * 5,
      rothBal: 2000000,
      cashBal: 1500000,
      brokerageBal: 11000000,
      brokerageBasis: 7150000,
    };
    const m = computeModel(big5x);
    const tsRun = m.runs.stay_wa;
    // Must NOT pick pre37_post32 or drain $14M in 2026 at 37%
    expect(isTaxSavingsLiquiditySafe(big5x, tsRun)).toBe(true);
    expect(tsRun.schedule[0].convTotal).toBeLessThan(7000000);
    expect(tsRun.metrics.upfrontConvTax2627).toBeLessThan(4000000);
  });

  it("John #5a: Prior 2-yr MAGI (2024/2025) drives 2026 & 2027 Medicare IRMAA for enrolled retirees", () => {
    const baseEnrolled: PlanInput = {
      ...defaultState(),
      birthYearA: 1958, // age 68 in 2026 (already on Medicare!)
      birthYearB: 1960, // age 66 in 2026 (already on Medicare!)
      priorMagiY2: 180000,
      priorMagiY1: 180000,
    };
    const highPrior: PlanInput = {
      ...baseEnrolled,
      priorMagiY2: 450000, // 2024 MAGI -> tier 4 in 2026 ($6,355.20 * 2 = $12,710.40)
      priorMagiY1: 450000, // 2025 MAGI -> tier 4 in 2027 ($6,586.80 * 2 = $13,173.60)
    };
    const rLow = runScenario(baseEnrolled, "baseline", "balanced", true);
    const rHigh = runScenario(highPrior, "baseline", "balanced", true);
    expect(rLow.schedule[0].priorIrmaaPaid).toBe(0);
    expect(rLow.schedule[1].priorIrmaaPaid).toBe(0);
    expect(rHigh.schedule[0].priorIrmaaPaid).toBeCloseTo(12710, 0);
    expect(rHigh.schedule[1].priorIrmaaPaid).toBeCloseTo(13174, 0);
    expect(rHigh.metrics.pvIrmaa).toBeGreaterThan(rLow.metrics.pvIrmaa);
    expect(Math.abs(rHigh.schedule[0].cashflowGap)).toBeLessThanOrEqual(1);
  });

  it("John #5b: Beneficiary count splits 10-yr Inherited IRA distributions and reduces bracket spillover", () => {
    // Use a large ending Traditional balance (baseline) with 24% starting heir rate
    const st1: PlanInput = { ...defaultState(), preTaxA: 4000000, preTaxB: 3000000, heirFedRate: 24, beneficiaryCount: 1 };
    const st4: PlanInput = { ...st1, beneficiaryCount: 4 };
    const r1 = runScenario(st1, "baseline", "balanced", true);
    const r4 = runScenario(st4, "baseline", "balanced", true);
    expect(r1.metrics.grossEstate).toBe(r4.metrics.grossEstate);
    expect(r4.metrics.heirTax).toBeLessThan(r1.metrics.heirTax);
    expect(r4.metrics.netHeirs).toBeGreaterThan(r1.metrics.netHeirs);
  });

  it("John #5c: Conversion tax funding source (cash_high_basis vs brokerage_only vs ira_withholding)", () => {
    const pol = SEARCH_POLICIES.find((p) => p.id === "fill24")!;
    const rCash = runScenario({ ...defaultState(), conversionFunding: "cash_high_basis" }, "stay_wa", "balanced", true, pol);
    const rBrok = runScenario({ ...defaultState(), conversionFunding: "brokerage_only" }, "stay_wa", "balanced", true, pol);
    const rIra = runScenario({ ...defaultState(), conversionFunding: "ira_withholding" }, "stay_wa", "balanced", true, pol);

    // Brokerage-only realizes LTCG in Year 1 while cash_high_basis spends cash first
    expect(rBrok.schedule[0].ltcgRealized).toBeGreaterThan(rCash.schedule[0].ltcgRealized);
    // IRA withholding withholds tax directly from conversion -> smaller Year-1 Roth deposit and preserves more cash/brokerage in Year 1
    expect(rIra.schedule[0].iraWithheld).toBeGreaterThan(0);
    expect(rIra.netWorth[1].roth).toBeLessThan(rCash.netWorth[1].roth);
    expect(rIra.netWorth[1].taxable).toBeGreaterThan(rCash.netWorth[1].taxable);
    // All three modes maintain $0 cash-flow gap every year
    for (const r of [rCash, rBrok, rIra]) {
      for (const row of r.schedule) {
        expect(Math.abs(row.cashflowGap)).toBeLessThanOrEqual(1);
      }
    }
  });
});
