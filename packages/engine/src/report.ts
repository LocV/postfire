import { normalizeStateCode, stateNameFromCode } from "./presets.js";
import { resolveDestStates, resolvePensions, resolvePlanStartYear, resolveProperties } from "./scenario.js";
import { ssBenefitAtClaimAge, ssFullRetirementAge } from "./taxCalc.js";
import type {
  PlanInput,
  PlanReportModel,
  PresetCopy,
  PropertyTimingResult,
  RankedRelocationState,
  ScenarioRun,
} from "./types.js";

function flattenLimiter(limiter: string): string {
  const flat = limiter.replace(/\s*\(([^()]*)\)/g, ": $1").trim();
  if (/^annual conversion cap/i.test(flat)) {
    return flat.replace(/^annual conversion cap/i, "annual cap");
  }
  return flat.charAt(0).toLowerCase() + flat.slice(1);
}

function scenarioDisplayName(st: PlanInput, activeRun: ScenarioRun, homeName: string, destCodes: string[]): string {
  if (activeRun.scenarioId === "baseline") return "Baseline (No Conversions)";
  if (activeRun.scenarioId === "relocate") {
    const name = destCodes[0] ? stateNameFromCode(destCodes[0]) || destCodes[0] : "choose state";
    return `Optimized Relocate → ${name} (${st.moveYear})`;
  }
  return `Optimized Stay in ${homeName}`;
}

export function fmtExactUsd(n: number): string {
  return "$" + Math.abs(Math.round(n)).toLocaleString("en-US");
}

function fmtUsd(n: number): string {
  const abs = Math.abs(Math.round(n));
  if (abs >= 1_000_000) return "$" + (abs / 1_000_000).toFixed(2) + "M";
  if (abs >= 1_000) return "$" + Math.round(abs / 1_000).toLocaleString("en-US") + "k";
  return "$" + abs.toLocaleString("en-US");
}

