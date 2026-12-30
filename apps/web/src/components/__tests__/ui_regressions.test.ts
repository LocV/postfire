import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blankState, migratePlan, sampleState, type NetWorthPoint, type PensionStream } from "@fire/engine";
import { changePensionOwner } from "../pensionOwner";
import { isValidRetirementAge, validateInteger } from "../numberInputLogic";
import { AgeInput } from "../NumberInput";
import { canOpenView, resolveIntakeProgress } from "../../utils/intakeProgress";
import { layoutMilestones } from "../milestoneLayout";
import { displayTinyAmount } from "../InheritanceWaterfall";

const pension: PensionStream = {
  id: "p1",
  owner: "A",
  label: "Pension",
  annualAmount: 24000,
  startAge: 60,
  colaType: "none",
  survivorPct: 50,
};

describe("pension owner changes", () => {
  it("preserves a user-entered start age when switching owners and reloading", () => {
    const entered = { ...pension, startAgeTouched: true };
    const b = changePensionOwner(entered, "B", 60, 55);
    expect(b.owner).toBe("B");
    expect(b.startAge).toBe(60);
    const loaded = migratePlan({ ...blankState(new Date(2026, 0, 1)), household: "couple", pensions: [b] }).plan.pensions![0];
    expect(loaded.startAgeTouched).toBe(true);
    expect(changePensionOwner(loaded, "A", 60, 55).startAge).toBe(60);
  });

  it("applies the new owner's default only to an untouched start age", () => {
    const b = changePensionOwner({ ...pension, startAgeTouched: false }, "B", 60, 55);
    expect(b.startAge).toBe(55);
    expect(changePensionOwner(b, "A", 60, 55).startAge).toBe(60);
  });

  it("preserves custom start ages in legacy pensions", () => {
    expect(changePensionOwner({ ...pension, startAge: 67 }, "B", 60, 55).startAge).toBe(67);
    expect(changePensionOwner(pension, "B", 60, 55).startAge).toBe(55);
  });
});

describe("integer and age input validation", () => {
  it("accepts whole numbers within the range", () => {
    expect(validateInteger("55", 18, 100, "age")).toEqual({ value: 55, error: null });
    expect(validateInteger("0", 0, 18)).toEqual({ value: 0, error: null });
    expect(isValidRetirementAge(18)).toBe(true);
    expect(isValidRetirementAge(100)).toBe(true);
  });

  it("rejects empty, out-of-range, and non-integer values", () => {
    for (const raw of ["", "6255", "6055", "6", "101", "-20", "55.5", "abc"]) {
      const result = validateInteger(raw, 18, 100, "age");
      expect(result.value).toBeNull();
      expect(result.error).toContain("18 to 100");
    }
    expect(validateInteger("71", 62, 70, "age").error).not.toBeNull();
  });

  it("renders an inline error for an invalid saved age", () => {
    const html = renderToStaticMarkup(
      React.createElement(AgeInput, { id: "age", value: 6255, min: 18, max: 100, onCommit: () => {} })
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain("Enter an age from 18 to 100");
  });
});

describe("saved intake progress", () => {
  it("restores an incomplete plan on its current step and blocks later views", () => {
    const saved = { ...blankState(new Date(2026, 0, 1)), personalSpending: 50000, intakeComplete: false, intakeStep: 2 as const };
    const loaded = migratePlan({
      schemaVersion: 2,
      taxParamsVersion: saved.taxParamsVersion,
      savedAt: "2026-12-28T00:00:00.000Z",
      plan: saved,
      lastComputedMetrics: null,
      dismissedNoticeVersions: [],
    }).plan;
    const progress = resolveIntakeProgress(loaded);
    expect(progress).toEqual({ intakeComplete: false, intakeStep: 2 });
    expect(canOpenView("intake", progress.intakeComplete)).toBe(true);
    expect(canOpenView("dashboard", progress.intakeComplete)).toBe(false);
    expect(canOpenView("report", progress.intakeComplete)).toBe(false);
  });

  it("restores completed plans and supports legacy saved plans", () => {
    expect(resolveIntakeProgress({ ...blankState(new Date(2026, 0, 1)), intakeComplete: true, intakeStep: 3 }).intakeComplete).toBe(true);
    expect(resolveIntakeProgress(migratePlan(sampleState(new Date(2026, 0, 1))).plan).intakeComplete).toBe(true);
    expect(resolveIntakeProgress(migratePlan({ ...blankState(new Date(2026, 0, 1)), personalSpending: 60000 }).plan).intakeComplete).toBe(true);
    expect(resolveIntakeProgress(migratePlan(blankState(new Date(2026, 0, 1))).plan)).toEqual({ intakeComplete: false, intakeStep: 1 });
  });
});

describe("chart milestone layout", () => {
  it("adds rows when several milestones occur in nearby years", () => {
    const points = [
      ["Retire", "Inheritance (Property)", "One-time expense"],
      ["WA 9.9%", "Inherited Traditional IRA", "New roof", "Med A"],
    ].map((milestones, i) => ({ year: 2027 + i, milestones }) as NetWorthPoint);
    const labels = layoutMilestones(points, 62, 22, 19);
    expect(labels).toHaveLength(7);
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        if (labels[i].row === labels[j].row) {
          const a = labels[i], b = labels[j];
          const minDistance = (a.text.length + b.text.length) * 3;
          expect(Math.abs(a.x - b.x)).toBeGreaterThan(minDistance);
        }
      }
    }
  });
});

describe("tiny heirs' tax display", () => {
  it("rounds amounts below 500 to zero", () => {
    expect(displayTinyAmount(48)).toBe(0);
    expect(displayTinyAmount(-48)).toBe(0);
    expect(displayTinyAmount(499)).toBe(0);
    expect(displayTinyAmount(500)).toBe(500);
    expect(displayTinyAmount(60971)).toBe(60971);
  });
});
