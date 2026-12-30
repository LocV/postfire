import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeModel, hasRequiredHousehold, migratePlan, newUserPlan, planForEngine,
  runScenario, sampleState, validateHousehold, type PlanInput,
} from "@fire/engine";
import { IntakeWizard } from "../IntakeWizard";
import { resolveIntakeProgress } from "../../utils/intakeProgress";
import { importEncryptedBackup } from "../../storage/crypto";
import { legacyEncryptedBackup, legacySavedPlan } from "../../storage/__tests__/legacyV13Fixture";
import { validateInteger } from "../numberInputLogic";

const hooks = vi.hoisted(() => ({ active: false, index: 0, slots: [] as unknown[] }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useState = (initial: unknown) => {
    if (!hooks.active) return actual.useState(initial);
    const i = hooks.index++;
    if (!(i in hooks.slots)) hooks.slots[i] = typeof initial === "function" ? (initial as () => unknown)() : initial;
    return [hooks.slots[i], (next: unknown) => {
      hooks.slots[i] = typeof next === "function" ? (next as (v: unknown) => unknown)(hooks.slots[i]) : next;
    }];
  };
  const useRef = (initial: unknown) => {
    if (!hooks.active) return actual.useRef(initial);
    const i = hooks.index++;
    if (!(i in hooks.slots)) hooks.slots[i] = { current: initial };
    return hooks.slots[i];
  };
  const useCallback = (fn: unknown, deps: unknown[]) =>
    hooks.active ? fn : actual.useCallback(fn as () => unknown, deps);
  const useEffect = (fn: () => void, deps?: unknown[]) => {
    if (!hooks.active) return actual.useEffect(fn, deps);
  };
  return { ...actual, default: { ...actual, useState, useRef, useCallback, useEffect }, useState, useRef, useCallback, useEffect };
});