export function buildPlanReport(params: {
  st: PlanInput;
  preset: PresetCopy;
  activeRun: ScenarioRun;
  baseline: ScenarioRun;
  stayWa: ScenarioRun;
  relocate: ScenarioRun;
  relocateAlt: ScenarioRun | null;
  topRelocationStates: RankedRelocationState[];
  propertyTimings: PropertyTimingResult[];
}): PlanReportModel {
  const {
    st,
    preset,
    activeRun,
    baseline,
    stayWa,
    relocate,
    relocateAlt,
    topRelocationStates,
    propertyTimings,
  } = params;

  const planStartYear = resolvePlanStartYear(st);
  const isCouple = st.household === "couple";
  const convRows = activeRun.schedule.filter((r) => r.convTotal > 0);
  const conversionYears =
    convRows.length > 0
      ? { start: convRows[0].year, end: convRows[convRows.length - 1].year }
      : null;
  const firstYearConversion =
    activeRun.schedule.find((r) => r.year === planStartYear)?.convTotal ?? 0;

  const whyConvert: string[] = [
    "Traditional IRA and 401(k) withdrawals and Required Minimum Distributions (RMDs) are taxed as ordinary income.",
  ];
  if (isCouple) {
    whyConvert.push(
      "After the first spouse passes away, the surviving spouse files as Single with roughly half the tax bracket width (the widow's penalty)."
    );
  }
  whyConvert.push(
    `Under the SECURE 2.0 10-year rule, your ${st.beneficiaryCount || 2} heir(s) must empty inherited Traditional accounts within 10 years at their own tax rates, whereas inherited Roth accounts grow and distribute tax-free.`
  );

  const pacingReasons: string[] = [
    "Filling lower federal brackets across multiple years avoids spiking into 32%–37% rates in a single year.",
    "Pacing conversions helps manage Medicare income surcharges (which use a 2-year income lookback starting at age 63).",
    "Staying mindful of Washington's enacted 2028 9.9% income tax threshold ($1,000,000 of income) avoids unnecessary state tax on conversions.",
    "Funding conversion taxes from cash or high-basis investments preserves low-basis brokerage shares for your heirs' step-up in basis.",
  ];

  const whyPaced = convRows.map((r) => ({
    year: r.year,
    ageA: r.ageA,
    amount: r.convTotal,
    bracketRate: r.bracketRate,
    reason: r.limiter,
  }));

  // Section 3: State Relocation
  const homeCode = normalizeStateCode(st.homeState) || "WA";
  const homeName = stateNameFromCode(homeCode) || "Washington";
  const destCodes = resolveDestStates(st);
  const props = resolveProperties(st);
  const hasWaProp = props.some((p) => p.state === "WA");

  const whyMovingHelps: string[] = [
    "Moving to a no-income-tax, no-estate-tax state eliminates state income tax on Roth conversions and RMDs, state capital gains tax on brokerage sales, and state estate tax on financial accounts.",
  ];
  if (homeCode === "WA") {
    whyMovingHelps.push(
      "Washington taxes capital gains above $290,000 (7% / 9.9%), applies a 9.9% income tax on income over $1,000,000 starting in 2028, and levies a 10%–20% estate tax above $3,000,000."
    );
  }
  if (hasWaProp) {
    whyMovingHelps.push(
      "If you keep Washington real estate after relocating, that Washington property remains subject to apportioned Washington estate tax based on its gross value divided by your gross worldwide estate."
    );
  }

  const selected: PlanReportModel["relocation"]["selected"] = [];
  if (destCodes[0]) {
    selected.push({
      code: destCodes[0],
      name: stateNameFromCode(destCodes[0]) || destCodes[0],
      moveYear: st.moveYear,
      pvTotalTax: relocate.metrics.pvTotalTax,
      realStateTax: relocate.metrics.realStateTax,
      realPreMoveStateTax: relocate.metrics.realPreMoveStateTax,
      stateEstate: relocate.metrics.stateEstate,
      netHeirs: relocate.metrics.netHeirs,
      deltaVsStay: relocate.metrics.netHeirs - stayWa.metrics.netHeirs,
      waPropertyEstateTax: relocate.metrics.waSitusEstateTax ?? 0,
      orPropertyEstateTax: relocate.metrics.orSitusEstateTax ?? 0,
    });
  }
  if (destCodes[1] && relocateAlt) {
    selected.push({
      code: destCodes[1],
      name: stateNameFromCode(destCodes[1]) || destCodes[1],
      moveYear: st.moveYear,
      pvTotalTax: relocateAlt.metrics.pvTotalTax,
      realStateTax: relocateAlt.metrics.realStateTax,
      realPreMoveStateTax: relocateAlt.metrics.realPreMoveStateTax,
      stateEstate: relocateAlt.metrics.stateEstate,
      netHeirs: relocateAlt.metrics.netHeirs,
      deltaVsStay: relocateAlt.metrics.netHeirs - stayWa.metrics.netHeirs,
      waPropertyEstateTax: relocateAlt.metrics.waSitusEstateTax ?? 0,
      orPropertyEstateTax: relocateAlt.metrics.orSitusEstateTax ?? 0,
    });
  }

  // Section 4: Year-by-Year Action Checklist
  const byYearMap = new Map<
    number,
    {
      ageLabel: string;
      actions: {
        id: string;
        text: string;
        kind: "conversion" | "medicare" | "medicare_bridge" | "ss" | "pension" | "rmd" | "qcd" | "property" | "relocation" | "one_time" | "inheritance" | "review";
      }[];
    }
  >();

  const addAction = (
    year: number,
    ageLabel: string,
    id: string,
    text: string,
    kind: "conversion" | "medicare" | "medicare_bridge" | "ss" | "pension" | "rmd" | "qcd" | "property" | "relocation" | "one_time" | "inheritance" | "review"
  ) => {
    if (!byYearMap.has(year)) {
      byYearMap.set(year, { ageLabel, actions: [] });
    }
    const bucket = byYearMap.get(year)!;
    if (!bucket.actions.some((a) => a.id === id)) {
      bucket.actions.push({ id, text, kind });
    }
  };

  const rmdAgeA = st.birthYearA <= 1959 ? 73 : 75;
  const rmdAgeB = st.birthYearB <= 1959 ? 73 : 75;
  const medAgeA = st.medicareAgeA || 65;
  const medAgeB = st.medicareAgeB || 65;

  for (const row of activeRun.schedule) {
    const ageLabel = isCouple
      ? `You ${row.ageA} / Spouse ${row.ageB}`
      : `Age ${row.ageA}`;

    if (row.year === planStartYear || row.year === planStartYear + 1) {
      if (row.convTotal > 0) {
        addAction(
          row.year,
          ageLabel,
          `conv-${row.year}`,
          `Execute ${fmtUsd(row.convTotal)} Roth conversion (${flattenLimiter(row.limiter)}).`,
          "conversion"
        );
      } else if (row.year === planStartYear) {
        addAction(
          row.year,
          ageLabel,
          `review-${planStartYear}`,
          "Review your current year's tax bracket headroom and confirm beneficiary designations.",
          "review"
        );
      }
    }

    // Medicare income-surcharge 2-year lookback begins at age (medicareAge - 2)
    if (row.aliveA && row.ageA === medAgeA - 2) {
      addAction(
        row.year,
        ageLabel,
        `irmaa-lookback-a-${row.year}`,
        `Your Medicare income-surcharge 2-year income lookback begins (drives ${row.year + 2} premiums).`,
        "medicare"
      );
    }
    if (row.aliveA && row.ageA === medAgeA) {
      addAction(
        row.year,
        ageLabel,
        `medicare-a-${row.year}`,
        "Enroll in Medicare Parts A & B (and Part D) on time.",
        "medicare"
      );
    }
    if (isCouple && row.aliveB && row.ageB === medAgeB) {
      addAction(
        row.year,
        ageLabel,
        `medicare-b-${row.year}`,
        "Your spouse enrolls in Medicare Parts A & B (and Part D).",
        "medicare"
      );
    }
    if (st.ssEnabled && row.aliveA && row.ageA === (st.ssClaimAgeA || 70)) {
      addAction(
        row.year,
        ageLabel,
        `ss-a-${row.year}`,
        `Claim your Social Security benefit at age ${st.ssClaimAgeA || 70}.`,
        "ss"
      );
    }
    if (isCouple && st.ssEnabled && row.aliveB && row.ageB === (st.ssClaimAgeB || 70)) {
      addAction(
        row.year,
        ageLabel,
        `ss-b-${row.year}`,
        `Your spouse claims Social Security at age ${st.ssClaimAgeB || 70}.`,
        "ss"
      );
    }
    if (row.aliveA && row.ageA === rmdAgeA) {
      addAction(
        row.year,
        ageLabel,
        `rmd-a-${row.year}`,
        `Your Required Minimum Distributions (RMDs) begin at age ${rmdAgeA}.`,
        "rmd"
      );
    }
    if (isCouple && row.aliveB && row.ageB === rmdAgeB) {
      addAction(
        row.year,
        ageLabel,
        `rmd-b-${row.year}`,
        `Your spouse's Required Minimum Distributions (RMDs) begin at age ${rmdAgeB}.`,
        "rmd"
      );
    }
    if (destCodes.length > 0 && row.year === st.moveYear) {
      addAction(
        row.year,
        ageLabel,
        `relocate-${row.year}`,
        `Establish domicile in ${stateNameFromCode(destCodes[0])} (update driver's license, voter registration, and estate documents).`,
        "relocation"
      );
    }
  }

  // Property milestones (payoff years & recommended/planned sale windows)
  for (const p of props) {
    if (p.mortgageBalance > 0 && p.mortgagePayoffYear != null && p.mortgagePayoffYear >= planStartYear) {
      const timing = propertyTimings.find((pt) => pt.propertyId === p.id);
      const recommendedSaleYear =
        timing &&
        (timing.recommendation === "sell_in_year" || timing.recommendation === "user_planned_sale")
          ? timing.optimalSaleYear
          : null;
      const soldBeforePayoff =
        recommendedSaleYear != null && recommendedSaleYear < p.mortgagePayoffYear;
      const ageA = p.mortgagePayoffYear - st.birthYearA;
      const ageB = p.mortgagePayoffYear - st.birthYearB;
      const ageLabel = isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`;
      addAction(
        p.mortgagePayoffYear,
        ageLabel,
        `payoff-${p.id}-${p.mortgagePayoffYear}`,
        soldBeforePayoff
          ? `Mortgage on ${p.name || "property"} is paid off (if not sold earlier).`
          : `Mortgage on ${p.name || "property"} is paid off.`,
        "property"
      );
    }
  }
  for (const pt of propertyTimings) {
    if (
      (pt.recommendation === "sell_in_year" || pt.recommendation === "user_planned_sale") &&
      pt.optimalSaleYear != null
    ) {
      const y = pt.optimalSaleYear;
      const ageA = y - st.birthYearA;
      const ageB = y - st.birthYearB;
      const ageLabel = isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`;
      addAction(
        y,
        ageLabel,
        `sell-${pt.propertyId}-${y}`,
        `Review selling ${pt.propertyName} (projected ${pt.bestSellNetHeirsPV >= pt.holdNetHeirsPV ? "+" : "−"}${fmtUsd(pt.netDeltaPV)} vs. holding).`,
        "property"
      );
    }
  }


  // v1.3 §7.1: Plain-English "Your retirement income and health costs"
  const incomeAndHealthNotes: string[] = [];
  const activeStateCode = normalizeStateCode(activeRun.finalState) || normalizeStateCode(st.homeState) || "WA";

  // Social Security
  if (!st.ssEnabled && st.ssMode === "unknown") {
    // "I don't know yet": not a choice to leave Social Security out.
    incomeAndHealthNotes.push("Social Security isn't counted in this plan.");
  } else if (!st.ssEnabled) {
    incomeAndHealthNotes.push("Social Security is left out of this plan, as you chose. Your amounts are saved.");
  } else if ((st.ssBenefitA || 0) <= 0 && (!isCouple || (st.ssBenefitB || 0) <= 0)) {
    incomeAndHealthNotes.push(
      "Social Security is included, but no estimate was entered, so it counts as $0. Add your SSA.gov estimate in Refine Plan."
    );
  } else {
    const claimA = st.ssClaimAgeA || 70;
    const claimB = st.ssClaimAgeB || 70;
    const annA = Math.round(ssBenefitAtClaimAge(st.ssBenefitA || 0, claimA, ssFullRetirementAge(st.birthYearA)));
    const annB = isCouple
      ? Math.round(ssBenefitAtClaimAge(st.ssBenefitB || 0, claimB, ssFullRetirementAge(st.birthYearB)))
      : 0;
    const moA = Math.round(annA / 12);
    const moB = Math.round(annB / 12);
    let ssLine = `Social Security is included: you start at ${claimA} with about ${fmtExactUsd(moA)}/mo (${fmtExactUsd(annA)}/yr)`;
    if (isCouple && annB > 0) {
      ssLine += `, and your spouse starts at ${claimB} with about ${fmtExactUsd(moB)}/mo (${fmtExactUsd(annB)}/yr)`;
    }
    ssLine +=
      ". Amounts at the claiming age come from the plan's calculation. These are each person's own estimated benefit; the surviving spouse keeps the higher benefit.";
    incomeAndHealthNotes.push("Social Security is included in this plan.");
    incomeAndHealthNotes.push(ssLine);
  }

  // Pensions
  const pensions = resolvePensions(st);
  for (const p of pensions) {
    if (p.annualAmount <= 0) continue;
    const ownerLabel = p.owner === "B" && isCouple ? "Your spouse's" : "Your";
    const ownerIsSpouse = p.owner === "B" && isCouple;
    const ownerBirth = ownerIsSpouse ? st.birthYearB : st.birthYearA;
    const startYear = ownerBirth + p.startAge;
    const mo = Math.round(p.annualAmount / 12);
    const colaPhrase =
      p.colaType === "inflation"
        ? "rises with inflation (the amount is in today's dollars)"
        : p.colaType === "fixed"
        ? `rises ${Number(((p.customColaRate ?? 0) * 100).toFixed(1))}% each year after it starts`
        : "stays the same each year, with no cost-of-living increases";
    let survPhrase = "";
    if (isCouple) {
      const pct = p.survivorPct === null ? 50 : p.survivorPct;
      if (pct > 0) {
        const assumed = p.survivorPct === null ? " (assumed, because none was chosen)" : "";
        survPhrase = ownerIsSpouse
          ? ` You keep ${pct}% if your spouse dies first${assumed}.`
          : ` Your spouse keeps ${pct}% if you die first${assumed}.`;
      }
    }
    const migSuffix = p.id === "pension-migrated-1" ? " (kept from your earlier plan)" : "";
    incomeAndHealthNotes.push(
      `${ownerLabel} pension of ${fmtExactUsd(mo)}/mo (${fmtExactUsd(p.annualAmount)}/yr) starts at age ${p.startAge} (${startYear}) and ${colaPhrase}${migSuffix}.${survPhrase}`
    );
    if (startYear >= planStartYear) {
      const ageA = startYear - st.birthYearA;
      const ageB = startYear - st.birthYearB;
      const ageLabel = isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`;
      addAction(
        startYear,
        ageLabel,
        `pension-${p.id}-${startYear}`,
        `Pension starts (${p.owner === "B" && isCouple ? "your spouse" : "you"}).`,
        "pension"
      );
    }
  }

  // HSA
  if (
    st.hsa &&
    (st.hsa.balanceA > 0 || st.hsa.balanceB > 0 || st.hsa.annualContribA > 0 || st.hsa.annualContribB > 0)
  ) {
    const bal = (st.hsa.balanceA || 0) + (isCouple ? st.hsa.balanceB || 0 : 0);
    const contrib = (st.hsa.annualContribA || 0) + (isCouple ? st.hsa.annualContribB || 0 : 0);
    let hsaLine = `Your HSA holds ${fmtExactUsd(bal)}${contrib > 0 ? `, with ${fmtExactUsd(contrib)}/yr added until Medicare` : ""}. A non-spouse heir owes ordinary income tax on the full HSA balance in the year of death.`;
    if (activeStateCode === "CA" || normalizeStateCode(st.homeState) === "CA") {
      hsaLine += " California taxes HSA contributions and growth.";
    }
    incomeAndHealthNotes.push(hsaLine);
  }

  // After-tax IRA basis
  const totalIraBasis = (st.iraBasisA || 0) + (isCouple ? st.iraBasisB || 0 : 0);
  if (totalIraBasis > 0) {
    incomeAndHealthNotes.push(
      `After-tax IRA basis of ${fmtExactUsd(totalIraBasis)} is counted, which lowers the taxable part of Roth conversions.`
    );
  }

  // Pre-retirement contributions
  const totalContribs =
    (st.contribPreTaxA || 0) +
    (st.employerMatchA || 0) +
    (st.contribRothA || 0) +
    (isCouple ? (st.contribPreTaxB || 0) + (st.employerMatchB || 0) + (st.contribRothB || 0) : 0) +
    (st.contribBrokerage || 0);
  if (totalContribs > 0) {
    incomeAndHealthNotes.push(
      `Retirement contributions of ${fmtExactUsd(totalContribs)}/yr are added until retirement.`
    );
  }

  // Bridge income
  for (const b of st.bridgeIncomes ?? []) {
    if (b.annualAmount <= 0) continue;
    incomeAndHealthNotes.push(
      `Part-time or bridge income of ${fmtExactUsd(b.annualAmount)}/yr from ${b.startYear} to ${b.endYear}${b.inflationAdjusted ? ", rising with inflation" : ""}${b.isSelfEmployment ? ", treated as self-employment income" : ""}.`
    );
    if (b.startYear >= planStartYear) {
      const ageA = b.startYear - st.birthYearA;
      const ageB = b.startYear - st.birthYearB;
      addAction(
        b.startYear,
        isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`,
        `bridge-${b.id}-${b.startYear}`,
        `${b.label || "Part-time or bridge income"} starts (${fmtExactUsd(b.annualAmount)}/yr through ${b.endYear}).`,
        "review"
      );
    }
  }

  // Pre-Medicare health insurance
  const preMed = st.preMedicareHealth;
  const retiresBeforeMed =
    st.retireAgeA < medAgeA || (isCouple && st.retireAgeB < medAgeB);
  if (preMed?.enabled && preMed.coverageType !== "none" && retiresBeforeMed) {
    const aca = activeRun.acaCliff;
    if (preMed.coverageType === "employer_or_spouse") {
      const prem = preMed.annualPlanPremium || preMed.annualBenchmarkPremium || 0;
      const planDesc = isCouple ? "your or your spouse's employer plan" : "your employer's plan";
      incomeAndHealthNotes.push(
        `Before Medicare, health insurance (${planDesc}) costs ${fmtExactUsd(prem)}/yr.`
      );
    } else {
      const prem = preMed.annualPlanPremium || preMed.annualBenchmarkPremium || 0;
      let line =
        preMed.coverageType === "cobra"
          ? `Before Medicare, health insurance starts with COBRA for ${preMed.cobraMonths ?? 18} months at ${fmtExactUsd(preMed.cobraAnnualPremium || prem)}/yr, then a Marketplace plan until Medicare.`
          : `Before Medicare, health insurance is a Marketplace plan${prem > 0 ? ` at ${fmtExactUsd(prem)}/yr before subsidies` : ""}.`;
      if (aca?.guardActive) {
        line += " Roth conversions are limited to keep you under the ACA subsidy cutoff.";
        if (aca.guardCannotHelpYears.length > 0) {
          line += ` Even with that limit, income other than conversions is still over the subsidy cutoff in ${aca.guardCannotHelpYears.join(", ")}.`;
        }
      } else if (aca && aca.crossingYears.length > 0) {
        line += ` ${aca.crossingYears.length} ${aca.crossingYears.length === 1 ? "year goes" : "years go"} over the ACA subsidy cutoff, losing about ${fmtUsd(aca.totalLostSubsidy)} in subsidies.`;
      }
      if (aca && !aca.guardActive && aca.guardCannotHelpYears.length > 0 && aca.crossingYears.length === 0) {
        line += ` Income other than conversions is over the subsidy cutoff in ${aca.guardCannotHelpYears.join(", ")}.`;
      }
      if (aca?.usedEstimatedBenchmark) {
        line += " Estimated — add your local Silver plan quote for exact numbers.";
      }
      if (aca && aca.medicaidRangeYears.length > 0) {
        line += ` In ${aca.medicaidRangeYears.join(", ")}, income is in the Medicaid range (below 138% of the federal poverty level). Check your state's Medicaid rules.`;
      }
      incomeAndHealthNotes.push(line);
    }
    const bridgeYear = Math.max(
      planStartYear,
      Math.min(
        st.retireAgeA < medAgeA ? st.birthYearA + st.retireAgeA : 9999,
        isCouple && st.retireAgeB < medAgeB ? st.birthYearB + st.retireAgeB : 9999
      )
    );
    if (bridgeYear < 9999) {
      const ageA = bridgeYear - st.birthYearA;
      const ageB = bridgeYear - st.birthYearB;
      const ageLabel = isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`;
      addAction(
        bridgeYear,
        ageLabel,
        `medicare-bridge-${bridgeYear}`,
        `Arrange health insurance until Medicare (${medAgeA}).`,
        "medicare_bridge"
      );
      if (preMed.coverageType === "aca_marketplace" || preMed.coverageType === "cobra") {
        addAction(
          bridgeYear,
          ageLabel,
          `medicare-bridge-aca-${bridgeYear}`,
          "Check Marketplace subsidy income before converting.",
          "medicare_bridge"
        );
      }
    }
  }

  // Per-person QCDs
  const qcdA = st.qcdAnnualA || 0;
  const qcdB = isCouple ? st.qcdAnnualB || 0 : 0;
  if (qcdA > 0 || qcdB > 0) {
    const parts: string[] = [];
    if (qcdA > 0) parts.push(`${fmtExactUsd(qcdA)}/yr from yours`);
    if (qcdB > 0) parts.push(`${fmtExactUsd(qcdB)}/yr from your spouse's`);
    incomeAndHealthNotes.push(
      `Qualified charitable distributions (QCDs) from your IRA start at age 70½ and lower taxable income: ${parts.join(", ")}.`
    );
    const qcdYearA = st.birthYearA + ((st.birthMonthA ?? 6) <= 6 ? 70 : 71);
    if (qcdA > 0 && qcdYearA >= planStartYear) {
      const ageA = qcdYearA - st.birthYearA;
      const ageB = qcdYearA - st.birthYearB;
      addAction(
        qcdYearA,
        isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`,
        `qcd-a-${qcdYearA}`,
        "QCDs become available.",
        "qcd"
      );
    }
    if (qcdB > 0) {
      const qcdYearB = st.birthYearB + ((st.birthMonthB ?? 6) <= 6 ? 70 : 71);
      if (qcdYearB >= planStartYear) {
        const ageA = qcdYearB - st.birthYearA;
        const ageB = qcdYearB - st.birthYearB;
        addAction(
          qcdYearB,
          isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`,
          `qcd-b-${qcdYearB}`,
          "Your spouse's QCDs become available.",
          "qcd"
        );
      }
    }
  }

  // v1.3 §7.2 & Round 2 #9: One-time events table (expenses & inheritances) in today's dollars
  const realFacForYear = (yr: number): number => {
    const nw = activeRun.netWorth.find((p) => p.year === yr);
    if (nw) return nw.realFac;
    return 1 / Math.pow(1.025, yr - planStartYear);
  };
  const oneTimeEvents: { year: number; label: string; amount: number; amountToday: number; kind: "expense" | "inheritance"; treatment: string }[] = [];
  for (const e of st.oneTimeExpenses ?? []) {
    if (e.amount <= 0) continue;
    const label = e.label || "One-time expense";
    const amountToday = Math.round(e.inflationAdjusted ? e.amount : e.amount * realFacForYear(e.year));
    oneTimeEvents.push({
      year: e.year,
      label,
      amount: e.amount,
      amountToday,
      kind: "expense",
      treatment: "Paid from your accounts that year",
    });
    const ageA = e.year - st.birthYearA;
    const ageB = e.year - st.birthYearB;
    addAction(
      e.year,
      isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`,
      `expense-${e.id}-${e.year}`,
      `${label} (${fmtUsd(e.amount)}).`,
      "one_time"
    );
  }
  for (const inh of st.expectedInheritances ?? []) {
    if (inh.amount <= 0) continue;
    const deadlineYear = (inh.inheritedIraOriginalDeathYear ?? inh.year) + 10;
    let label = inh.label || "Expected inheritance";
    let treatment = "";
    if (inh.type === "property") {
      label = inh.label || "Expected inheritance (property)";
      treatment = "Treated as if sold and invested (stepped-up basis)";
    } else if (inh.type === "inherited_traditional_ira") {
      label = inh.label || "Inherited Traditional IRA";
      treatment =
        inh.distributionStrategy === "rmd_then_year10"
          ? `Annual required withdrawals are taxable; must be emptied by Dec 31, ${deadlineYear}.`
          : `Must be emptied by Dec 31, ${deadlineYear}; withdrawals are taxable, spread evenly through Dec 31, ${deadlineYear}`;
    } else if (inh.type === "inherited_roth_ira") {
      label = inh.label || "Inherited Roth IRA";
      treatment = `Must be emptied by Dec 31, ${deadlineYear}; withdrawals are generally tax-free`;
    } else {
      label = inh.label || "Expected inheritance (cash or brokerage)";
      treatment = "Added to savings (stepped-up basis); not taxed as income when received";
    }
    const amountToday = Math.round(inh.inflationAdjusted !== false ? inh.amount : inh.amount * realFacForYear(inh.year));
    oneTimeEvents.push({ year: inh.year, label, amount: inh.amount, amountToday, kind: "inheritance", treatment });
    const ageA = inh.year - st.birthYearA;
    const ageB = inh.year - st.birthYearB;
    addAction(
      inh.year,
      isCouple ? `You ${ageA} / Spouse ${ageB}` : `Age ${ageA}`,
      `inh-${inh.id}-${inh.year}`,
      `Expected inheritance (${fmtUsd(inh.amount)}).`,
      "inheritance"
    );
  }
  oneTimeEvents.sort((a, b) => a.year - b.year);

  const checklist = Array.from(byYearMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([year, val]) => ({ year, ageLabel: val.ageLabel, actions: val.actions }));

  return {
    summary: {
      strategyName: preset.name,
      scenarioName: scenarioDisplayName(st, activeRun, homeName, destCodes),
      lifetimeTaxSavingsPv: baseline.metrics.pvTotalTax - activeRun.metrics.pvTotalTax,
      pvTotalTax: activeRun.metrics.pvTotalTax,
      pvTotalTaxBaseline: baseline.metrics.pvTotalTax,
      netHeirs: activeRun.metrics.netHeirs,
      netHeirsBaseline: baseline.metrics.netHeirs,
      heirsDeltaVsBase: activeRun.metrics.netHeirs - baseline.metrics.netHeirs,
      totalConversions: activeRun.metrics.totalConv,
      conversionYears,
      firstYearConversion,
    },
    conversionRationale: {
      whyConvert,
      whyPaced,
      pacingReasons,
    },
    properties: propertyTimings,
    relocation: {
      whyMovingHelps,
      topStates: topRelocationStates.slice(0, 3).map((top) => {
        const reopt = selected.find((s) => s.code === top.code);
        return reopt ? { ...top, deltaVsStay: reopt.deltaVsStay } : top;
      }),
      selected,
      stayBaseline: {
        stateName: homeName,
        pvTotalTax: stayWa.metrics.pvTotalTax,
        realStateTax: stayWa.metrics.realStateTax,
        stateEstate: stayWa.metrics.stateEstate,
        netHeirs: stayWa.metrics.netHeirs,
        waPropertyEstateTax: stayWa.metrics.waSitusEstateTax ?? 0,
        orPropertyEstateTax: stayWa.metrics.orSitusEstateTax ?? 0,
      },
    },
    incomeAndHealthNotes,
    oneTimeEvents,
    checklist,
  };
}

/** Features this model does not cover. Shared by the dashboard and Plan Report. */
export const UNMODELED_ITEMS: readonly string[] = [
  "Market ups and downs: investments are assumed to grow by a steady 6% each year, including in the first years of retirement.",
  "Ways to withdraw from traditional retirement accounts before 59½ without the 10% penalty, such as the Rule of 55 or a series of substantially equal payments (72(t)), and the five-year rules for Roth withdrawals.",
  "Separate estimates for long-term care and for standard Medicare premiums; the plan does calculate Medicare's income-based surcharges.",
  "Itemized deductions, such as mortgage interest, charitable gifts other than qualified charitable distributions from an IRA, medical expenses, and state and local taxes (SALT); the plan uses the standard deduction.",
  "Future changes in tax law that have not already been enacted; later years use current law, mostly adjusted for inflation.",
  "Income taxes for states outside the 14 supported states, and city or county income taxes.",
  "Keeping each person's 401(k) and traditional IRA accounts separate: the plan combines them, which can change how much of a withdrawal or Roth conversion is tax-free when you have made after-tax IRA contributions.",
  "Selling investments to realize losses, and carrying investment losses forward to reduce taxes in later years.",
  "The special tax rules for workplace stock, such as restricted stock units (RSUs) and employee stock options, and the alternative minimum tax (AMT).",
  "State estate or inheritance taxes outside Washington and Oregon, and federal gift tax on gifts made during your lifetime.",
  "The 3.8% investment income tax is estimated on capital gains only.",
  "Tax returns filed as married filing separately.",
];

export const MODELED_FEDERAL_NOTE =
  "Federal income tax is estimated using the standard deduction, including the additional deduction for people age 65 and older and the temporary senior deduction under the 2025 tax law (OBBBA).";
