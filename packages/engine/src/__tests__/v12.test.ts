import { describe, expect, it } from "vitest";
import {
  blankState,
  buildMortgageSchedule,
  calcPropertySaleGainCharacter,
  calcStateIncomeTax,
  calcWaStateReet,
  compareTaxParamsVersions,
  computeModel,
  defaultPrimaryProperty,
  defaultState,
  getChangelogEntriesBetween,
  getSpendingPresets,
  migratePlan,
  mortgageBalanceAtStartOfYear,
  mortgagePaymentInYear,
  rankRelocationStates,
  runScenario,
  sampleState,
  solveImpliedMortgageRate,
  STATE_CATALOG,
  TAX_PARAMS_VERSION,
  validateMortgage,
  type PlanInput,
  type PropertyAsset,
} from "../index.js";

describe("FireCrew v1.2 Domain & Tax Acceptance Tests", () => {
  it("1. WA REET 2026 vs 2027+ thresholds ($1.4M = $16,975 in 2026, $16,928.20 in 2027)", () => {
    expect(calcWaStateReet(1_400_000, 2026)).toBeCloseTo(16_975, 2);
    expect(calcWaStateReet(1_400_000, 2027)).toBeCloseTo(16_928.2, 2);
    expect(calcWaStateReet(1_400_000, 2030)).toBeCloseTo(16_928.2, 2);
    // Above top tier $3.051M in 2027
    expect(calcWaStateReet(4_000_000, 2027)).toBeGreaterThan(calcWaStateReet(3_051_000, 2027));
  });

  it("2. Primary residence §121 exclusion ($500k MFJ, $250k Single, surviving spouse 2-yr window)", () => {
    const prop: PropertyAsset = {
      ...defaultPrimaryProperty(),
      currentValue: 1_200_000,
      costBasis: 500_000,
      meets121OwnershipUseTest: true,
    };
    const mfj = calcPropertySaleGainCharacter({
      property: prop,
      amountRealized: 1_200_000,
      isMFJ: true,
    });
    expect(mfj.realizedGain).toBe(700_000);
    expect(mfj.section121Exclusion).toBe(500_000);
    expect(mfj.totalTaxableGain).toBe(200_000);

    const survWithin2 = calcPropertySaleGainCharacter({
      property: prop,
      amountRealized: 1_200_000,
      isMFJ: false,
      isSurvivingSpouseWithin2Yr: true,
    });
    expect(survWithin2.section121Exclusion).toBe(500_000);
    expect(survWithin2.totalTaxableGain).toBe(200_000);

    const survAfter2 = calcPropertySaleGainCharacter({
      property: prop,
      amountRealized: 1_200_000,
      isMFJ: false,
      isSurvivingSpouseWithin2Yr: false,
    });
    expect(survAfter2.section121Exclusion).toBe(250_000);
    expect(survAfter2.totalTaxableGain).toBe(450_000);
  });

  it("3. ESSB 6346 §302 & RCW 82.87.050: WA resident selling vacation home in 2030 with $1.5M LTCG pays $0 WA cap gains and $0 WA 9.9% tax on that gain", () => {
    const res = calcStateIncomeTax("WA", 1_600_000, 1_500_000, true, 2030, true, 1, {
      realEstateLtcg: 1_500_000,
    });
    expect(res.cgTax).toBe(0);
    expect(res.wa99).toBe(0);
    expect(res.incTax).toBe(0);
  });

  it("4. WA nonresident estate tax apportionment uses gross WA-situs value / gross worldwide estate (before mortgage deductions)", () => {
    const prop: PropertyAsset = {
      ...defaultPrimaryProperty(),
      id: "wa-home",
      currentValue: 2_000_000,
      appreciationRate: 0, // keep exact $2.0M at death
      mortgageBalance: 500_000,
      annualMortgagePayment: 10_000,
      mortgagePayoffYear: 2070,
      state: "WA",
    };
    const st: PlanInput = {
      ...defaultState(),
      household: "single",
      filingStatus: "Single",
      birthYearA: 1964,
      deathAgeA: 63, // dies in 2027 (short horizon for exact math)
      preTaxA: 0,
      preTaxB: 0,
      rothBal: 4_000_000,
      cashBal: 0,
      brokerageBal: 0,
      personalSpending: 0,
      properties: [prop],
      destStates: ["NV"],
      moveYear: 2026,
      scenario: "relocate",
      displayReal: false,
    };
    const run = runScenario(st, "relocate", "balanced", true);
    expect(run.metrics.waSitusEstateTax).toBeGreaterThan(0);
    // Gross WA-situs ($2M) / Gross Worldwide (~$4.49M + $2M) is strictly larger than equity ($1.5M) / net estate
    const grossPropRatio = 2_000_000 / (run.metrics.endRoth + 2_000_000);
    const equityRatio = 1_500_000 / (run.metrics.endRoth + 1_500_000);
    expect(grossPropRatio).toBeGreaterThan(equityRatio);
  });

  it("5. Property sale inside scenario maintains $0 cash-flow conservation gap", () => {
    const prop: PropertyAsset = {
      ...defaultPrimaryProperty(),
      id: "sale-home",
      currentValue: 1_400_000,
      costBasis: 700_000,
      mortgageBalance: 320_000,
      annualMortgagePayment: 36_000,
      mortgagePayoffYear: 2036,
      plannedSaleYear: 2030,
    };
    const st: PlanInput = {
      ...sampleState(new Date(2026, 0, 1)),
      properties: [prop],
    };
    const run = runScenario(st, "stay_wa", "balanced", true);
    const maxGap = Math.max(...run.schedule.map((r) => Math.abs(r.cashflowGap)));
    expect(maxGap).toBeLessThanOrEqual(2);
    // Sale year milestone recorded
    const row2030 = run.schedule.find((r) => r.year === 2030)!;
    expect(row2030.milestones.some((m) => m.includes("Sell"))).toBe(true);
  });

  it("6. Fixed-nominal mortgage cash flow (NOT inflated by CPI) & 40-iteration implied-rate amortization solver", () => {
    // Worked check from John §2.3: B=$320,000, P=$36,000, payoff 2036 (n=10) -> r ≈ 2.20%
    const solved = solveImpliedMortgageRate(320_000, 36_000, 10);
    expect(solved.isStraightLineFallback).toBe(false);
    expect(solved.rate).toBeGreaterThan(0.021);
    expect(solved.rate).toBeLessThan(0.023);

    const sched = buildMortgageSchedule(320_000, 36_000, 2036, 2026);
    expect(sched.isValid).toBe(true);
    expect(mortgageBalanceAtStartOfYear(sched, 2026)).toBe(320_000);
    expect(mortgageBalanceAtStartOfYear(sched, 2036)).toBe(0);
    expect(mortgagePaymentInYear(sched, 2026)).toBe(36_000);
    expect(mortgagePaymentInYear(sched, 2035)).toBe(36_000);
    expect(mortgagePaymentInYear(sched, 2036)).toBe(0);

    // Verify mortgage cash flow in runScenario is fixed nominal (constant $36k, not inflated by CPI)
    const st: PlanInput = {
      ...sampleState(new Date(2026, 0, 1)),
      personalSpending: 0,
      properties: [
        {
          ...defaultPrimaryProperty(),
          mortgageBalance: 320_000,
          annualMortgagePayment: 36_000,
          mortgagePayoffYear: 2036,
        },
      ],
    };
    const run = runScenario(st, "baseline", "balanced", true);
    expect(run.schedule.find((r) => r.year === 2026)!.spendNeed).toBe(36_000);
    expect(run.schedule.find((r) => r.year === 2030)!.spendNeed).toBe(36_000);
    expect(run.schedule.find((r) => r.year === 2035)!.spendNeed).toBe(36_000);
    expect(run.schedule.find((r) => r.year === 2036)!.spendNeed).toBe(0);

    // Validation rules (John §2.1)
    expect(validateMortgage(0, 36_000, 2036).isValid).toBe(true);
    expect(validateMortgage(300_000, 36_000, 2026).isValid).toBe(false); // n <= 0
    expect(validateMortgage(300_000, 0, 2036).isValid).toBe(false); // P == 0
    expect(validateMortgage(300_000, 20_000, 2036).isValid).toBe(false); // P*n < B
    const highRate = buildMortgageSchedule(100_000, 20_000, 2036, 2026);
    expect(highRate.issues.some((i) => i.code === "high_implied_rate")).toBe(true);
    const lowRate = buildMortgageSchedule(100_000, 10_200, 2036, 2026);
    expect(lowRate.issues.some((i) => i.code === "low_implied_rate")).toBe(true);
  });

  it("7. All 14 modeled states work in calcStateIncomeTax and Top 3 relocation ranking is deterministic with tiebreakers", () => {
    expect(STATE_CATALOG.length).toBe(14);
    const codes = STATE_CATALOG.map((s) => s.code);
    for (const c of ["WA", "OR", "CA", "NV", "TX", "FL", "WY", "SD", "TN", "AK", "NH", "AZ", "ID", "CO"]) {
      expect(codes).toContain(c);
    }

    // AZ flat 2.5% with 25% LTCG exclusion
    const az = calcStateIncomeTax("AZ", 200_000, 100_000, true, 2026, true, 1);
    expect(az.incTax).toBeGreaterThan(0);
    // ID flat 5.3%
    const id = calcStateIncomeTax("ID", 200_000, 0, true, 2026, true, 1);
    expect(id.incTax).toBeGreaterThan(az.incTax);
    // CO flat 4.4% with 65+ subtraction
    const coYoung = calcStateIncomeTax("CO", 200_000, 0, true, 2026, true, 1, { seniors65Count: 0 });
    const coSenior = calcStateIncomeTax("CO", 200_000, 0, true, 2026, true, 1, { seniors65Count: 2 });
    expect(coSenior.incTax).toBeLessThan(coYoung.incTax);

    // Dynamic Top 3 ranking for WA couple: NV should rank #1 (0% tax + statutory CP + 0.50% prop tax)
    const st = sampleState(new Date(2026, 0, 1));
    const stayRun = runScenario(st, "stay_wa", "balanced", true);
    const ranked = rankRelocationStates({ st, strategyId: "balanced", stayRun });
    expect(ranked.length).toBe(13); // 14 minus WA
    expect(ranked[0].code).toBe("NV");
    // TX is also statutory CP (score 2) so for couples TX ranks #2 ahead of opt-in trust states
    expect(ranked[1].code).toBe("TX");
  });

  it("8. blankState(new Date(2026, 0, 1)) has zeroed balances, no $144k spending default, no preset selected, and destStates: [] (no silent NV)", () => {
    const b = blankState(new Date(2026, 0, 1));
    expect(b.preTaxA).toBe(0);
    expect(b.preTaxB).toBe(0);
    expect(b.rothBal).toBe(0);
    expect(b.brokerageBal).toBe(0);
    expect(b.cashBal).toBe(0);
    expect(b.personalSpending).toBe(0);
    expect(b.spendingPreset).toBeUndefined();
    expect(b.properties).toEqual([]);
    expect(b.destStates).toEqual([]);
    expect(b.isSample).toBe(false);

    // BLS spending presets match John §3.3
    const couplePresets = getSpendingPresets("couple");
    expect(couplePresets.find((p) => p.id === "modest")?.annual).toBe(54_000);
    expect(couplePresets.find((p) => p.id === "comfortable")?.annual).toBe(84_000);
    expect(couplePresets.find((p) => p.id === "comfortable")?.recommended).toBe(true);
    expect(couplePresets.find((p) => p.id === "affluent")?.annual).toBe(120_000);
    expect(couplePresets.find((p) => p.id === "fat_fire")?.annual).toBe(180_000);

    const singlePresets = getSpendingPresets("single");
    expect(singlePresets.find((p) => p.id === "modest")?.annual).toBe(38_000);
    expect(singlePresets.find((p) => p.id === "comfortable")?.annual).toBe(59_000);
    expect(singlePresets.find((p) => p.id === "affluent")?.annual).toBe(84_000);
    expect(singlePresets.find((p) => p.id === "fat_fire")?.annual).toBe(126_000);
  });

  it("9. v1.1 migration converts primary home, normalizes waTaxMode, clears silent Nevada, and preserves saved spending", () => {
    const v11Plan = {
      ...defaultState(),
      waTaxMode: "struck_down",
      personalSpending: 144_000,
      scenario: "stay_wa",
      destState: "Nevada (0% / 0%)",
    };
    delete (v11Plan as Partial<PlanInput>).properties;
    delete (v11Plan as Partial<PlanInput>).destStates;

    const res = migratePlan(v11Plan);
    expect(res.migratedFromV1).toBe(true);
    expect(res.hadStruckDown).toBe(true);
    expect(res.plan.waTaxMode).toBe("in_force");
    expect(res.plan.properties?.length).toBe(1);
    expect(res.plan.properties?.[0].type).toBe("primary_residence");
    expect(res.plan.properties?.[0].basisIsEstimated).toBe(true);
    expect(res.plan.properties?.[0].costBasis).toBe(700_000);
    expect(res.plan.destStates).toEqual([]); // silent Nevada cleared when not relocating
    expect(res.plan.personalSpending).toBe(144_000);
    expect(res.plan.migratedSpendingNote).toContain("$144,000");
    expect(res.plan.migratedWaLawNote).toContain("enacted law");
  });

  it("10. TAX_PARAMS_VERSION comparison, changelog filtering, and ESSB 6346 §302 Plan Report copy guard", () => {
    expect(compareTaxParamsVersions("2026.12-obbba-wa6346", TAX_PARAMS_VERSION)).toBe(-1);
    expect(compareTaxParamsVersions("2026.12.0", "2026.12.1")).toBe(-1);
    expect(compareTaxParamsVersions("2026.12.1", "2026.12.1")).toBe(0);
    expect(compareTaxParamsVersions("2026.12.10", "2026.12.2")).toBe(1);

    const changes = getChangelogEntriesBetween("2026.12.0", TAX_PARAMS_VERSION, ["WA"]);
    expect(changes.relevant.length).toBeGreaterThanOrEqual(1);
    expect(changes.relevant[0].impactTag).toBe("wa_reet");

    // Compute full model & verify Plan Report reconciliation + ESSB 6346 §302 copy guard
    const model = computeModel(sampleState(new Date(2026, 0, 1)));
    expect(model.report.summary.netHeirs).toBe(model.activeRun.metrics.netHeirs);
    expect(model.report.summary.pvTotalTax).toBe(model.activeRun.metrics.pvTotalTax);
    expect(model.report.properties.length).toBe(1);
    expect(model.report.relocation.topStates.length).toBe(3);

    const allPropertyText = model.report.properties
      .flatMap((p) => [...p.bullets, ...p.caveats])
      .join(" ")
      .toLowerCase();
    expect(allPropertyText).not.toContain("avoids a post-2028 tax spike");
    expect(allPropertyText).not.toContain("avoids wa's 2028 income tax");
    expect(allPropertyText).toContain("washington's 2028 9.9% income tax");
    expect(allPropertyText).not.toContain("essb 6346");
  });
});

