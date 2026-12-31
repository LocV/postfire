import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { computeModel, sampleState, type PlanInput } from "@fire/engine";
import { CliffWarningStrip } from "../CliffWarningStrip";
import { nextInfoPopoverOpen } from "../InfoPopover";
import { PlanReport } from "../PlanReport";
import { StateComparisonTable } from "../StateComparisonTable";
import { selectChartMilestones } from "../milestoneLayout";
import { fmtCompact } from "../../utils/format";

function renderHtml(el: React.ReactElement): string {
  return renderToStaticMarkup(el).replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
}

const sample = () => ({ ...sampleState(new Date(2026, 0, 1)), strategy: "balanced" as const });

function oregonPropertyPlan(): PlanInput {
  const base = sample();
  return {
    ...base,
    properties: [
      ...(base.properties ?? []),
      {
        id: "or-cabin",
        name: "Oregon Property",
        type: "primary_residence",
        isRealEstate: true,
        state: "OR",
        currentValue: 1800000,
        costBasis: 900000,
        basisMode: "exact",
        basisIsEstimated: false,
        appreciationRate: 0.03,
        ownership: "joint",
        mortgageBalance: 0,
        annualMortgagePayment: 0,
        mortgagePayoffYear: 2026,
        sellingCostPct: 0.06,
      },
    ],
  } as PlanInput;
}

describe("Review fixes 2026-12-30", () => {
  it("Item 1: Medicare surcharge alert is one computed line with a details link, no 'Keep me under'", () => {
    const plan = sample();
    const model = computeModel(plan);
    const n = model.activeRun.schedule.filter((r) => r.irmaaCaused > 0).length;
    expect(n).toBeGreaterThan(1);
    const html = renderHtml(
      React.createElement(CliffWarningStrip, { plan, run: model.activeRun, acaCliff: model.acaCliff, onChange: () => {} })
    );
    expect(html).toContain(n + " years cross a Medicare surcharge tier.");
    expect(html).toContain("See years ›");
    expect(html).not.toContain("Keep me under");
    expect(html).not.toContain("projected year");
    expect(html).not.toContain("cliff-drawer"); // drawer closed until "See years" is chosen

    const onPlan = { ...plan, irmaaGuard: true };
    const onModel = computeModel(onPlan);
    const onHtml = renderHtml(
      React.createElement(CliffWarningStrip, { plan: onPlan, run: onModel.activeRun, acaCliff: onModel.acaCliff, onChange: () => {} })
    );
    expect(onHtml).toContain("Medicare surcharge limit on.");
    expect(onHtml).toContain("See details ›");
  });

  it("Item 3: first click/tap or keyboard focus opens a help tooltip; a second activation closes it", () => {
    // Pointer: focus opens, the click that follows keeps it open, the next click closes.
    let open = nextInfoPopoverOpen(false, "focus");
    expect(open).toBe(true);
    open = nextInfoPopoverOpen(open, "pointer-open-click");
    expect(open).toBe(true);
    open = nextInfoPopoverOpen(open, "activate");
    expect(open).toBe(false);
    // Keyboard: focus opens, Enter/Space closes.
    open = nextInfoPopoverOpen(false, "focus");
    expect(open).toBe(true);
    expect(nextInfoPopoverOpen(open, "activate")).toBe(false);
  });

  it("Item 4: 'I don't know yet' report copy differs from 'I don't expect Social Security'", () => {
    const unknown: PlanInput = { ...sample(), isSample: false, ssEnabled: false, ssMode: "unknown" };
    const none: PlanInput = { ...sample(), isSample: false, ssEnabled: false, ssMode: "none" };
    const render = (plan: PlanInput) =>
      renderHtml(
        React.createElement(PlanReport, {
          plan,
          model: computeModel(plan),
          onChangePlan: () => {},
          onOpenIntakeStep: () => {},
        })
      );
    const u = render(unknown);
    const nn = render(none);
    expect(u).toContain("Social Security isn't counted in this plan.");
    expect(u).not.toContain("as you chose");
    expect(u).toContain("Estimate missing");
    expect(nn).toContain("as you chose");
    expect(nn).not.toContain("Social Security isn't counted in this plan.");
  });

  it("Item 5 / BUG-010: State comparison headline uses the selected state's displayed row", () => {
    const plan: PlanInput = { ...sample(), destStates: ["NV"], scenario: "relocate" };
    const model = computeModel(plan);
    const nv = model.report.relocation.selected.find((s) => s.code === "NV")!;
    const html = renderHtml(React.createElement(StateComparisonTable, { plan, model, mode: "dashboard" }));
    expect(html).toContain(
      "moving to Nevada could leave your heirs about " + fmtCompact(Math.abs(nv.deltaVsStay)) + " more than staying in Washington."
    );
    const fast = model.topRelocationStates.find((s) => s.code === "NV")!;
    if (fmtCompact(fast.deltaVsStay) !== fmtCompact(nv.deltaVsStay)) {
      expect(html).not.toContain("about " + fmtCompact(fast.deltaVsStay) + " more");
    }
  });

  it("Item 8: dashboard state table shows stay + selected + top 3 only", () => {
    const plan: PlanInput = { ...sample(), destStates: ["NV"] };
    const model = computeModel(plan);
    const html = renderHtml(React.createElement(StateComparisonTable, { plan, model, mode: "dashboard" }));
    const body = html.slice(html.indexOf("<tbody"));
    const rows = (body.match(/<tr/g) ?? []).length;
    const expected = new Set(["NV", ...model.topRelocationStates.slice(0, 3).map((s) => s.code)]).size;
    expect(rows).toBe(1 + expected);
  });

  it("BUG-011: relocation row splits Washington and Oregon estate tax", () => {
    const plan: PlanInput = { ...oregonPropertyPlan(), destStates: ["NV"], scenario: "relocate" };
    const model = computeModel(plan);
    const nv = model.topRelocationStates.find((s) => s.code === "NV")!;
    expect(nv.orSitusEstateTax).toBeGreaterThan(0);
    expect(nv.waSitusEstateTax).toBeGreaterThan(0);
    expect(nv.waSitusEstateTax + nv.orSitusEstateTax).toBe(nv.stateEstate);
    const html = renderHtml(React.createElement(StateComparisonTable, { plan, model, mode: "report" }));
    expect(html).toContain("Washington tax on property kept there");
    expect(html).toContain("Oregon estate tax on property kept there");
    expect(html).toContain(fmtCompact(nv.orSitusEstateTax) + " Oregon estate tax");
  });

  it("Item 7: relocation chart keeps Medicare ahead of RMD", () => {
    const plan: PlanInput = { ...sample(), destStates: ["NV"], scenario: "relocate", moveYear: 2028 };
    const model = computeModel(plan);
    const nw = model.activeRun.netWorth;
    const n = nw.length;
    const W = 1120, padL = 62, plotW = W - padL - 16, stepX = plotW / n, barW = Math.max(4, stepX - 3);
    const labels = selectChartMilestones(nw, plan.household === "couple", padL, stepX, barW, plotW, 4).map((m) => m.text);
    expect(labels).toContain("Medicare (You)");
    expect(labels).not.toContain("RMD (You)");
    expect(labels).toContain("Move");
  });
});
