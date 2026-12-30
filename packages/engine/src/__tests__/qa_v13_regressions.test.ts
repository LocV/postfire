import { describe, expect, it } from "vitest";
import {
  blankState,
  computeModel,
  runScenario,
  type PlanInput,
} from "../index.js";

function coupleBase(): PlanInput {
  return {
    ...blankState(new Date(2026, 0, 1)),
    household: "couple",
    filingStatus: "Married filing jointly",
    birthYearA: 1975,
    birthYearB: 1977,
    retireAgeA: 50,
    retireAgeB: 55,
    deathAgeA: 90,
    deathAgeB: 90,
    cashBal: 400000,
    brokerageBal: 600000,
    brokerageBasis: 400000,
    preTaxA: 800000,
    preTaxB: 400000,
    personalSpending: 80000,
    ssEnabled: true,
    ssBenefitA: 3900 * 12,
    ssBenefitB: 2400 * 12,
  };
}

describe("v1.3 QA regression fixes", () => {
  it("shows entered monthly pension amounts exactly, not rounded to thousands", () => {
    const st: PlanInput = {
      ...coupleBase(),
      pensions: [
        {
          id: "p1",
          label: "Pension",
          owner: "A",
          annualAmount: 2500 * 12,
          startAge: 60,
          colaType: "none",
          survivorPct: 50,
        },
        {
          id: "p2",
          label: "Spouse pension",
          owner: "B",
          annualAmount: 2480 * 12,
          startAge: 60,
          colaType: "none",
          survivorPct: 100,
        },
      ],
    };
    const notes = (computeModel(st).report.incomeAndHealthNotes ?? []).join("\n");
    expect(notes).toContain("$2,500/mo");
    expect(notes).toContain("$2,480/mo");
    expect(notes).not.toContain("$3k/mo");
    expect(notes).not.toContain("$2k/mo");
  });

  it("uses correct survivor grammar for you and your spouse", () => {
    const st: PlanInput = {
      ...coupleBase(),
      pensions: [
        {
          id: "p1",
          label: "Pension",
          owner: "A",
          annualAmount: 24000,
          startAge: 60,
          colaType: "none",
          survivorPct: 50,
        },
        {
          id: "p2",
          label: "Spouse pension",
          owner: "B",
          annualAmount: 12000,
          startAge: 60,
          colaType: "none",
          survivorPct: 100,
        },
      ],
    };
    const notes = (computeModel(st).report.incomeAndHealthNotes ?? []).join("\n");
    expect(notes).toContain("if you die first");
    expect(notes).toContain("if your spouse dies first");
    expect(notes).not.toContain("if you dies first");
  });

  it("lists bridge income and spouse QCD eligibility on the report checklist", () => {
    const st: PlanInput = {
      ...coupleBase(),
      qcdAnnualA: 5000,
      qcdAnnualB: 4000,
      bridgeIncomes: [
        {
          id: "b1",
          label: "Consulting",
          owner: "A",
          annualAmount: 20000,
          startYear: 2031,
          endYear: 2034,
          inflationAdjusted: false,
        },
      ],
    };
    const checklist = computeModel(st).report.checklist;
    const text = JSON.stringify(checklist);
    expect(text).toContain("Consulting");
    expect(checklist.some((item) => item.actions.some((a) => a.id.startsWith("qcd-b-")))).toBe(true);
  });

  it("ignores COBRA fields after switching coverage back to Marketplace", () => {
    const marketplace: PlanInput = {
      ...coupleBase(),
      preMedicareHealth: {
        enabled: true,
        coverageType: "aca_marketplace",
        annualBenchmarkPremium: 22000,
        annualPlanPremium: 22000,
        acaHouseholdSize: 2,
      },
      acaCliffGuard: true,
    };
    const toggled: PlanInput = {
      ...marketplace,
      preMedicareHealth: {
        ...marketplace.preMedicareHealth!,
        coverageType: "aca_marketplace",
        cobraMonths: 18,
        cobraAnnualPremium: 28000,
      },
    };
    expect(computeModel(toggled)).toEqual(computeModel(marketplace));
  });

  it("recomputes the same model when the plan object is unchanged, as when Refine opens and closes", () => {
    const st = coupleBase();
    const before = computeModel(st);
    const again = computeModel({ ...st });
    expect(again.activeRun.metrics).toEqual(before.activeRun.metrics);
    expect(again.summary).toEqual(before.summary);
  });

  it("does not double-count the 0.9% Additional Medicare Tax when both spouses have self-employment income", () => {
    const st: PlanInput = {
      ...blankState(new Date(2026, 0, 1)),
      household: "couple",
      filingStatus: "Married filing jointly",
      birthYearA: 1970,
      birthYearB: 1970,
      retireAgeA: 70,
      retireAgeB: 70,
      deathAgeA: 72,
      deathAgeB: 72,
      cashBal: 500000,
      personalSpending: 20000,
      ssEnabled: false,
      bridgeIncomes: [
        {
          id: "a",
          label: "A SE",
          owner: "A",
          annualAmount: 200000,
          startYear: 2026,
          endYear: 2026,
          inflationAdjusted: false,
          isSelfEmployment: true,
        },
        {
          id: "b",
          label: "B SE",
          owner: "B",
          annualAmount: 200000,
          startYear: 2026,
          endYear: 2026,
          inflationAdjusted: false,
          isSelfEmployment: true,
        },
      ],
    };
    const row = runScenario(st, "baseline", "balanced").schedule.find((r) => r.year === 2026)!;
    expect(row.seTax).toBe(57543);
  });

  it("distributes an already-inherited traditional IRA in the year it is entered", () => {
    const st: PlanInput = {
      ...blankState(new Date(2026, 0, 1)),
      household: "single",
      filingStatus: "Single",
      birthYearA: 1960,
      retireAgeA: 66,
      deathAgeA: 80,
      cashBal: 200000,
      personalSpending: 20000,
      ssEnabled: false,
      expectedInheritances: [
        {
          id: "i1",
          label: "Parent IRA",
          year: 2026,
          amount: 200000,
          type: "inherited_traditional_ira",
          recipient: "A",
          distributionStrategy: "even_10yr",
          inheritedIraOriginalDeathYear: 2022,
        },
      ],
    };
    const run = runScenario(st, "baseline", "balanced");
    const y2026 = run.schedule.find((r) => r.year === 2026)!;
    expect(y2026.cashInflows ?? 0).toBeGreaterThan(0);
  });

  it("includes HSA and inherited IRA balances in net worth", () => {
    const st: PlanInput = {
      ...blankState(new Date(2026, 0, 1)),
      household: "single",
      filingStatus: "Single",
      birthYearA: 1960,
      retireAgeA: 66,
      deathAgeA: 70,
      cashBal: 100000,
      personalSpending: 10000,
      ssEnabled: false,
      hsa: { balanceA: 50000, balanceB: 0, annualContribA: 0, annualContribB: 0, coverageType: "self", useForMedicalInRetirement: false },
      expectedInheritances: [
        {
          id: "i1",
          label: "Parent IRA",
          year: 2026,
          amount: 80000,
          type: "inherited_traditional_ira",
          recipient: "A",
          distributionStrategy: "even_10yr",
        },
      ],
    };
    const run = runScenario(st, "baseline", "balanced");
    for (const p of run.netWorth) {
      expect(Math.abs(p.total - (p.traditional + p.roth + p.taxable + (p.hsa ?? 0)))).toBeLessThanOrEqual(2);
      expect(Math.abs(p.totalWithHome - (p.total + p.homeEquity))).toBeLessThanOrEqual(2);
    }
    expect(run.netWorth[0].hsa ?? 0).toBeGreaterThan(0);
    const later = run.netWorth.find((p) => p.year === 2027)!;
    expect(later.traditional).toBeGreaterThan(0);
  });
});
