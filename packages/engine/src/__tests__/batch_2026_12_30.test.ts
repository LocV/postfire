import { describe, expect, it } from "vitest";
import {
  computeModel,
  defaultState,
  newUserPlan,
  runScenario,
  sampleState,
  validateHousehold,
  type PlanInput,
} from "../index.js";

describe("Batch 2026-12-30 engine regressions & exports", () => {
  it("BUG-001: out-of-state property sale situs tax is not labeled as early-withdrawal penalty", () => {
    const st: PlanInput = {
      ...{ ...defaultState(), planStartYear: 2026 },
      household: "single",
      filingStatus: "Single",
      birthYearA: 1957, // age 71 in 2028
      retireAgeA: 65,
      deathAgeA: 85,
      homeState: "OR",
      destStates: ["NV"],
      moveYear: 2028,
      scenario: "relocate",
      preTaxA: 800000,
      preTaxB: 0,
      brokerageBal: 400000,
      brokerageBasis: 250000,
      cashBal: 200000,
      personalSpending: 70000,
      properties: [
        {
          id: "or-home",
          name: "Oregon Home",
          type: "primary_residence",
          isRealEstate: true,
          state: "OR",
          currentValue: 1000000,
          costBasis: 300000,
          basisMode: "exact",
          basisIsEstimated: false,
          appreciationRate: 0,
          ownership: "spouseA",
          mortgageBalance: 0,
          annualMortgagePayment: 0,
          mortgagePayoffYear: 2026,
          sellingCostPct: 0.06,
          plannedSaleYear: 2028,
        },
      ],
    };
    const run = runScenario(st, "relocate", "balanced", true);
    const row2028 = run.schedule.find((r) => r.year === 2028);
    expect(row2028).toBeDefined();
    expect(row2028!.ageA).toBe(71);
    expect(row2028!.earlyWithdrawalPenalty).toBe(0);
    expect(row2028!.propSaleExtraSitusTax).toBeGreaterThan(0);
    expect(run.metrics.realStateTax).toBeGreaterThan(0);
  });

  it("BUG-005: lifetime tax uses 2.5% inflation regardless of legacy discountRate", () => {
    const legacy4 = computeModel({ ...sampleState(new Date(2026, 0, 1)), discountRate: 0.04, strategy: "balanced" });
    const at25 = computeModel({ ...sampleState(new Date(2026, 0, 1)), discountRate: 0.025, strategy: "balanced" });
    const at8 = computeModel({ ...sampleState(new Date(2026, 0, 1)), discountRate: 0.08, strategy: "balanced" });

    expect(legacy4.runs.stay_wa.metrics.realTotalTax).toBe(at25.runs.stay_wa.metrics.realTotalTax);
    expect(legacy4.runs.stay_wa.metrics.pvTotalTax).toBe(legacy4.runs.stay_wa.metrics.realTotalTax);
    expect(at8.runs.stay_wa.metrics.realTotalTax).toBe(at25.runs.stay_wa.metrics.realTotalTax);

    // Sample household at 2.5%: Balanced vs Max Inheritance are distinct, Max Tax Savings ~$1.05M
    const maxTax = computeModel({ ...sampleState(new Date(2026, 0, 1)), strategy: "tax_savings" });
    const maxTaxSavings = maxTax.summary.stay_wa.savingsVsBase;
    expect(maxTaxSavings).toBeGreaterThan(950000);
    expect(maxTaxSavings).toBeLessThan(1150000);
    expect(legacy4.summary.stay_wa.savingsVsBase).toBeGreaterThan(600000);
    expect(legacy4.summary.stay_wa.heirsDeltaVsBase).toBeGreaterThan(1000000);
  });

  it("Round 2 #3: realStateTax and realPreMoveStateTax export cleanly for stay and relocation states", () => {
    const model = computeModel({ ...sampleState(new Date(2026, 0, 1)), strategy: "balanced" });
    // Stay in WA for sample is below WA 9.9% and CG thresholds -> $0
    expect(model.runs.stay_wa.metrics.realStateTax).toBe(0);
    expect(model.runs.stay_wa.metrics.realPreMoveStateTax).toBe(0);

    const nv = model.topRelocationStates.find((s) => s.code === "NV")!;
    const or = model.topRelocationStates.find((s) => s.code === "OR")!;
    const az = model.topRelocationStates.find((s) => s.code === "AZ")!;
    expect(nv.realStateTax).toBe(0);
    expect(nv.realPreMoveStateTax).toBe(0);
    expect(nv.stateEstate).toBeGreaterThan(200000); // WA property kept
    expect(nv.waSitusEstateTax).toBe(nv.stateEstate);

    expect(or.realStateTax).toBeGreaterThan(200000);
    expect(or.stateEstate).toBeGreaterThan(1000000);
    expect(az.realStateTax).toBeGreaterThan(80000);
  });

  it("Round 2 #10: netHealthPrem exports every year including employer and COBRA years", () => {
    const employerPlan: PlanInput = {
      ...sampleState(new Date(2026, 0, 1)),
      preMedicareHealth: {
        enabled: true,
        coverageType: "employer_or_spouse",
        annualBenchmarkPremium: 18000,
        annualPlanPremium: 18000,
      },
    };
    const empRun = runScenario(employerPlan, "stay_wa", "balanced", true);
    const emp2026 = empRun.schedule.find((r) => r.year === 2026)!;
    expect(emp2026.acaNetPremium).toBeUndefined();
    expect(emp2026.netHealthPrem).toBe(18000);

    const cobraPlan: PlanInput = {
      ...sampleState(new Date(2026, 0, 1)),
      preMedicareHealth: {
        enabled: true,
        coverageType: "cobra",
        annualBenchmarkPremium: 18000,
        cobraAnnualPremium: 18000,
        cobraMonths: 18,
      },
    };
    const cobraRun = runScenario(cobraPlan, "stay_wa", "balanced", true);
    const cobra2026 = cobraRun.schedule.find((r) => r.year === 2026)!;
    expect(cobra2026.netHealthPrem).toBeGreaterThan(0);
  });

  it("BUG-008: spouse retirement year is emitted as a milestone", () => {
    const sameYear = runScenario({ ...sampleState(new Date(2026, 0, 1)), birthYearA: 1964, retireAgeA: 62, birthYearB: 1966, retireAgeB: 60 }, "stay_wa", "balanced", true);
    expect(sameYear.schedule.find((r) => r.year === 2026)!.milestones).toContain("Retire (both)");

    const diffYear = runScenario({ ...sampleState(new Date(2026, 0, 1)), birthYearA: 1964, retireAgeA: 62, birthYearB: 1966, retireAgeB: 63 }, "stay_wa", "balanced", true);
    expect(diffYear.schedule.find((r) => r.year === 2026)!.milestones).toContain("Retire (You)");
    expect(diffYear.schedule.find((r) => r.year === 2029)!.milestones).toContain("Retire (Spouse)");

    const single = runScenario({ ...sampleState(new Date(2026, 0, 1)), household: "single", filingStatus: "Single", birthYearA: 1964, retireAgeA: 62 }, "stay_wa", "balanced", true);
    expect(single.schedule.find((r) => r.year === 2026)!.milestones).toContain("Retire");
  });

  it("Round 2 #9: one-time non-inflating expense $102,500 one year out is $100,000 in today's dollars", () => {
    const st: PlanInput = {
      ...sampleState(new Date(2026, 0, 1)),
      planStartYear: 2026,
      oneTimeExpenses: [
        { id: "e1", label: "Roof", year: 2027, amount: 102500, inflationAdjusted: false },
      ],
    };
    const model = computeModel(st);
    const ev = model.report.oneTimeEvents.find((e) => e.label === "Roof")!;
    expect(ev.amountToday).toBe(100000);
    expect(ev.kind).toBe("expense");
  });

  it("BUG-002 / Round 1 #2: ssMode unknown and none do not require claiming ages", () => {
    const base = {
      ...newUserPlan(),
      household: "couple" as const,
      filingStatus: "Married filing jointly" as const,
      birthYearA: 1964,
      birthYearB: 1966,
      retireAgeA: 62,
      retireAgeB: 60,
      homeState: "WA",
    };
    expect(validateHousehold({ ...base, ssEnabled: false, ssMode: "unknown" })).toEqual({});
    expect(validateHousehold({ ...base, ssEnabled: false, ssMode: "none" })).toEqual({});
    expect(validateHousehold({ ...base, ssEnabled: true, ssMode: "estimate" }).ssClaimAgeA).toBeDefined();
  });
});
