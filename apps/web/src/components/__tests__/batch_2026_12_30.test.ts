import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  computeModel,
  defaultState,
  runScenario,
  sampleState,
  type PlanInput,
  type ScenarioRun,
} from "@fire/engine";
import { evaluatePlanStatus } from "../../utils/planStatus";
import { SocialSecurityCard } from "../SocialSecurityCard";
import { SocialSecurityBlock } from "../SocialSecurityBlock";
import { RelocationStatePicker } from "../RelocationStatePicker";
import { ScenarioTable } from "../ScenarioTable";
import { PlanReport } from "../PlanReport";
import { WhyAmountDrawer } from "../WhyAmountDrawer";
import { TopBar } from "../TopBar";
import { selectChartMilestones } from "../milestoneLayout";

function renderHtml(el: React.ReactElement): string {
  return renderToStaticMarkup(el).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

describe("Batch 2026-12-30 web UI, status chip & bug regressions", () => {
  it("Round 2 #11: evaluatePlanStatus handles On track, Off track, Watch (a)-(d), and multiple Watch", () => {
    const sampleModel = computeModel({ ...sampleState(new Date(2026, 0, 1)), strategy: "balanced" });
    const onTrack = evaluatePlanStatus(sampleModel.runs.stay_wa);
    expect(onTrack.status).toBe("on_track");
    expect(onTrack.statusLabel).toBe("On track");
    expect(onTrack.primary.text).toContain("covers all spending and taxes");

    // Off track takes precedence over Watch
    const baseRun = structuredClone(sampleModel.runs.stay_wa) as ScenarioRun;
    baseRun.schedule[2].unfundedTax = 5000;
    baseRun.schedule[1].earlyWithdrawalPenalty = 2000;
    const offTrack = evaluatePlanStatus(baseRun);
    expect(offTrack.status).toBe("off_track");
    expect(offTrack.primary.year).toBe(baseRun.schedule[2].year);

    // Watch (a) + (b) + (c) + (d) together -> ordered a, b, c, d with +3 more
    const multiRun = structuredClone(sampleModel.runs.stay_wa) as ScenarioRun;
    multiRun.schedule[0].earlyWithdrawalPenalty = 3000;
    multiRun.schedule[1].aliveA = true;
    multiRun.schedule[1].ageA = 55;
    multiRun.netWorth[1].taxable = 10000;
    multiRun.schedule[1].spendNeed = 100000;
    multiRun.schedule[1].cashInflows = 20000;
    multiRun.schedule[2].acaCliffLostCredit = 8000;
    for (const idx of [3, 4, 5]) {
      multiRun.netWorth[idx].total = 1000000;
      multiRun.schedule[idx].withdrawnFromPortfolio = 60000; // 6% > 5%
    }
    const multi = evaluatePlanStatus(multiRun);
    expect(multi.status).toBe("watch");
    expect(multi.primary.ruleId).toBe("watch_a_penalty");
    expect(multi.allReasons.map((r) => r.ruleId)).toEqual([
      "watch_a_penalty",
      "watch_b_low_liquid",
      "watch_c_aca_cliff",
      "watch_d_high_withdrawal",
    ]);
    expect(multi.extraCount).toBe(3);

    // Watch (d) does not divide by zero when netWorth.total === 0
    const zeroRun = structuredClone(sampleModel.runs.stay_wa) as ScenarioRun;
    zeroRun.netWorth[0].total = 0;
    zeroRun.schedule[0].withdrawnFromPortfolio = 1000;
    expect(evaluatePlanStatus(zeroRun).status).toBe("on_track");
  });

  it("BUG-001 + Watch (a): out-of-state property sale situs tax does not trigger Watch (a) and renders separately in WhyAmountDrawer", () => {
    const st: PlanInput = {
      ...{ ...defaultState(), planStartYear: 2026 },
      household: "single",
      filingStatus: "Single",
      birthYearA: 1957,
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
    const status = evaluatePlanStatus(run);
    expect(status.allReasons.some((r) => r.ruleId === "watch_a_penalty")).toBe(false);

    const row2028 = run.schedule.find((r) => r.year === 2028)!;
    const html = renderHtml(React.createElement(WhyAmountDrawer, { row: row2028, onClose: () => {} }));
    expect(html).toContain("Out-of-state property-sale state tax");
    expect(html).not.toContain("10% Early-Withdrawal Penalty");
  });

  it("BUG-004 & Round 1 #2: SocialSecurityCard spouse label and SocialSecurityBlock 3 choices", () => {
    const htmlA = renderHtml(
      React.createElement(SocialSecurityCard, {
        person: "A",
        household: "couple",
        annualFraBenefit: 36000,
        claimAge: 70,
        birthYear: 1964,
        context: "intake",
        onChange: () => {},
      })
    );
    const htmlB = renderHtml(
      React.createElement(SocialSecurityCard, {
        person: "B",
        household: "couple",
        annualFraBenefit: 28000,
        claimAge: 70,
        birthYear: 1966,
        context: "intake",
        onChange: () => {},
      })
    );
    expect(htmlA).toContain("Your own estimated benefit");
    expect(htmlB).toContain("Your spouse's estimated benefit");
    expect(htmlB).not.toContain("Your own estimated benefit");

    const blockHtml = renderHtml(
      React.createElement(SocialSecurityBlock, {
        plan: sampleState(new Date(2026, 0, 1)),
        context: "intake",
        onChange: () => {},
      })
    );
    expect(blockHtml).toContain("Enter my estimate");
    expect(blockHtml).toContain("I don't know yet");
    expect(blockHtml).toContain("I don't expect Social Security");
  });

  it("BUG-007: RelocationStatePicker has no Filter state input", () => {
    const model = computeModel(sampleState(new Date(2026, 0, 1)));
    const html = renderHtml(
      React.createElement(RelocationStatePicker, {
        value: ["NV"],
        moveYear: 2028,
        homeState: "WA",
        topStates: model.topRelocationStates,
        variant: "card",
        onChange: () => {},
      })
    );
    expect(html).not.toContain("Filter state");
    expect(html).toContain("All modeled states");
  });

  it("BUG-003 & Round 2 #3: ScenarioTable and StateComparisonTable match Future $ labels", () => {
    const futurePlan: PlanInput = { ...sampleState(new Date(2026, 0, 1)), displayReal: false };
    const model = computeModel(futurePlan);
    const html = renderHtml(
      React.createElement(ScenarioTable, {
        plan: futurePlan,
        model,
        onSelectScenario: () => {},
        onChangePlan: () => {},
        onChooseRelocation: () => {},
      })
    );
    expect(html).toContain("Lifetime tax (today's dollars)");
    expect(html).toContain("Tax savings (today's dollars)");
    expect(html).toContain("Net to heirs (future dollars)");
    expect(html).toContain("State income tax, lifetime (today's dollars)");
    expect(html).toContain("State estate tax (future dollars)");
    expect(html).toContain("Included");
    expect(html).toContain("Below Washington tax thresholds");
  });

  it("Round 2 #10 & #11: PlanReport renders Modeled health costs and status chip", () => {
    const plan = sampleState(new Date(2026, 0, 1));
    const model = computeModel(plan);
    const html = renderHtml(
      React.createElement(PlanReport, {
        plan,
        model,
        onChangePlan: () => {},
        onOpenIntakeStep: () => {},
        onInspectYear: () => {},
      })
    );
    expect(html).toContain("On track");
    expect(html).toContain("Modeled health costs:");
    expect(html).toContain("No premium was entered for health insurance before Medicare, so none is counted.");
    expect(html).toContain("Standard Medicare premiums (Part B and Part D) aren't included.");
    expect(html).not.toContain("(present value)");
  });

  it("Round 2 #5 & BUG-008: selectChartMilestones caps at 4 and handles spouse retirement", () => {
    const run = runScenario(
      { ...sampleState(new Date(2026, 0, 1)), birthYearA: 1964, retireAgeA: 62, birthYearB: 1966, retireAgeB: 63 },
      "stay_wa",
      "balanced",
      true
    );
    const picked = selectChartMilestones(run.netWorth, true, 62, 28, 25, 1042, 4);
    expect(picked.length).toBeLessThanOrEqual(4);
    expect(picked.some((m) => m.text.includes("Retire (You)"))).toBe(true);
    expect(run.netWorth.some((p) => p.milestones.includes("Retire (Spouse)"))).toBe(true);
  });

  it("Tagline & Round 1 #8: Lifetime Tax & Legacy Modeler everywhere, no PostFIRE home button in TopBar", () => {
    const topHtml = renderHtml(
      React.createElement(TopBar, {
        view: "dashboard",
        onSetView: () => {},
        intakeCompleted: true,
        displayReal: true,
        onToggleReal: () => {},
        onOpenRefine: () => {},
        onOpenVault: () => {},
        theme: "light",
        onToggleTheme: () => {},
        computing: false,
        vaultStatus: {
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: true,
          unreadable: false,
          supported: true,
          persisted: true,
          updatedAt: null,
        },
      })
    );
    expect(topHtml).toContain("Lifetime Tax & Legacy Modeler");
    expect(topHtml).not.toContain("Retirement Tax & Inheritance Planner");
    expect(topHtml).not.toContain("topbar-home-link");
    expect(topHtml).toContain("Settings and backup");

    const webRoot = resolve(__dirname, "../../..");
    for (const rel of ["index.html", "learn/index.html", "app/index.html"]) {
      const content = readFileSync(resolve(webRoot, rel), "utf8");
      expect(content).not.toContain("Retirement Tax & Inheritance Planner");
      expect(content).not.toContain("Retirement Tax &amp; Inheritance Planner");
      expect(content).toContain("Lifetime Tax &amp; Legacy Modeler");
    }
  });
});
