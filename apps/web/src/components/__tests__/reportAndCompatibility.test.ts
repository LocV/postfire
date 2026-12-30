import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { computeModel, migratePlan, sampleState, UNMODELED_ITEMS, type PlanInput } from "@fire/engine";
import { PlanReport } from "../PlanReport";
import { ComplianceFooter } from "../ComplianceFooter";
import { importEncryptedBackup } from "../../storage/crypto";
import { legacyEncryptedBackup, legacySavedPlan } from "../../storage/__tests__/legacyV13Fixture";
import { resolveIntakeProgress } from "../../utils/intakeProgress";

const decode = (s: string) => s
  .replace(/&quot;/g, '"')
  .replace(/&#x27;/g, "'")
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&amp;/g, "&");

describe("Plan Report limitations", () => {
  it("renders all requested limitations under the report heading", () => {
    const plan = sampleState(new Date(2026, 0, 1));
    const html = renderToStaticMarkup(React.createElement(PlanReport, {
      plan,
      model: computeModel(plan),
      onChangePlan: () => {},
      onOpenIntakeStep: () => {},
    }));
    const section = html.match(/<section[^>]*data-testid="report-limitations"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(section).toBeDefined();
    expect(decode(section!)).toContain("<h2>What this plan doesn't model</h2>");
    const rendered = Array.from(section!.matchAll(/<li>([\s\S]*?)<\/li>/g), (m) => decode(m[1]));
    expect(rendered).toEqual([...UNMODELED_ITEMS]);
    const prefixes = [
      "Market ups and downs:",
      "Ways to withdraw from traditional retirement accounts before 59½",
      "Separate estimates for long-term care",
      "Itemized deductions,",
      "Future changes in tax law",
      "Income taxes for states outside the 14 supported states",
      "Keeping each person's 401(k)",
      "Selling investments to realize losses",
      "The special tax rules for workplace stock",
      "State estate or inheritance taxes outside Washington and Oregon",
      "The 3.8% investment income tax",
    ];
    prefixes.forEach((prefix, i) => expect(rendered[i].startsWith(prefix)).toBe(true));
    expect(rendered).toHaveLength(12);
    expect(rendered[11]).toContain("married filing separately");

    const footer = decode(renderToStaticMarkup(React.createElement(ComplianceFooter, {
      plan, model: computeModel(plan),
    })));
    for (const item of UNMODELED_ITEMS) expect(footer).toContain(item);
  });
});

describe("Compatibility with version 1.3.0", () => {
  function verify(raw: unknown) {
    const migrated = migratePlan(raw);
    expect(migrated.plan.planStartYear).toBe(2026);
    expect(migrated.plan.birthYearA).toBe(1964);
    expect(migrated.plan.birthYearB).toBe(1966);
    expect(migrated.plan.homeState).toBe("Washington");
    expect(migrated.plan.personalSpending).toBe(98765);
    expect(resolveIntakeProgress(migrated.plan).intakeComplete).toBe(true);
    const model = computeModel(migrated.plan);
    expect(model.activeRun.schedule[0].year).toBe(2026);
    expect(model.meta.engineVersion).toBe("1.4.0");
  }

  it("loads a saved plan from version 1.3.0", () => {
    verify(JSON.parse(JSON.stringify(legacySavedPlan)));
  });

  it("restores an encrypted backup from version 1.3.0", async () => {
    const restored = await importEncryptedBackup<{ plan: PlanInput }>(legacyEncryptedBackup, "legacy-test-passphrase");
    expect(restored.plan).toEqual(legacySavedPlan.plan);
    verify(restored);
  });
});
