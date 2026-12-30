import { describe, expect, it } from "vitest";
import { blankState, calcHeir10YearTax, runScenario, type PlanInput } from "../index.js";

const fixedDate = new Date(2026, 0, 1);

function fixture(start: number, overrides: Partial<PlanInput> = {}): PlanInput {
  const runBase: PlanInput = {
    ...blankState(fixedDate),
    planStartYear: start,
    household: "couple",
    filingStatus: "Married filing jointly",
    homeState: "CA",
    birthYearA: 1970,
    birthYearB: 1970,
    retireAgeA: 50,
    retireAgeB: 50,
    deathAgeA: 2030 - 1970,
    deathAgeB: 2030 - 1970,
    cashBal: 1000000,
    personalSpending: 0,
    displayReal: false,
    bridgeIncomes: [{
      id: "fixed", label: "Fixed", owner: "A", annualAmount: 100000,
      startYear: 2026, endYear: 2032, inflationAdjusted: false,
    }],
  };
  return { ...runBase, ...overrides };
}

const run = (p: PlanInput) => runScenario(p, "stay_wa", "balanced");

describe("Tax parameters follow the calendar year", () => {
  for (const homeState of ["CA", "OR", "AZ"]) {
    it(homeState + " tax for a calendar year is independent of the plan start year", () => {
      for (const annualAmount of [100000, 500000]) {
        const make = (start: number) => fixture(start, {
          homeState,
          bridgeIncomes: [{
            id: "fixed", label: "Fixed", owner: "A", annualAmount,
            startYear: 2026, endYear: 2032, inflationAdjusted: false,
          }],
        });
        const baseline = run(make(2026));
        for (const start of [2027, 2028, 2029]) {
          const later = run(make(start));
          for (const year of [2029, 2030]) {
            const expected = baseline.schedule.find((r) => r.year === year)!;
            const actual = later.schedule.find((r) => r.year === year)!;
            expect(expected.totalTax).toBeGreaterThan(0);
            expect(Math.abs(actual.agi - expected.agi)).toBeLessThanOrEqual(1);
            expect(Math.abs(actual.totalTax - expected.totalTax)).toBeLessThanOrEqual(1);
          }
        }
      }
    });
  }

  it("matches California tax in 2028 for plans starting in 2026, 2027, and 2028", () => {
    const taxes = [2026, 2027, 2028].map((start) =>
      run(fixture(start)).schedule.find((r) => r.year === 2028)!.totalTax
    );
    expect(Math.round(taxes[0])).toBe(9594);
    expect(taxes[1]).toBe(taxes[0]);
    expect(taxes[2]).toBe(taxes[0]);
  });

  it("indexes heir-tax brackets from the inheritance year regardless of plan start", () => {
    for (const deathYear of [2026, 2027, 2030]) {
      for (const start of [2026, 2027, 2028].filter((y) => y <= deathYear)) {
        const plan = fixture(start, {
          homeState: "NV",
          birthYearA: 1950,
          birthYearB: 1950,
          retireAgeA: 60,
          retireAgeB: 60,
          deathAgeA: deathYear - 1950,
          deathAgeB: deathYear - 1950,
          preTaxA: 3000000,
          heirFedRate: 22,
          heirStateRate: 0,
          beneficiaryCount: 1,
        });
        const result = run(plan);
        expect(result.secondDeathYear).toBe(deathYear);
        const expected = calcHeir10YearTax({
          endTrad: result.metrics.endTrad,
          endHsa: result.metrics.endHsa ?? 0,
          fedEstateNom: result.metrics.fedEstate,
          grossEstateNom: result.metrics.grossEstate,
          heirFedRatePct: 22,
          heirStateRatePct: 0,
          beneficiaryCount: 1,
          endIdx: Math.pow(1.025, deathYear - 2026 + 1),
        }).heirTaxNom;
        expect(expected).toBeGreaterThan(0);
        expect(Math.abs(result.metrics.heirTax - expected)).toBeLessThanOrEqual(2);
        if (start > 2026) {
          const startRelative = calcHeir10YearTax({
            endTrad: result.metrics.endTrad,
            fedEstateNom: result.metrics.fedEstate,
            grossEstateNom: result.metrics.grossEstate,
            heirFedRatePct: 22,
            heirStateRatePct: 0,
            beneficiaryCount: 1,
            endIdx: Math.pow(1.025, deathYear - start + 1),
          }).heirTaxNom;
          expect(Math.abs(result.metrics.heirTax - startRelative)).toBeGreaterThan(100);
        }
      }
    }
  });
});