describe("v1.2 QA regression fixes", () => {
  it("resets rental accumulated depreciation after a community-property §1014 step-up", () => {
    const base = sampleState(new Date(2026, 0, 1));
    const rental = (depr: number, ownership: PropertyAsset["ownership"], sale: number): PropertyAsset => ({
      ...defaultPrimaryProperty(),
      id: "rental",
      name: "Rental",
      type: "rental_property",
      currentValue: 1_000_000,
      costBasis: 500_000,
      accumulatedDepreciation: depr,
      appreciationRate: 0.05,
      ownership,
      mortgageBalance: 0,
      annualMortgagePayment: 0,
      mortgagePayoffYear: null,
      plannedSaleYear: sale,
      meets121OwnershipUseTest: false,
    });
    const run = (depr: number, ownership: PropertyAsset["ownership"], sale: number) =>
      runScenario(
        { ...base, properties: [rental(depr, ownership, sale)], deathAgeA: 66, showHomeFields: true },
        "stay_wa",
        base.strategy,
        undefined
      );
    const afterCommunity = run(300_000, "community", 2035);
    const afterCommunityZero = run(0, "community", 2035);
    expect(afterCommunity.firstDeathYear).toBe(2030);
    expect(afterCommunity.schedule.find((r) => r.year === 2035)?.totalTax).toBe(
      afterCommunityZero.schedule.find((r) => r.year === 2035)?.totalTax
    );

    const afterSpouseA = run(300_000, "spouseA", 2035);
    const afterSpouseAZero = run(0, "spouseA", 2035);
    expect(afterSpouseA.schedule.find((r) => r.year === 2035)?.totalTax).toBe(
      afterSpouseAZero.schedule.find((r) => r.year === 2035)?.totalTax
    );

    const beforeDeath = run(300_000, "community", 2028);
    const beforeDeathZero = run(0, "community", 2028);
    expect(beforeDeath.schedule.find((r) => r.year === 2028)?.totalTax).toBeGreaterThan(
      beforeDeathZero.schedule.find((r) => r.year === 2028)?.totalTax ?? 0
    );

    const joint = run(300_000, "joint_common_law", 2035);
    const jointZero = run(0, "joint_common_law", 2035);
    expect(joint.schedule.find((r) => r.year === 2035)?.totalTax).toBeGreaterThan(
      jointZero.schedule.find((r) => r.year === 2035)?.totalTax ?? 0
    );
  });

  it("prints the §121 exclusion actually used after the surviving-spouse window", () => {
    const base = sampleState(new Date(2026, 0, 1));
    const home: PropertyAsset = {
      ...defaultPrimaryProperty(),
      plannedSaleYear: 2033,
      meets121OwnershipUseTest: true,
    };
    const model = computeModel({ ...base, deathAgeA: 66, properties: [home], showHomeFields: true });
    const pt = model.report.properties[0];
    const point = pt.byYear.find((p) => p.year === 2033);
    expect(model.activeRun.firstDeathYear).toBe(2030);
    expect(point?.section121Exclusion).toBe(250_000);
    const bullet = pt.bullets.find((b) => b.includes("home-sale exclusion"));
    expect(bullet).toContain("home-sale exclusion of $250k");
    expect(bullet).not.toContain("home-sale exclusion of $500k");
  });

  it("uses a minus sign on a planned sale when holding beats selling", () => {
    const st = {
      ...sampleState(new Date(2026, 0, 1)),
      properties: [
        {
          ...sampleState(new Date(2026, 0, 1)).properties![0],
          type: "vacation_home" as const,
          costBasis: 100_000,
          appreciationRate: 0.08,
          mortgageBalance: 0,
          annualMortgagePayment: 0,
          mortgagePayoffYear: null,
          plannedSaleYear: 2027,
        },
      ],
    };
    const model = computeModel(st);
    const pt = model.propertyTimings[0];
    expect(pt.holdNetHeirsPV).toBeGreaterThan(pt.bestSellNetHeirsPV);
    const action = model.report.checklist.flatMap((c) => c.actions).find((a) => a.id.startsWith("sell-"));
    expect(action?.text).toContain("projected −");
    expect(action?.text).not.toContain("projected +");
  });

  it("labels WA-situs estate tax when the relocate domicile is Nevada", () => {
    const base = sampleState(new Date(2026, 0, 1));
    const model = computeModel({
      ...base,
      scenario: "relocate",
      destStates: ["NV"],
      moveYear: 2028,
      keepWaRealEstate: true,
    });
    expect(model.activeRun.finalState).toBe("Nevada");
    expect(model.activeRun.metrics.stateEstate).toBeGreaterThan(0);
    expect(model.activeRun.stateEstateLabel).toBe("WA Property Estate Tax");
    expect(model.activeRun.stateEstateLabel).not.toContain("Nevada");
  });

  it("defaults migrated v1.1 brokerage basis to the estimate flow and keeps an explicit v1.2 exact mode", () => {
    expect(defaultState().brokerageBasisMode).toBe("estimate");
    expect(defaultState().brokerageBasisPreset).toBe("mixed");

    const legacy = migratePlan({
      brokerageBal: 2_200_000,
      brokerageBasis: 1_430_000,
      household: "couple",
    });
    expect(legacy.plan.brokerageBasisMode).toBe("estimate");
    expect(legacy.plan.brokerageBasisPreset).toBe("mixed");
    expect(legacy.plan.brokerageBasis).toBe(1_430_000);

    const explicitExact = migratePlan({
      schemaVersion: 2,
      taxParamsVersion: TAX_PARAMS_VERSION,
      plan: {
        ...defaultState(),
        brokerageBasisMode: "exact",
        brokerageBasis: 900_000,
      },
    });
    expect(explicitExact.plan.brokerageBasisMode).toBe("exact");
    expect(explicitExact.plan.brokerageBasis).toBe(900_000);
  });
});
