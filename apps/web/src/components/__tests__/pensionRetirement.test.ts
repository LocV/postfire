import { describe, expect, it } from "vitest";
import { blankState, type PensionStream, type PlanInput } from "@fire/engine";
import { applyPlanPatch, changePensionOwner, defaultPensionStartAge } from "../pensionOwner";

const pension = (id: string, patch: Partial<PensionStream> = {}): PensionStream => ({
  id,
  owner: "A",
  label: id,
  annualAmount: 24000,
  startAge: 58,
  startAgeTouched: false,
  colaType: "none",
  survivorPct: 50,
  ...patch,
});

const plan = (pensions: PensionStream[]): PlanInput => ({
  ...blankState(new Date(2026, 0, 1)),
  household: "couple",
  retireAgeA: 58,
  retireAgeB: 58,
  pensions,
});

describe("pension start ages after a retirement age change", () => {
  it("moves an untouched pension to the owner's new retirement age", () => {
    const next = applyPlanPatch(plan([pension("a")]), { retireAgeA: 60 });
    expect(next.pensions![0].startAge).toBe(60);
    expect(next.pensions![0].startAgeTouched).toBe(false);
  });

  it("keeps a pension whose start age the user set", () => {
    const touched = pension("touched", { startAgeTouched: true });
    const next = applyPlanPatch(plan([touched]), { retireAgeA: 60 });
    expect(next.pensions![0]).toBe(touched);
    expect(next.pensions![0].startAge).toBe(58);
  });

  it("does not affect the other spouse's pensions", () => {
    const a = pension("a");
    const b = pension("b", { owner: "B" });
    const initial = plan([a, b]);
    const nextA = applyPlanPatch(initial, { retireAgeA: 60 });
    expect(nextA.pensions![0].startAge).toBe(60);
    expect(nextA.pensions![1]).toBe(b);
    const nextB = applyPlanPatch(initial, { retireAgeB: 62 });
    expect(nextB.pensions![0]).toBe(a);
    expect(nextB.pensions![1].startAge).toBe(62);
  });

  it("uses the same limits as creating a pension and switching owners", () => {
    for (const age of [35, 60, 90]) {
      const expected = defaultPensionStartAge(age);
      const next = applyPlanPatch(plan([pension("a")]), { retireAgeA: age });
      expect(next.pensions![0].startAge).toBe(expected);
      expect(changePensionOwner(pension("b", { owner: "B" }), "A", age, 58).startAge).toBe(expected);
    }
    expect(defaultPensionStartAge(35)).toBe(40);
    expect(defaultPensionStartAge(90)).toBe(80);
  });
});
