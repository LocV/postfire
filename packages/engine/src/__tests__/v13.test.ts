import { describe, expect, it } from "vitest";
import {
  blankState,
  calcAcaPtc,
  calcForm8606AnnualProRata,
  calcSelfEmploymentTax,
  calcSocialSecurityYear,
  calcStateIncomeTax,
  computeModel,
  defaultState,
  ENGINE_VERSION,
  getChangelogEntriesBetween,
  migratePlan,
  runScenario,
  sampleState,
  ssBenefitAtClaimAge,
  ssSpousalExcessAtClaimAge,
  TAX_PARAMS_VERSION,
} from "../index.js";

describe("FireCrew v1.3 Domain, Tax & Migration Tests (T1-T8 + Lock-Ins)", () => {
  it("T1: Social Security spousal excess + RIB-LIM 82.5% survivor floor", () => {
    // Couple born 1964/1966 (FRA = 67). piaA = $40k (claims 62), piaB = $12k (claims 67)
    const ownA = ssBenefitAtClaimAge(40000, 62, 67);
    expect(ownA).toBeCloseTo(28000, 2);

    const excessB = Math.max(0, 0.5 * 40000 - 12000);
    expect(excessB).toBe(8000);
    expect(ssSpousalExcessAtClaimAge(excessB, 67, 67)).toBeCloseTo(8000, 2);

    // Both alive and both claimed (ageA = 69, ageB = 67): A gets $28k, B gets $12k + $8k = $20k -> $48k
    const bothClaimed = calcSocialSecurityYear({
      isCouple: true,
      aliveA: true,
      aliveB: true,
      ageA: 69,
      ageB: 67,
      birthYearA: 1964,
      birthYearB: 1966,
      deathAgeA: 75,
      deathAgeB: 92,
      piaA: 40000,
      piaB: 12000,
      claimAgeA: 62,
      claimAgeB: 67,
      idx: 1,
    });
    expect(bothClaimed).toBeCloseTo(48000, 2);

    // A dies at 75; B is 73 (past FRA). RIB-LIM = 0.825 * 40000 = $33,000 > $28,000
    const survivorB = calcSocialSecurityYear({
      isCouple: true,
      aliveA: false,
      aliveB: true,
      ageA: 76,
      ageB: 74,
      birthYearA: 1964,
      birthYearB: 1966,
      deathAgeA: 75,
      deathAgeB: 92,
      piaA: 40000,
      piaB: 12000,
      claimAgeA: 62,
      claimAgeB: 67,
      idx: 1,
    });
    expect(survivorB).toBeCloseTo(33000, 2);
  });

  it("T2: PensionStream startAge, fixed nominal (no CPI), survivorPct & v1.2 migration parity", () => {
    const st = {
      ...blankState(new Date(2026, 0, 1)),
      household: "couple" as const,
      birthYearA: 1975,
      birthYearB: 1977,
      retireAgeA: 55,
      retireAgeB: 55,
      deathAgeA: 80,
      deathAgeB: 92,
      ssEnabled: false,
      cashBal: 500000,
      brokerageBal: 1000000,
      brokerageBasis: 1000000,
      personalSpending: 50000,
      pensions: [
        {
          id: "p1",
          owner: "A" as const,
          label: "Boeing Pension",
          annualAmount: 40000,
          startAge: 65, // 2040
          colaType: "none" as const,
          survivorPct: 50 as const,
        },
      ],
    };
    const run = runScenario(st, "baseline", "balanced", true);
    const y2039 = run.schedule.find((r) => r.year === 2039)!;
    const y2040 = run.schedule.find((r) => r.year === 2040)!;
    const y2055 = run.schedule.find((r) => r.year === 2055)!;
    const y2056 = run.schedule.find((r) => r.year === 2056)!;

    expect(y2039.cashInflows).toBe(0);
    expect(y2040.cashInflows).toBe(40000);
    expect(y2055.cashInflows).toBe(40000); // fixed nominal, no CPI growth
    expect(y2056.cashInflows).toBe(20000); // A dead, B gets 50%

    // v1.2 migration parity (including unclamped startAge < 40!)
    const legacyRaw = {
      ...defaultState(),
      birthYearA: 1995, // age 31 in 2026 (< 40!)
      pensionAnnual: 30000,
      pensions: undefined,
    };
    const mig = migratePlan(legacyRaw);
    expect(mig.plan.pensions?.length).toBe(1);
    expect(mig.plan.pensions![0].startAge).toBe(31); // unclamped!
    expect(mig.plan.pensions![0].colaType).toBe("inflation");
    expect(mig.plan.pensions![0].survivorPct).toBe(100);
    expect(mig.plan.migratedPensionNote).not.toContain("COLA");

    const rLegacy = runScenario({ ...defaultState(), pensionAnnual: 30000, pensions: undefined }, "baseline", "balanced", true);
    const migDefault = migratePlan({ ...defaultState(), pensionAnnual: 30000, pensions: undefined });
    const rMig = runScenario(migDefault.plan, "baseline", "balanced", true);
    expect(Math.abs(rMig.metrics.pvTotalTax - rLegacy.metrics.pvTotalTax)).toBeLessThanOrEqual(1);
    expect(Math.abs(rMig.metrics.netHeirs - rLegacy.metrics.netHeirs)).toBeLessThanOrEqual(1);
  });

  it("T3: ACA 2026 & 2027 PTC + 400% cliff + acaCliffGuard binary search", () => {
    // 2026: WA couple (size 2), 2025 FPL = $21,150, 400% = $84,600, SLCSP = $24,000
    const under = calcAcaPtc({
      acaMagi: 84599,
      stateCode: "WA",
      householdSize: 2,
      coverageYear: 2026,
      slcspAnnual: 24000,
      planPremiumAnnual: 24000,
    });
    expect(under.fpl400).toBe(84600);
    expect(under.overCliff).toBe(false);
    expect(under.ptc).toBeCloseTo(15573.94, 1);
    expect(under.netPremium).toBeCloseTo(8426.06, 1);

    const over = calcAcaPtc({
      acaMagi: 84601,
      stateCode: "WA",
      householdSize: 2,
      coverageYear: 2026,
      slcspAnnual: 24000,
      planPremiumAnnual: 24000,
    });
    expect(over.overCliff).toBe(true);
    expect(over.ptc).toBe(0);
    expect(over.netPremium).toBe(24000);
    expect(over.lostCreditAtCliff).toBeCloseTo(15573.84, 1);

    // 2027: 2026 FPL = $21,640, 400% = $86,560, 10.22%
    const y2027 = calcAcaPtc({
      acaMagi: 86560,
      stateCode: "WA",
      householdSize: 2,
      coverageYear: 2027,
      slcspAnnual: 24000 * 1.045,
      planPremiumAnnual: 24000 * 1.045,
    });
    expect(y2027.fpl400).toBe(86560);
    expect(y2027.ptc).toBeCloseTo(16233.57, 1);

    // acaCliffGuard active in scenario when either spouse < 65 on Marketplace
    const stAca = {
      ...blankState(new Date(2026, 0, 1)),
      household: "couple" as const,
      birthYearA: 1966, // age 60 in 2026
      birthYearB: 1968, // age 58 in 2026
      retireAgeA: 60,
      retireAgeB: 58,
      medicareAgeA: 65,
      medicareAgeB: 65,
      ssEnabled: false,
      preTaxA: 1000000,
      cashBal: 500000,
      personalSpending: 60000,
      otherIncome: 50000,
      preMedicareHealth: {
        enabled: true,
        coverageType: "aca_marketplace" as const,
        annualBenchmarkPremium: 24000,
        acaHouseholdSize: 2,
      },
      acaCliffGuard: true,
    };
    const runGuard = runScenario(
      stAca,
      "stay_wa",
      "balanced",
      true,
      { id: "test-24", rate: 0.24 }
    );
    const r2026 = runGuard.schedule[0];
    expect(r2026.acaMagi).toBeLessThanOrEqual(84599);
    expect(r2026.convTotal).toBeLessThanOrEqual(34599);
    expect(runGuard.acaCliff?.guardActive).toBe(true);
    expect(runGuard.acaCliff?.crossingYears.length).toBe(0);
    expect(Math.abs(r2026.cashflowGap)).toBeLessThanOrEqual(1);
  });

  it("T4: Per-person QCDs at age 70.5+ (above $0 RMD) & Form 8606 basis preservation (BUG-8606-1)", () => {
    const st = {
      ...blankState(new Date(2026, 0, 1)),
      household: "single" as const,
      filingStatus: "Single" as const,
      birthYearA: 1956, // age 70 in 2026; RMD age 73 -> rmd = $0 in 2026
      birthMonthA: 1,   // turns 70.5 in July 2026 -> eligible!
      retireAgeA: 65,
      ssEnabled: false,
      preTaxA: 500000,
      iraBasisA: 50000,
      cashBal: 500000,
      personalSpending: 40000,
      qcdAnnualA: 30000,
    };
    const run = runScenario(st, "baseline", "balanced", true);
    const r2026 = run.schedule[0];
    expect(r2026.rmd).toBe(0);
    expect(r2026.qcdTotal).toBe(30000);
    expect(r2026.agi).toBe(0); // QCD excluded from federal AGI & IRMAA & WA 2028

    // Cap test: $150k request capped at $111k in 2026 and $114k in 2027
    const runCap = runScenario({ ...st, qcdAnnualA: 150000 }, "baseline", "balanced", true);
    expect(runCap.schedule[0].qcdTotal).toBe(111000);
    expect(runCap.schedule[1].qcdTotal).toBe(114000);
  });

  it("T5: HSA contributions, CA non-conformity & non-spouse heir single-year tax", () => {
    const st = {
      ...blankState(new Date(2026, 0, 1)),
      household: "couple" as const,
      birthYearA: 1970, // age 56 in 2026
      birthYearB: 1972, // age 54 in 2026
      retireAgeA: 65,
      retireAgeB: 65,
      deathAgeA: 66,
      deathAgeB: 66,
      ssEnabled: false,
      preRetireWagesA: 150000,
      cashBal: 500000,
      personalSpending: 50000,
      hsa: {
        balanceA: 100000,
        balanceB: 0,
        annualContribA: 12000, // capped at $8,750 + $1,000 = $9,750
        annualContribB: 0,
        coverageType: "family" as const,
        useForMedicalInRetirement: false,
      },
      heirFedRate: 32,
      heirStateRate: 0,
    };
    const runWa = runScenario(st, "baseline", "balanced", true);
    // Federal AGI reduced by $9,750 (150,000 - 9,750 = 140,250)
    expect(runWa.schedule[0].agi).toBe(140250);
    expect(runWa.metrics.endHsa).toBeGreaterThan(100000);
    // Heir tax includes 32% of endHsa
    expect(runWa.metrics.heirTax).toBeGreaterThan(0);

    // CA non-conformity: adds back $9,750 contribution to CA taxable income
    const caNoAddback = calcStateIncomeTax("CA", 140250, 0, true, 2026, true, 1, { caHsaAddback: 0 });
    const caWithAddback = calcStateIncomeTax("CA", 140250, 0, true, 2026, true, 1, { caHsaAddback: 9750 });
    expect(caWithAddback.incTax).toBeGreaterThan(caNoAddback.incTax);
  });

  it("T6: One-time expense, Inherited Traditional IRA (10-year rule) & Self-Employment Bridge Income", () => {
    // SE tax unit check: $100k consulting, W-2 = $0 in 2026
    const se = calcSelfEmploymentTax({ seIncome: 100000, w2Wages: 0, year: 2026, isMFJ: true });
    expect(se.seTax).toBeCloseTo(14129.55, 2);
    expect(se.halfSeDeduction).toBeCloseTo(7064.775, 3);

    const st = {
      ...blankState(new Date(2026, 0, 1)),
      household: "single" as const,
      filingStatus: "Single" as const,
      birthYearA: 1976, // age 50 in 2026 (< 59.5 -> confirms 0% penalty on inherited IRA!)
      retireAgeA: 50,
      deathAgeA: 80,
      ssEnabled: false,
      cashBal: 500000,
      brokerageBal: 500000,
      brokerageBasis: 500000,
      personalSpending: 40000,
      oneTimeExpenses: [
        { id: "e1", label: "Remodel", year: 2030, amount: 100000, inflationAdjusted: false },
      ],
      expectedInheritances: [
        {
          id: "i1",
          label: "Dad IRA",
          year: 2028,
          amount: 200000,
          inflationAdjusted: false,
          type: "inherited_traditional_ira" as const,
          recipient: "A" as const,
          distributionStrategy: "even_10yr" as const,
        },
      ],
      bridgeIncomes: [
        {
          id: "b1",
          label: "Consulting",
          owner: "A" as const,
          annualAmount: 100000,
          startYear: 2026,
          endYear: 2028,
          inflationAdjusted: false,
          isSelfEmployment: true,
        },
      ],
    };
    const run = runScenario(st, "baseline", "balanced", true);
    const r2026 = run.schedule.find((r) => r.year === 2026)!;
    const r2029 = run.schedule.find((r) => r.year === 2029)!;
    const r2030 = run.schedule.find((r) => r.year === 2030)!;

    expect(r2026.seTax).toBe(14130);
    expect(r2026.agi).toBeCloseTo(92935, 0);
    expect(r2029.seTax).toBeUndefined();
    // Inherited IRA Yr 1 (2029): $200k * 1.06 / 10 = $21,200, 0% early withdrawal penalty
    expect(r2029.cashInflows).toBe(21200);
    expect(r2029.earlyWithdrawalPenalty).toBe(0);
    // One-time $100k in 2030
    expect(r2030.spendNeed).toBeGreaterThanOrEqual(100000 + 40000);
    // Cash-flow conservation across all years
    for (const row of run.schedule) {
      expect(Math.abs(row.cashflowGap)).toBeLessThanOrEqual(1);
    }
  });

  it("T7: Pre-retirement contributions & SECURE 2.0 §603 mandatory Roth catch-up (2026)", () => {
    const st = {
      ...blankState(new Date(2026, 0, 1)),
      household: "single" as const,
      filingStatus: "Single" as const,
      birthYearA: 1965, // age 61 in 2026 (super catch-up $11,250)
      retireAgeA: 62,   // works in 2026 only
      deathAgeA: 70,
      ssEnabled: false,
      preRetireWagesA: 200000, // prior-year wages ~195k > $150k threshold
      contribPreTaxA: 35750,   // $24,500 base + $11,250 super catch-up
      employerMatchA: 10000,
      cashBal: 500000,
      personalSpending: 50000,
    };
    const run = runScenario(st, "baseline", "balanced", true);
    const r2026 = run.schedule[0];
    // Base $24,500 reduces taxable wages to $175,500; $11,250 catch-up routed to Roth (does NOT reduce AGI)
    expect(r2026.agi).toBe(175500);
    // Start of 2027 (after 1 yr at 6%): tradA = ($24,500 + $10,000) * 1.06 = $36,570; rothA = $11,250 * 1.06 = $11,925
    const nw2027 = run.netWorth.find((n) => n.year === 2027)!;
    expect(nw2027.traditional).toBeCloseTo(36570, -1);
    expect(nw2027.roth).toBeCloseTo(11925, -1);
    expect(Math.abs(r2026.cashflowGap)).toBeLessThanOrEqual(1);
  });

  it("T8: Form 8606 year-end post-growth FMV denominator (BUG-8606-2 & BUG-8606-3)", () => {
    const res = calcForm8606AnnualProRata({
      basisStart: 20000,
      tradRemainingBeforeGrowth: 50000, // $100k - $50k converted
      totalNonQcdDistAndConv: 50000,
      ret: 0.06,
    });
    // Year-end remaining = $53,000; denom = $103,000; nontaxable = $9,708.74; taxable = $40,291.26
    expect(res.nontaxableAmount).toBeCloseTo(9708.74, 2);
    expect(res.taxableAmount).toBeCloseTo(40291.26, 2);
    expect(res.remainingBasis).toBeCloseTo(10291.26, 2);
  });

  it("Lock-Ins: versions, SS defaults, otherIncome un-migrated, inherited property wording, QCD 50/50", () => {
    expect(ENGINE_VERSION).toBe("1.4.0");
    expect(TAX_PARAMS_VERSION).toBe("2027.01.0");

    const changes = getChangelogEntriesBetween("2026.12.1", TAX_PARAMS_VERSION, ["US"]);
    expect(changes.relevant.length).toBe(2);

    // SS defaults
    expect(defaultState().ssEnabled).toBe(false);
    expect(blankState(new Date(2026, 0, 1)).ssEnabled).toBe(true);
    expect(blankState(new Date(2026, 0, 1)).ssBenefitA).toBe(0);
    expect(blankState(new Date(2026, 0, 1)).ssBenefitB).toBe(0);
    expect(sampleState(new Date(2026, 0, 1)).ssEnabled).toBe(true);
    expect(sampleState(new Date(2026, 0, 1)).ssBenefitA).toBe(42000);
    expect(sampleState(new Date(2026, 0, 1)).ssBenefitB).toBe(30000);

    // Legacy plan without ssEnabled stays false; otherIncome NOT migrated; qcdAnnual split 50/50
    const mig = migratePlan({
      household: "couple",
      otherIncome: 25000,
      qcdAnnual: 20000,
    });
    expect(mig.plan.ssEnabled).toBe(false);
    expect(mig.plan.otherIncome).toBe(25000);
    expect(mig.plan.bridgeIncomes).toEqual([]);
    expect(mig.plan.qcdAnnualA).toBe(10000);
    expect(mig.plan.qcdAnnualB).toBe(10000);

    // Inherited property Plan Report wording
    const model = computeModel({
      ...sampleState(new Date(2026, 0, 1)),
      expectedInheritances: [
        {
          id: "ip1",
          label: "Family Cabin",
          year: 2032,
          amount: 400000,
          type: "property",
          recipient: "A",
        },
      ],
    });
    const ev = model.report.oneTimeEvents?.find((e) => e.label === "Family Cabin");
    expect(ev?.treatment.toLowerCase()).toContain("treated as if sold and invested (stepped-up basis)");
  });
});
