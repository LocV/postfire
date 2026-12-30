import { buildMortgageSchedule, mortgageBalanceAtStartOfYear } from "./mortgage.js";
import { stateNameFromCode } from "./presets.js";
import { resolvePlanStartYear, resolveProperties, runScenario } from "./scenario.js";
import { calcPropertySaleGainCharacter, calcWaStateReet } from "./taxCalc.js";
import type {
  CandidatePolicy,
  PlanInput,
  PropertyAsset,
  PropertyTimingResult,
  PropertyTimingYearPoint,
  ScenarioId,
  ScenarioRun,
  StrategyId,
} from "./types.js";

function fmtUsd(n: number): string {
  const abs = Math.abs(Math.round(n));
  if (abs >= 1_000_000) return "$" + (abs / 1_000_000).toFixed(2) + "M";
  if (abs >= 1_000) return "$" + Math.round(abs / 1_000).toLocaleString("en-US") + "k";
  return "$" + abs.toLocaleString("en-US");
}

function fmtExactUsd(n: number): string {
  return "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
}

function candidateSaleYears(
  st: PlanInput,
  activeRun: ScenarioRun,
  prop: PropertyAsset
): number[] {
  const startYear = resolvePlanStartYear(st);
  const years = new Set<number>();
  const maxY = Math.max(startYear, activeRun.secondDeathYear - 1);
  const add = (y: number | null | undefined) => {
    if (y != null && y >= startYear && y <= maxY) years.add(Math.round(y));
  };

  // John §1.3 mandatory candidate years
  add(startYear);
  add(startYear + 1);
  add(st.moveYear);
  add(st.birthYearA + st.retireAgeA);
  add(activeRun.firstDeathYear + 1);
  add(prop.plannedSaleYear);

  // Year after last large conversion
  const convRows = activeRun.schedule.filter((r) => r.convTotal >= 25000);
  if (convRows.length > 0) {
    add(convRows[convRows.length - 1].year + 1);
  }

  // Sample across the horizon every 3 years for broad coverage
  for (let y = startYear + 2; y <= maxY; y += 3) {
    add(y);
  }
  add(maxY);

  return Array.from(years).sort((a, b) => a - b);
}