const now = () => new Date(2026, 0, 1);
const noop = () => {};
const fresh = () => newUserPlan(now());
const couple = (): PlanInput => ({
  ...fresh(), household: "couple", filingStatus: "Married filing jointly",
  birthYearA: 1965, birthYearB: 1967, retireAgeA: 64, retireAgeB: 63,
  ssClaimAgeA: 67, ssClaimAgeB: 68, homeState: "Washington",
  preTaxA: 900000, cashBal: 150000, personalSpending: 80000,
});
const single = (): PlanInput => ({
  ...fresh(), household: "single", filingStatus: "Single",
  birthYearA: 1965, retireAgeA: 64, ssClaimAgeA: 67, homeState: "Washington",
  preTaxA: 900000, cashBal: 150000, personalSpending: 80000,
});
const props = (plan: PlanInput, step: 1 | 2 | 3 = 1) => ({
  plan, step, hasExistingPlan: false, onStepChange: noop, onChange: noop,
  onComplete: noop, onBackToDashboard: noop, onTrySample: noop,
});
const render = (plan: PlanInput, step: 1 | 2 | 3 = 1) =>
  renderToStaticMarkup(React.createElement(IntakeWizard, props(plan, step)))
    .replace(/&#x27;/g, "'").replace(/&quot;/g, '"');
const tag = (html: string, id: string) => html.match(new RegExp("<(?:input|select)\\b[^>]*\\bid=\"" + id + "\"[^>]*>"))?.[0] ?? "";

type NodeProps = {
  children?: React.ReactNode;
  [key: string]: unknown;
};
type Element = React.ReactElement<NodeProps>;

function elements(node: unknown, out: Element[] = []): Element[] {
  if (Array.isArray(node)) node.forEach((n) => elements(n, out));
  else if (React.isValidElement<NodeProps>(node)) {
    out.push(node);
    elements(node.props.children, out);
  }
  return out;
}

/** Call the wizard's handlers directly; browser checks cover the same flow end to end. */
function harness(initial: PlanInput, initialStep: 1 | 2 | 3 = 1) {
  let plan = initial;
  let step = initialStep;
  const onComplete = vi.fn();
  const onStepChange = vi.fn((next: 1 | 2 | 3) => { step = next; });
  hooks.slots = [];
  vi.stubGlobal("window", { setTimeout: () => 0 });
  function tree() {
    hooks.active = true;
    hooks.index = 0;
    try {
      return elements(IntakeWizard({
        ...props(plan, step),
        onStepChange,
        onComplete,
        onChange: (patch) => { plan = { ...plan, ...patch }; },
      }));
    } finally {
      hooks.active = false;
    }
  }
  function get(id: string) {
    const found = tree().find((e) => e.props.id === id || e.props["data-testid"] === id);
    if (!found) throw new Error("Missing element " + id);
    return found.props;
  }
  function click(id: string) {
    const p = get(id);
    expect(p.disabled).not.toBe(true);
    (p.onClick as () => void)();
  }
  function text(node: unknown): string {
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (Array.isArray(node)) return node.map(text).join(" ");
    if (React.isValidElement<NodeProps>(node)) return text(node.props.children);
    return "";
  }
  return {
    get, click, onComplete, onStepChange,
    plan: () => plan,
    step: () => step,
    text: () => text(tree()[0]),
    errors: () => tree().map((e) => e.props.requiredError).filter(Boolean),
  };
}

afterEach(() => {
  hooks.active = false;
  vi.unstubAllGlobals();
});

describe("explicit choices for a new plan", () => {
  it("starts with no household, retirement ages, or claiming ages and blocks Next until filled", () => {
    const plan = fresh();
    expect(plan.household).toBeNull();
    expect(plan.filingStatus).toBe("");
    expect([plan.retireAgeA, plan.retireAgeB, plan.ssClaimAgeA, plan.ssClaimAgeB]).toEqual([null, null, null, null]);
    expect([plan.deathAgeA, plan.deathAgeB, plan.medicareAgeA, plan.medicareAgeB]).toEqual([92, 94, 65, 65]);

    const html = render(plan);
    expect(html).toContain("Who is this plan for?");
    expect(html).toContain("Just me");
    expect(html).toContain("Me and my spouse");
    expect(html).not.toContain('id="household-type" checked');
    expect(html).not.toContain("Married filing separately");
    expect(tag(html, "retire-age-a")).toContain('value=""');
    expect(html).toContain("Plan to age");
    expect(tag(html, "intake-plan-to-a")).toContain('value="92"');

    const h = harness(plan);
    h.click("step-1-next");
    expect(h.onStepChange).not.toHaveBeenCalled();
    expect(h.text()).toContain("Choose Just me or Me and my spouse.");
    expect(h.text()).toContain("Enter your birth year.");
    expect(h.text()).toContain("Choose the state where you live.");
    expect(h.errors()).toContain("Enter your retirement age.");

    const set = (id: string, handler: string, arg: unknown) =>
      (h.get(id)[handler] as (a: unknown) => void)(arg);
    set("household-type-couple", "onChange", { target: { value: "couple" } });
    expect(h.plan().filingStatus).toBe("Married filing jointly");
    expect(tag(render(h.plan()), "intake-plan-to-b")).toContain('value="94"');
    set("birth-year-a", "onCommit", 1965);
    set("home-state", "onChange", { target: { value: "Washington" } });
    set("birth-year-b", "onCommit", 1967);
    h.click("step-1-next");
    expect(h.step()).toBe(1);
    set("retire-age-a", "onCommit", 64);
    h.click("step-1-next");
    expect(h.step()).toBe(1);
    expect(h.errors()).toContain("Enter your spouse's retirement age.");
    set("retire-age-b", "onCommit", 63);
    h.click("step-1-next");
    expect(h.step()).toBe(2);
    h.click("step-2-next");
    expect(h.step()).toBe(3);

    const review = render({ ...h.plan(), personalSpending: 80000 }, 3);
    expect(review).toContain("These are starting assumptions; adjust if you like.");
    expect(review.match(/Choose the age when you'll claim Social Security\./g)).toHaveLength(2);

    const complete = harness({ ...h.plan(), personalSpending: 80000 }, 3);
    complete.click("finish-intake-btn");
    expect(complete.onComplete).not.toHaveBeenCalled();
    const claims = () => {
      // The wizard passes inline claiming-age errors to the Social Security section.
      hooks.active = true;
      hooks.index = 0;
      try {
        const section = elements(IntakeWizard({
          ...props(complete.plan(), 3),
        })).find((e) => "claimErrors" in e.props);
        return section?.props.claimErrors;
      } finally {
        hooks.active = false;
      }
    };
    expect(claims()).toEqual({
      A: "Choose when you will claim Social Security.",
      B: "Choose when your spouse will claim Social Security.",
    });
  });

  it("requires claiming ages only when Social Security is included", () => {
    for (const field of ["household", "retireAgeA", "retireAgeB", "ssClaimAgeA", "ssClaimAgeB"] as const) {
      const incomplete = { ...couple(), [field]: null } as unknown as PlanInput;
      expect(hasRequiredHousehold(incomplete)).toBe(false);
      expect(() => computeModel(incomplete)).toThrow();
      expect(() => runScenario(incomplete, "baseline", "balanced")).toThrow();
    }
    const noSs = { ...couple(), ssEnabled: false, ssClaimAgeA: null, ssClaimAgeB: null } as unknown as PlanInput;
    expect(validateHousehold(noSs)).toEqual({});
    const h = harness(noSs, 3);
    h.click("finish-intake-btn");
    expect(h.onComplete).toHaveBeenCalledTimes(1);
    const filled = harness(couple(), 3);
    filled.click("finish-intake-btn");
    expect(filled.onComplete).toHaveBeenCalledTimes(1);
    expect(validateInteger("61", 62, 70, "age").error).not.toBeNull();
    expect(validateInteger("71", 62, 70, "age").error).not.toBeNull();
    expect(validateInteger("65.5", 62, 70, "age").error).not.toBeNull();
    expect(validateInteger("65", 62, 70, "age").value).toBe(65);
  });

  it("hides spouse fields for Single and removes spouse values before calculation", () => {
    const h = harness(couple());
    expect(render(h.plan())).toContain('id="birth-year-b"');
    (h.get("household-type").onChange as (e: unknown) => void)({ target: { value: "single" } });
    expect(h.plan().household).toBe("single");
    expect(h.plan().filingStatus).toBe("Single");

    const plan: PlanInput = {
      ...h.plan(),
      preTaxB: 800000,
      preRetireWagesB: 60000,
      ssBenefitB: 30000,
      hsa: { balanceA: 10000, balanceB: 20000, annualContribA: 1000, annualContribB: 2000, coverageType: "self", useForMedicalInRetirement: true },
      pensions: [{ id: "p", owner: "B", label: "Spouse pension", annualAmount: 10000, startAge: 65, colaType: "none", survivorPct: 0 }],
    };
    const saved = structuredClone(plan);
    for (const step of [1, 2, 3] as const) {
      const html = render({ ...plan, intakeAdded: { hsa: true, iraBasis: true, contributions: true } }, step);
      for (const id of ["birth-year-b", "retire-age-b", "intake-plan-to-b", "pretax-b", "wages-b"]) {
        expect(html).not.toContain('id="' + id + '"');
      }
      expect(html).not.toContain('data-testid="ss-card-b"');
    }
    const engine = planForEngine(plan) as unknown as Record<string, unknown>;
    expect(Object.keys(engine).filter((k) => /[a-z]B$/.test(k))).toEqual([]);
    expect(engine.hsa).not.toHaveProperty("balanceB");
    expect(engine.hsa).not.toHaveProperty("annualContribB");
    expect(engine.pensions).toEqual([]);
    const model = computeModel(plan);
    expect(model).toEqual(computeModel({
      ...single(),
      hsa: { ...plan.hsa!, balanceB: 0, annualContribB: 0 },
    }));
    const bad: string[] = [];
    const walk = (v: unknown, path: string) => {
      if (typeof v === "number" && !Number.isFinite(v)) bad.push(path);
      else if (v && typeof v === "object") for (const [k, child] of Object.entries(v)) walk(child, path + "." + k);
    };
    walk(model, "model");
    expect(bad).toEqual([]);
    expect(plan).toEqual(saved);
  });

  it("keeps all sample values", () => {
    const sample = sampleState(now());
    expect(sample).toMatchObject({
      isSample: true, household: "couple", filingStatus: "Married filing jointly",
      birthYearA: 1964, birthYearB: 1966, retireAgeA: 62, retireAgeB: 60,
      ssEnabled: true, ssClaimAgeA: 70, ssClaimAgeB: 70,
      deathAgeA: 92, deathAgeB: 94, medicareAgeA: 65, medicareAgeB: 65,
      homeState: "Washington", personalSpending: 144000,
    });
    expect(sample.newPlanChoices).toBeUndefined();
    expect(planForEngine(sample)).toBe(sample);
    expect(validateHousehold(sample)).toEqual({});
    const html = render(sample);
    expect(tag(html, "retire-age-a")).toContain('value="62"');
    expect(tag(html, "retire-age-b")).toContain('value="60"');
  });

  it("loads legacy saved plans and encrypted v1.3 backups unchanged", async () => {
    const backup = await importEncryptedBackup<{ plan: PlanInput }>(legacyEncryptedBackup, "legacy-test-passphrase");
    const older: Record<string, unknown> = structuredClone(legacySavedPlan.plan);
    delete older.planStartYear;
    const earlier = {
      ...newUserPlan(now()), household: "single", filingStatus: "Single",
      birthYearA: 1971, retireAgeA: 62, retireAgeB: 60, ssClaimAgeA: 70, ssClaimAgeB: 70,
      homeState: "Oregon", personalSpending: 60000, intakeComplete: true,
    };
    delete earlier.newPlanChoices;

    for (const raw of [legacySavedPlan, backup, older, earlier]) {
      const before = structuredClone(raw);
      const loaded = migratePlan(raw).plan;
      const original = ("plan" in raw ? raw.plan : raw) as Record<string, unknown>;
      for (const key of ["household", "filingStatus", "birthYearA", "birthYearB", "retireAgeA", "retireAgeB",
        "ssClaimAgeA", "ssClaimAgeB", "deathAgeA", "deathAgeB", "medicareAgeA", "medicareAgeB"]) {
        expect(loaded[key as keyof PlanInput]).toEqual(original[key]);
      }
      expect(loaded.newPlanChoices).toBeUndefined();
      expect(loaded.planStartYear).toBe(2026);
      expect(planForEngine(loaded)).toBe(loaded);
      expect(resolveIntakeProgress(loaded).intakeComplete).toBe(true);
      expect(render(loaded)).toContain('value="' + String(original.retireAgeA) + '"');
      expect(raw).toEqual(before);
    }
  });

  it("resumes saved drafts without filling empty choices", () => {
    const restore = (p: PlanInput) => migratePlan(JSON.parse(JSON.stringify(p))).plan;
    const first = restore({ ...single(), household: null as unknown as PlanInput["household"], intakeComplete: false, intakeStep: 1 });
    expect(first.household).toBeNull();
    expect(resolveIntakeProgress(first)).toEqual({ intakeComplete: false, intakeStep: 1 });

    const third = restore({
      ...single(), ssClaimAgeA: null as unknown as number, intakeComplete: false, intakeStep: 3,
    });
    expect(third.ssClaimAgeA).toBeNull();
    expect(third.household).toBe("single");
    expect(resolveIntakeProgress(third)).toEqual({ intakeComplete: false, intakeStep: 3 });
    expect(hasRequiredHousehold(third)).toBe(false);

    const second = restore({ ...third, intakeStep: 2 });
    expect(resolveIntakeProgress(second)).toEqual({ intakeComplete: false, intakeStep: 2 });
  });
  it("blocks Continue and shows one range error for an invalid birth-year edit", () => {
    const h = harness(couple());
    const update = h.get("birth-year-a").onInvalidDraft as (invalid: boolean) => void;
    update(true);
    h.click("step-1-next");
    expect(h.step()).toBe(1);
    expect(h.onStepChange).not.toHaveBeenCalled();
    const message = "Enter a birth year between 1920 and 2026.";
    const text = h.text();
    expect(text.split(message).length - 1).toBe(2); // inline error and summary link
    expect(text).not.toContain("Enter your birth year.");
    expect(h.get("birth-year-a").describedBy).toBe("birth-year-a-error");
    update(false);
    h.click("step-1-next");
    expect(h.step()).toBe(2);
  });

});
