import { describe, expect, it } from "vitest";
import { calcFedOrdTax, calcLtcgTax } from "../taxCalc.js";
import { LTCG_THRESHOLDS_2026, LTCG_THRESHOLDS_2027, STD_DEDUCTION_2026, STD_DEDUCTION_2027 } from "../taxParams.js";
import { migratePlan, sampleState } from "../scenario.js";
import { stateHohDisclosures } from "../filingDisclosures.js";

const tax = (income: number, year: number) => calcFedOrdTax(income, false, 1, "hoh", year);

describe("head of household IRS tables", () => {
  it("uses the 2027 brackets from Rev. Proc. 2026-35 at $300,000", () => {
    // $58,480 + 35% of ($300,000 - $264,550)
    expect(tax(300000, 2027).tax).toBeCloseTo(70887.5, 6);
    expect(tax(208300, 2027).tax).toBeCloseTo(40480, 6);
    expect(tax(264550, 2027).tax).toBeCloseTo(58480, 6);
    expect(tax(661350, 2027).tax).toBeCloseTo(197360, 6);
  });

  it("uses the 2026 breakpoints from Rev. Proc. 2025-32", () => {
    expect(tax(201750, 2026).tax).toBeCloseTo(39207, 6);
    expect(tax(201775, 2026)).toMatchObject({ rate: 0.32 });
    expect(tax(201775, 2026).tax).toBeCloseTo(39215, 6);
    expect(tax(256200, 2026).tax).toBeCloseTo(56631, 6);
    expect(tax(256225, 2026)).toMatchObject({ rate: 0.35 });
    expect(tax(256225, 2026).tax).toBeCloseTo(56639.75, 6);
  });

  it("uses the IRS standard deductions and capital gains breakpoints", () => {
    expect([STD_DEDUCTION_2026.hoh, STD_DEDUCTION_2027.hoh]).toEqual([24150, 24925]);
    for (const [year, zero, fifteen] of [[2026, 66200, 579600], [2027, 68350, 598400]]) {
      const t = year === 2026 ? LTCG_THRESHOLDS_2026.hoh : LTCG_THRESHOLDS_2027.hoh;
      expect(t).toEqual({ zeroTop: zero, fifteenTop: fifteen });
      expect(calcLtcgTax(2000, zero - 1000, false, 1, "hoh", year)).toBeCloseTo(150, 6);
      expect(calcLtcgTax(2000, fifteen - 1000, false, 1, "hoh", year)).toBeCloseTo(350, 6);
    }
  });

  it("discloses single state rates for the home state and relocation destinations", () => {
    const base = { ...sampleState(new Date(2026, 0, 1)), household: "single" as const, filingStatus: "Head of household" as const };
    expect(stateHohDisclosures({ ...base, homeState: "California", scenario: "baseline" }))
      .toEqual(["State tax uses single rates for head of household in California."]);
    expect(stateHohDisclosures({ ...base, homeState: "Washington", scenario: "relocate", destStates: ["OR", "CO"] }))
      .toEqual([
        "State tax uses single rates for head of household in Oregon.",
        "State tax uses single rates for head of household in Colorado.",
      ]);
    expect(stateHohDisclosures({ ...base, filingStatus: "Single", homeState: "California" })).toEqual([]);
  });

  it("loads a qualifying surviving spouse plan as Single without changing the input", () => {
    const raw = { ...sampleState(new Date(2026, 0, 1)), isSample: false, household: "single" as const, filingStatus: "Qualifying surviving spouse" as const };
    const loaded = migratePlan(raw).plan;
    expect(loaded.filingStatus).toBe("Single");
    expect(loaded.qssNormalizedToSingle).toBe(true);
    expect(raw.filingStatus).toBe("Qualifying surviving spouse");
  });
});