export function evaluatePropertyTimings(params: {
  st: PlanInput;
  scenarioId: ScenarioId;
  strategyId: StrategyId;
  policy?: CandidatePolicy;
  activeRun: ScenarioRun;
  destStateOverride?: string;
}): PropertyTimingResult[] {
  const { st, scenarioId, strategyId, policy, activeRun, destStateOverride } = params;
  const props = resolveProperties(st);
  if (props.length === 0) return [];

  const startYear = resolvePlanStartYear(st);
  const isCouple = st.household === "couple";
  const inf = 0.025;

  return props.map((prop) => {
    const sched = buildMortgageSchedule(
      prop.mortgageBalance,
      prop.annualMortgagePayment,
      prop.mortgagePayoffYear,
      startYear
    );
    const holdRun = runScenario(st, scenarioId, strategyId, true, policy, {
      destStateOverride,
      propertySaleOverrides: { [prop.id]: null },
      heirsLiquidationCosts: true,
    });
    const holdNetHeirsPV = holdRun.metrics.netHeirs;
    const holdUnfundedTotal = holdRun.schedule.reduce((s, r) => s + r.unfundedTax, 0);

    const years = candidateSaleYears(st, activeRun, prop);
    const byYear: PropertyTimingYearPoint[] = [];

    let bestSellRun: ScenarioRun | null = null;
    let bestSellYear: number | undefined;
    let bestSellPoint: PropertyTimingYearPoint | null = null;
    let lowestTaxYear: number | undefined;
    let lowestTaxVal = Infinity;

    for (const y of years) {
      const sellRun = runScenario(st, scenarioId, strategyId, true, policy, {
        destStateOverride,
        propertySaleOverrides: { [prop.id]: y },
        heirsLiquidationCosts: true,
      });

      const valY = prop.currentValue * Math.pow(1 + (prop.appreciationRate ?? 0.03), y - startYear);
      const sellCosts = (prop.sellingCostPct ?? 0.06) * valY;
      const reet =
        prop.isRealEstate && prop.state === "WA"
          ? calcWaStateReet(valY, y) + (prop.localReetPct ?? 0.005) * valY
          : 0;
      const amountRealized = Math.max(0, valY - sellCosts - reet);
      const mortPayoff = mortgageBalanceAtStartOfYear(sched, y, startYear);

      const holdRowY = holdRun.schedule.find((r) => r.year === y);
      const sellRowY = sellRun.schedule.find((r) => r.year === y);
      const isMFJ = sellRowY?.isMFJ ?? isCouple;
      const isSurvWithin2 =
        isCouple && !isMFJ && y >= activeRun.firstDeathYear && y <= activeRun.firstDeathYear + 2;
      const gainChar = calcPropertySaleGainCharacter({
        property: prop,
        amountRealized,
        isMFJ,
        isSurvivingSpouseWithin2Yr: isSurvWithin2,
      });

      const totalSaleTax = Math.max(
        0,
        (sellRowY?.totalTax ?? 0) - (holdRowY?.totalTax ?? 0)
      );
      const netProceeds = amountRealized - mortPayoff - totalSaleTax;

      const pt: PropertyTimingYearPoint = {
        year: y,
        netHeirsPV: sellRun.metrics.netHeirs,
        totalSaleTax: Math.round(totalSaleTax),
        sellingCosts: Math.round(sellCosts),
        reet: Math.round(reet),
        netProceeds: Math.round(netProceeds),
        taxableGain: Math.round(gainChar.totalTaxableGain),
        section121Exclusion: Math.round(gainChar.section121Exclusion ?? 0),
      };
      byYear.push(pt);

      if (bestSellRun === null || sellRun.metrics.netHeirs > bestSellRun.metrics.netHeirs) {
        bestSellRun = sellRun;
        bestSellYear = y;
        bestSellPoint = pt;
      }
      if (sellRun.metrics.pvTotalTax < lowestTaxVal) {
        lowestTaxVal = sellRun.metrics.pvTotalTax;
        lowestTaxYear = y;
      }
    }

    const plannedPt =
      prop.plannedSaleYear != null
        ? byYear.find((p) => p.year === prop.plannedSaleYear) ?? bestSellPoint
        : bestSellPoint;
    const refPoint = plannedPt ?? bestSellPoint;
    const bestSellNetHeirsPV = refPoint?.netHeirsPV ?? holdNetHeirsPV;
    const deltaHold = holdNetHeirsPV - bestSellNetHeirsPV;
    const tieBand = Math.max(10000, 0.005 * Math.abs(holdNetHeirsPV));

    let recommendation: PropertyTimingResult["recommendation"];
    if (prop.plannedSaleYear != null) {
      recommendation = "user_planned_sale";
    } else if (Math.abs(deltaHold) < tieBand) {
      recommendation = "close_call";
    } else if (deltaHold >= 0) {
      recommendation = "hold_for_heirs";
    } else {
      recommendation = "sell_in_year";
    }

    const pvTaxDelta = (bestSellRun?.metrics.pvTotalTax ?? holdRun.metrics.pvTotalTax) - holdRun.metrics.pvTotalTax;

    // Strategy split note under Maximize Tax Savings (John §1.5)
    let strategySplitNote: string | null = null;
    if (
      strategyId === "tax_savings" &&
      recommendation === "hold_for_heirs" &&
      lowestTaxYear != null &&
      lowestTaxVal < holdRun.metrics.pvTotalTax - 5000
    ) {
      strategySplitNote = `Lowest lifetime tax: sell in ${lowestTaxYear} · Most to heirs: hold`;
    }

    // Liquidity note (John §1.5)
    let liquidityNote: string | null = null;
    if (holdUnfundedTotal > 0 && bestSellRun && bestSellYear != null) {
      const sellUnfundedTotal = bestSellRun.schedule.reduce((s, r) => s + r.unfundedTax, 0);
      if (sellUnfundedTotal < holdUnfundedTotal) {
        liquidityNote = `Selling in ${bestSellYear} would also cover a cash shortfall of ${fmtExactUsd(
          holdUnfundedTotal - sellUnfundedTotal
        )}.`;
      }
    }

    // Build plain-English bullets from John §1.6 templates (strictly obeying Washington 2028 income tax copy guard)
    const bullets: string[] = [];
    const propLabel = prop.name || "this property";
    const endT = activeRun.secondDeathYear - startYear + 1;
    const endReal = st.displayReal ? 1 / Math.pow(1 + inf, endT) : 1;
    const valD = prop.currentValue * Math.pow(1 + (prop.appreciationRate ?? 0.03), endT);
    const embeddedGainEnd = Math.max(0, (valD - prop.costBasis) * endReal);
    const avoidedGainTax = embeddedGainEnd * 0.238;
    const waEstOnProp = holdRun.metrics.waSitusEstateTax ?? 0;

    if (recommendation === "hold_for_heirs" || recommendation === "close_call") {
      if (recommendation === "hold_for_heirs") {
        bullets.push(
          `Hold ${propLabel} for your heirs (+${fmtUsd(Math.abs(deltaHold))} in ${
            st.displayReal ? "today's dollars" : "future dollars"
          }).`
        );
      } else {
        bullets.push(
          `Holding ${propLabel} or selling in ${bestSellYear ?? 2028} are nearly a tie (within ${fmtUsd(
            Math.abs(deltaHold)
          )}).`
        );
      }

      if (prop.ownership === "community") {
        bullets.push(
          `As community property, ${propLabel} gets a full step-up in basis at the first death and again at the second, wiping out about ${fmtUsd(
            embeddedGainEnd
          )} of gain, worth about ${fmtUsd(avoidedGainTax)} of capital-gains tax to your heirs.`
        );
      } else {
        bullets.push(
          `${propLabel} gets a step-up on half its value at the first death and a full step-up at the second, wiping out about ${fmtUsd(
            embeddedGainEnd
          )} of gain.`
        );
      }

      if (prop.state === "WA" && waEstOnProp > 0) {
        const afterMove =
          scenarioId === "relocate" ? ", even after a move out of Washington" : "";
        bullets.push(
          `Keeping it does expose about ${fmtUsd(
            waEstOnProp
          )} of Washington estate tax${afterMove}.`
        );
      }

      if (refPoint && bestSellYear != null) {
        const totalCost = refPoint.totalSaleTax + refPoint.sellingCosts + refPoint.reet;
        const reetPart =
          refPoint.reet > 0
            ? `, including ${fmtUsd(refPoint.reet)} of Washington real estate excise tax`
            : "";
        bullets.push(
          `Selling in ${bestSellYear} would cost about ${fmtUsd(
            totalCost
          )} in income tax, NIIT, Medicare surcharges and selling costs${reetPart}.`
        );
      }
    } else {
      const targetYear = prop.plannedSaleYear ?? bestSellYear ?? 2028;
      if (recommendation === "user_planned_sale") {
        bullets.push(
          `Planned sale of ${propLabel} in ${targetYear} (${
            deltaHold <= 0 ? "+" : "−"
          }${fmtUsd(Math.abs(deltaHold))} vs. holding for heirs).`
        );
      } else {
        bullets.push(
          `Consider selling ${propLabel} in ${targetYear} (+${fmtUsd(
            Math.abs(deltaHold)
          )} in ${st.displayReal ? "today's dollars" : "future dollars"}).`
        );
      }

      if (refPoint) {
        const exclAmt = refPoint.section121Exclusion ?? 0;
        const exclNote =
          prop.type === "primary_residence" &&
          prop.meets121OwnershipUseTest !== false &&
          exclAmt > 0
            ? `home-sale exclusion of ${fmtUsd(exclAmt)}`
            : "selling costs";
        const effRate =
          refPoint.taxableGain > 0
            ? ((refPoint.totalSaleTax / refPoint.taxableGain) * 100).toFixed(1)
            : "0.0";
        bullets.push(
          `In ${targetYear} the taxable gain after the ${exclNote} is about ${fmtUsd(
            refPoint.taxableGain
          )}, taxed at about ${effRate}%.`
        );
      }

      if (
        scenarioId === "relocate" &&
        prop.state === "WA" &&
        targetYear >= st.moveYear
      ) {
        const destName = stateNameFromCode(destStateOverride || st.destStates?.[0] || st.destState) || "your new state";
        bullets.push(
          `Because the sale happens after your move to ${destName}, the proceeds become investments that Washington no longer includes in your estate, while a Washington property you keep stays exposed to Washington estate tax.`
        );
      }

      if (prop.mortgageBalance > 0 && prop.annualMortgagePayment > 0) {
        bullets.push(
          `The sale ends ${fmtExactUsd(prop.annualMortgagePayment)}/yr of mortgage payments after ${targetYear}.`
        );
      }
    }

    // Long-term real estate WA tax clarification (Washington 2028 income tax law & RCW 82.87.050(1))
    if (prop.isRealEstate && prop.state === "WA") {
      bullets.push(
        "Long-term real estate gains are exempt from both Washington capital gains tax and Washington's 2028 9.9% income tax."
      );
    }

    const caveats: string[] = [];
    if (prop.basisIsEstimated || prop.basisMode === "estimate") {
      caveats.push("Cost basis is estimated.");
    }
    if (prop.type === "primary_residence" && prop.meets121OwnershipUseTest !== false) {
      caveats.push("The home-sale exclusion assumes you owned and lived in the home 2 of the last 5 years.");
    }
    caveats.push("Assumes heirs sell the property and pay selling costs.");
    if (prop.type === "primary_residence") {
      caveats.push(
        "Selling the home does not include the cost of rent or replacement housing somewhere else."
      );
    }
    if (prop.state === "WA" && isCouple) {
      caveats.push("Washington estate tax at the first death isn't modeled separately.");
    }

    return {
      propertyId: prop.id,
      propertyName: prop.name || "Property",
      propertyType: prop.type,
      state: prop.state,
      currentValue: prop.currentValue,
      mortgageBalance: prop.mortgageBalance,
      recommendation,
      optimalSaleYear: prop.plannedSaleYear ?? bestSellYear,
      netDeltaPV: Math.round(Math.abs(deltaHold)),
      pvTaxDelta: Math.round(pvTaxDelta),
      holdNetHeirsPV: Math.round(holdNetHeirsPV),
      bestSellNetHeirsPV: Math.round(bestSellNetHeirsPV),
      lowestTaxSaleYear: lowestTaxYear,
      strategySplitNote,
      liquidityNote,
      byYear,
      bullets,
      caveats,
    };
  });
}
