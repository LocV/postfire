import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  computeModel, getHsaLimits, migratePlan, newUserPlan, runScenario, sampleState,
  validateHousehold, type PlanInput,
} from "@fire/engine";
import { AutosaveController, type AutosaveState, type SaveIndicator } from "../../utils/autosave";
import { backupFilename } from "../../utils/backupName";
import { PlanYearContext } from "../../utils/planYearContext";
import { resolveIntakeProgress } from "../../utils/intakeProgress";
import { IntakeWizard } from "../IntakeWizard";
import { HsaCard } from "../HsaCard";
import { QcdCard } from "../QcdCard";
import { PropertyCard } from "../PropertyCard";
import { LocalEncryptedVault } from "../../storage/db";

const initial = (): AutosaveState => ({
  plan: newUserPlan(new Date(2026, 0, 1)),
  planDirty: false, intakeComplete: false, intakeStep: 1,
  supported: true, locked: false, unreadable: false,
  metrics: null, dismissed: [], preserveTaxParamsVersion: false,
});

function setup() {
  const save = vi.fn(async (_plan: PlanInput) => "saved-at");
  const statuses: SaveIndicator[] = [];
  const controller = new AutosaveController(() => ({ saveLatestPlan: save }), {
    onStatus: (s) => statuses.push(s),
  });
  controller.reset(initial());
  return { controller, save, statuses };
}
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("immediate encrypted autosave controller", () => {
  it("starts saving a committed edit without waiting for a timer", async () => {
    const { controller, save, statuses } = setup();
    const plan = { ...controller.state!.plan, birthYearA: 1970 };
    controller.change({ plan, planDirty: true });
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].birthYearA).toBe(1970);
    controller.handleBlur();
    expect(save).toHaveBeenCalledTimes(1);
    await tick();
    expect(statuses).toEqual(["idle", "saving", "saved"]);
  });

  it("does not save untouched plans, samples, or locked or unreadable vaults", () => {
    const { controller, save } = setup();
    controller.change({ intakeStep: 1 });
    controller.change({ plan: sampleState(new Date(2026, 0, 1)), planDirty: true });
    controller.reset(initial());
    controller.change({ planDirty: true, locked: true });
    controller.reset({ ...initial(), unreadable: true });
    controller.change({ planDirty: true });
    controller.flushAll();
    expect(save).not.toHaveBeenCalled();
  });

  it("retries failed saves when the page is hidden or leaves, and removes listeners", async () => {
    const { controller, save, statuses } = setup();
    const win = new EventTarget();
    const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
    const stop = controller.listen(win as unknown as Window, doc as unknown as Document);

    save.mockRejectedValueOnce(new Error("unavailable"));
    controller.change({ planDirty: true, intakeStep: 2 });
    await tick();
    expect(statuses.at(-1)).toBe("error");

    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(save).toHaveBeenCalledTimes(2);
    await tick();

    save.mockResolvedValueOnce(null as unknown as string);
    controller.change({ intakeStep: 3 });
    await tick();
    win.dispatchEvent(new Event("pagehide"));
    expect(save).toHaveBeenCalledTimes(4);
    await tick();

    save.mockRejectedValueOnce(new Error("unavailable"));
    controller.change({ intakeStep: 1 });
    await tick();
    stop();
    win.dispatchEvent(new Event("pagehide"));
    expect(save).toHaveBeenCalledTimes(5);
  });

  it("coalesces queued saves and preserves ordering across a direct restore", async () => {
    const vault = new LocalEncryptedVault();
    const writes: number[] = [];
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const internal = vault as unknown as {
      writePlan: (plan: PlanInput) => Promise<string | null>;
    };
    internal.writePlan = async (plan) => {
      writes.push(plan.cashBal);
      if (writes.length === 1) await gate;
      return String(plan.cashBal);
    };
    const base = sampleState(new Date(2026, 0, 1));
    const at = (cashBal: number) => ({ ...base, cashBal });
    const a = vault.saveLatestPlan(at(1));
    const b = vault.saveLatestPlan(at(2));
    const c = vault.saveLatestPlan(at(3));
    const d = vault.savePlan(at(4));
    const e = vault.saveLatestPlan(at(5));
    release();
    expect(await Promise.all([a, b, c, d, e])).toEqual(["1", "3", "3", "4", "5"]);
    expect(writes).toEqual([1, 3, 4, 5]);

    const f = vault.saveLatestPlan(at(6));
    vault.cancelPendingAutosaves();
    await f;
  });
});

