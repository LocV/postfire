import type { ScenarioRun } from "@fire/engine";
import { fmtUsd } from "./format";

export type PlanStatusKind = "on_track" | "watch" | "off_track";

export type PlanStatusRuleId =
  | "off_track"
  | "watch_a_penalty"
  | "watch_b_low_liquid"
  | "watch_c_aca_cliff"
  | "watch_d_high_withdrawal"
  | "on_track";

export interface PlanStatusReason {
  ruleId: PlanStatusRuleId;
  status: PlanStatusKind;
  year: number;
  endYear?: number;
  amountToday?: number;
  text: string;
}

export interface PlanStatusResult {
  status: PlanStatusKind;
  statusLabel: "On track" | "Watch" | "Off track";
  primary: PlanStatusReason;
  allReasons: PlanStatusReason[];
  extraCount: number;
}

/**
 * Evaluate PostFIRE's Round 2 #11 planning-rule status chip for a ScenarioRun.
 * Uses engine nominal schedule/netWorth paired by index, and converts dollar
 * amounts shown in chip text to today's dollars using that year's realFac.
 * BUG-001 ships in this build, so Watch (a) uses schedule[].earlyWithdrawalPenalty > 1.
 */
export function evaluatePlanStatus(run: ScenarioRun): PlanStatusResult {
  const sched = run.schedule;
  const nw = run.netWorth;
  const len = Math.min(sched.length, nw.length);

  // Off track: any year with unfundedTax > $1 (takes precedence over Watch)
  for (let i = 0; i < len; i++) {
    const r = sched[i];
    if (r.unfundedTax > 1) {
      const amtToday = Math.round(r.unfundedTax * nw[i].realFac);
      const reason: PlanStatusReason = {
        ruleId: "off_track",
        status: "off_track",
        year: r.year,
        amountToday: amtToday,
        text: `In ${r.year}, income and savings fall ${fmtUsd(amtToday)} short of spending and taxes.`,
      };
      return {
        status: "off_track",
        statusLabel: "Off track",
        primary: reason,
        allReasons: [reason],
        extraCount: 0,
      };
    }
  }

  const watchReasons: PlanStatusReason[] = [];

  // Watch (a): early-withdrawal penalty > $1 (BUG-001 fixed: excludes out-of-state property-sale tax)
  for (let i = 0; i < len; i++) {
    const r = sched[i];
    if (r.earlyWithdrawalPenalty > 1) {
      const amtToday = Math.round(r.earlyWithdrawalPenalty * nw[i].realFac);
      watchReasons.push({
        ruleId: "watch_a_penalty",
        status: "watch",
        year: r.year,
        amountToday: amtToday,
        text: `In ${r.year}, this plan has a ${fmtUsd(amtToday)} early-withdrawal penalty.`,
      });
      break;
    }
  }

  // Watch (b): low liquid savings before 59.5
  for (let i = 0; i < len; i++) {
    const r = sched[i];
    const p = nw[i];
    const under595 = (r.aliveA && r.ageA < 59.5) || (r.aliveB && r.ageB < 59.5);
    if (
      under595 &&
      p.taxable < r.spendNeed &&
      r.cashInflows < r.spendNeed + r.giftOut + r.totalTax
    ) {
      watchReasons.push({
        ruleId: "watch_b_low_liquid",
        status: "watch",
        year: r.year,
        text: `In ${r.year}, before 59½, cash and brokerage are less than one year of spending, and income doesn't cover spending, gifts and taxes.`,
      });
      break;
    }
  }

  // Watch (c): ACA cliff lost subsidy > $0
  for (let i = 0; i < len; i++) {
    const r = sched[i];
    if ((r.acaCliffLostCredit ?? 0) > 0) {
      const amtToday = Math.round((r.acaCliffLostCredit ?? 0) * nw[i].realFac);
      watchReasons.push({
        ruleId: "watch_c_aca_cliff",
        status: "watch",
        year: r.year,
        amountToday: amtToday,
        text: `In ${r.year}, income is above the Marketplace subsidy limit, so this plan loses a ${fmtUsd(amtToday)} health-insurance subsidy.`,
      });
      break;
    }
  }

  // Watch (d): 3 consecutive years with withdrawnFromPortfolio > 5% of start-of-year netWorth.total
  let streak = 0;
  for (let i = 0; i < len; i++) {
    const r = sched[i];
    const p = nw[i];
    if (p.total > 0 && r.withdrawnFromPortfolio / p.total > 0.05) {
      streak++;
      if (streak === 3) {
        const startYear = sched[i - 2].year;
        const endYear = r.year;
        watchReasons.push({
          ruleId: "watch_d_high_withdrawal",
          status: "watch",
          year: startYear,
          endYear,
          text: `From ${startYear} to ${endYear}, withdrawals are above 5% of savings at the start of each year, not counting RMDs or conversions.`,
        });
        break;
      }
    } else {
      streak = 0;
    }
  }

  if (watchReasons.length > 0) {
    return {
      status: "watch",
      statusLabel: "Watch",
      primary: watchReasons[0],
      allReasons: watchReasons,
      extraCount: watchReasons.length - 1,
    };
  }

  const onTrackReason: PlanStatusReason = {
    ruleId: "on_track",
    status: "on_track",
    year: sched[0]?.year ?? 2026,
    text: "This plan covers all spending and taxes, with none of the Watch conditions.",
  };
  return {
    status: "on_track",
    statusLabel: "On track",
    primary: onTrackReason,
    allReasons: [onTrackReason],
    extraCount: 0,
  };
}
