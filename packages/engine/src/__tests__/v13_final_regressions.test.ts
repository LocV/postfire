import { describe, expect, it } from "vitest";
import { calcHeir10YearTax, computeModel, sampleState, type PlanInput, type PensionStream } from "../index.js";

describe("v1.3 final report and heirs' tax fixes", () => {
  const base = (): PlanInput => ({ ...sampleState(new Date(2026, 0, 1)), isSample: false });

  it("states the inherited IRA deadline once for annual required withdrawals", () => {
    const st: PlanInput = {
      ...base(),
      expectedInheritances: [{
        id: "i1",
        label: "Inherited Traditional IRA",
        year: 2028,
        amount: 100000,
        type: "inherited_traditional_ira",
        recipient: "A",
        distributionStrategy: "rmd_then_year10",
      }],
    };
    const events = computeModel(st).report.oneTimeEvents ?? [];
    expect(events[0].treatment).toBe("Annual required withdrawals are taxable; must be emptied by Dec 31, 2038.");
  });

  it("describes a fixed pension in natural language", () => {
    const st: PlanInput = {
      ...base(),
      pensions: [{
        id: "p1", label: "Pension", owner: "A", annualAmount: 24000,
        startAge: 65, colaType: "none", survivorPct: 50,
      }],
    };
    const notes = (computeModel(st).report.incomeAndHealthNotes ?? []).join(" ");
    expect(notes).toContain("and stays the same each year, with no cost-of-living increases");
    expect(notes).not.toContain("(in the year it starts)");
  });

  it("uses plain English for Washington capital gains tax", () => {
    const report = JSON.stringify(computeModel(base()).report);
    expect(report).toContain("Washington capital gains tax");
    expect(report).not.toContain("RCW 82.87.050");
    expect(report).not.toMatch(/\bLTCG\b/);
  });

  it("never calculates negative heirs' tax from a negative leftover balance", () => {
    const params = {
      fedEstateNom: 0, grossEstateNom: 100000, heirFedRatePct: 32,
      heirStateRatePct: 0, beneficiaryCount: 2, endIdx: 1,
    };
    expect(calcHeir10YearTax({ ...params, endTrad: 150 }).heirTaxNom).toBeCloseTo(48);
    expect(calcHeir10YearTax({ ...params, endTrad: -1500, endHsa: 100, heirStateRatePct: 5 }).heirTaxNom).toBeCloseTo(37);
    expect(calcHeir10YearTax({ ...params, endTrad: -1500 }).heirTaxNom).toBe(0);
  });
  it("writes pension sentences for each owner, survivor option, and cost-of-living type", () => {
    const pension = (patch: Partial<PensionStream> = {}): PensionStream => ({
      id: "p1", label: "Pension", owner: "A", annualAmount: 24000,
      startAge: 60, colaType: "none", survivorPct: 50, ...patch,
    });
    const note = (patch: Partial<PensionStream> = {}, household: "couple" | "single" = "couple") => {
      const st: PlanInput = {
        ...base(),
        household,
        filingStatus: household === "couple" ? "Married filing jointly" : "Single",
        birthYearA: 1975,
        birthYearB: 1977,
        pensions: [pension(patch)],
      };
      return (computeModel(st).report.incomeAndHealthNotes ?? []).find((n) => n.includes(" pension of ")) ?? "";
    };

    expect(note()).toBe(
      "Your pension of $2,000/mo ($24,000/yr) starts at age 60 (2035) and stays the same each year, with no cost-of-living increases. Your spouse keeps 50% if you die first."
    );
    expect(note({ owner: "B", annualAmount: 2480 * 12, survivorPct: 75 })).toBe(
      "Your spouse's pension of $2,480/mo ($29,760/yr) starts at age 60 (2037) and stays the same each year, with no cost-of-living increases. You keep 75% if your spouse dies first."
    );
    expect(note({ survivorPct: 0 })).not.toContain("keeps");
    expect(note({ owner: "B", survivorPct: 0 })).not.toContain("keep");
    expect(note({}, "single")).toBe(
      "Your pension of $2,000/mo ($24,000/yr) starts at age 60 (2035) and stays the same each year, with no cost-of-living increases."
    );
    expect(note({ survivorPct: null })).toContain(
      "Your spouse keeps 50% if you die first (assumed, because none was chosen)."
    );
    const inflation = note({ colaType: "inflation" });
    expect(inflation).toContain("and rises with inflation (the amount is in today's dollars).");
    expect(inflation).not.toContain("stays the same");
    const fixed = note({ colaType: "fixed", customColaRate: 0.025 });
    expect(fixed).toContain("and rises 2.5% each year after it starts.");
    expect(fixed).not.toContain("stays the same");
  });

});