describe("new plan household information", () => {
  const noop = () => {};
  const render = (plan: PlanInput) => renderToStaticMarkup(React.createElement(IntakeWizard, {
    plan, step: 1, hasExistingPlan: false, onStepChange: noop, onChange: noop,
    onComplete: noop, onBackToDashboard: noop, onTrySample: noop,
  }));

  it("starts with empty birth years and no selected state", () => {
    const plan = newUserPlan(new Date(2028, 0, 1));
    expect(plan.birthYearA).toBeNull();
    expect(plan.birthYearB).toBeNull();
    expect(plan.homeState).toBe("");
    expect(plan.moveYear).toBe(2030);
    expect(Object.keys(validateHousehold(plan))).toEqual(["household", "birthYearA", "homeState", "retireAgeA", "ssClaimAgeA"]);
    const couplePlan: PlanInput = {
      ...plan, household: "couple", filingStatus: "Married filing jointly",
      retireAgeA: 64, retireAgeB: 63, ssClaimAgeA: 67, ssClaimAgeB: 68,
    };
    expect(Object.keys(validateHousehold(couplePlan))).toEqual(["birthYearA", "birthYearB", "homeState"]);
    expect(() => computeModel(couplePlan)).toThrow();
    const html = render(plan);
    expect(html).toContain("Choose…");
    expect(html).not.toContain('value="1964"');
    expect(html).not.toContain('value="1966"');
    const restored = migratePlan(JSON.parse(JSON.stringify({ ...plan, intakeComplete: true, intakeStep: 3 }))).plan;
    expect(restored.birthYearA).toBeNull();
    expect(restored.homeState).toBe("");
    expect(resolveIntakeProgress(restored)).toEqual({ intakeComplete: false, intakeStep: 1 });
  });

  it("refuses to calculate an incomplete plan and keeps the sample values", () => {
    const plan = newUserPlan(new Date(2026, 0, 1));
    expect(() => computeModel(plan)).toThrow();
    expect(() => runScenario(plan, "baseline", "balanced")).toThrow();
    expect(validateHousehold({ ...plan, household: "single", filingStatus: "Single", birthYearA: 1970, retireAgeA: 65, ssClaimAgeA: 67, homeState: "Oregon" })).toEqual({});
    const sample = sampleState(new Date(2026, 0, 1));
    expect(validateHousehold(sample)).toEqual({});
    expect(render(sample)).toContain('value="1964"');
  });
});

describe("input cards use the plan start year", () => {
  it("shows HSA and QCD limits for the selected year", () => {
    const plan = { ...sampleState(new Date(2027, 0, 1)), qcdAnnualA: 113000 };
    const hsa = renderToStaticMarkup(React.createElement(PlanYearContext.Provider, { value: 2027 },
      React.createElement(HsaCard, {
        hsa: undefined, household: "couple", birthYearA: 1964, birthYearB: 1966,
        activeState: "Washington", context: "intake", onChange: () => {}, onRemove: () => {},
      })));
    expect(hsa).toContain("2027 limits: $4,500 self-only, $9,000 family");
    expect(getHsaLimits(2027).self).toBe(4500);
    const qcd = renderToStaticMarkup(React.createElement(QcdCard, {
      plan, context: "intake", onChange: () => {}, onRemove: () => {},
    }));
    expect(qcd).toContain("2027 limit: $114,000");
    expect(qcd).not.toContain("above the 2027");
  });

  it("calculates the property card mortgage from the plan start year", () => {
    const property = {
      ...sampleState(new Date(2026, 0, 1)).properties![0],
      mortgageBalance: 400000, annualMortgagePayment: 30000, mortgagePayoffYear: 2045,
    };
    const render = (year: number) => renderToStaticMarkup(React.createElement(PlanYearContext.Provider, { value: year },
      React.createElement(PropertyCard, {
        property, index: 0, canRemove: true, hasOtherPrimary: false,
        filingStatus: "Married filing jointly", onChange: () => {}, onRemove: () => {},
      })));
    expect(render(2026)).toContain("over 19 yrs");
    expect(render(2028)).toContain("over 17 yrs");
  });

  it("uses the local calendar date for backup filenames", () => {
    expect(backupFilename(new Date(2026, 11, 29, 23, 30))).toBe("postfire-plan-2026-12-29.fire-backup");
    expect(backupFilename(new Date(2027, 0, 1, 0, 5))).toBe("postfire-plan-2027-01-01.fire-backup");
  });
});
