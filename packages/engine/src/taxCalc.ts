import {
  ACA_APP_PCT_2026,
  ACA_APP_PCT_2027,
  AGE_65_ADDITION_2026,
  getAcaFpl,
  getSsWageBase,
  MEDICAID_EXPANSION_STATES,
  AGE_65_ADDITION_2027,
  FED_BRACKETS_2026,
  FED_BRACKETS_2027,
  IRMAA_2026,
  IRMAA_2027,
  LTCG_THRESHOLDS_2026,
  LTCG_THRESHOLDS_2027,
  OR_ESTATE_BANDS,
  STD_DEDUCTION_2026,
  STD_DEDUCTION_2027,
  ULT_TABLE,
  WA_ESTATE_BANDS_POST_JUL_2026,
  WA_ESTATE_BANDS_PRE_JUL_2026,
  WA_REET_RATES,
  WA_REET_THRESHOLDS_2026,
  WA_REET_THRESHOLDS_2027,
} from "./taxParams.js";
import { normalizeStateCode } from "./presets.js";
import type { PropertyAsset } from "./types.js";

export function ultDivisor(age: number): number {
  if (age < 72) return 27.4;
  if (age > 100) return Math.max(4.0, 6.4 - (age - 100) * 0.4);
  return ULT_TABLE[age] ?? 10.0;
}

export function calcGraduatedTax(amount: number, bands: [number, number][], idx = 1): number {
  if (amount <= 0) return 0;
  let tax = 0;
  let prev = 0;
  for (const [topRaw, rate] of bands) {
    const top = topRaw === Infinity ? Infinity : topRaw * idx;
    if (amount <= prev) break;
    tax += (Math.min(amount, top) - prev) * rate;
    prev = top;
  }
  return tax;
}

// WA State Real Estate Excise Tax (graduated, stair-step — RCW 82.45.060)
// 2026 thresholds: $525k / $1,525k / $3,025k; 2027+ thresholds: $551k / $1,551k / $3,051k
export function calcWaStateReet(salePrice: number, year: number): number {
  if (salePrice <= 0) return 0;
  const [t1, t2, t3] = year <= 2026 ? WA_REET_THRESHOLDS_2026 : WA_REET_THRESHOLDS_2027;
  const [r1, r2, r3, r4] = WA_REET_RATES;
  const b1 = Math.min(salePrice, t1);
  const b2 = Math.max(0, Math.min(salePrice, t2) - t1);
  const b3 = Math.max(0, Math.min(salePrice, t3) - t2);
  const b4 = Math.max(0, salePrice - t3);
  return b1 * r1 + b2 * r2 + b3 * r3 + b4 * r4;
}

// WA Estate Tax (post-July 1, 2026 table: 10% to 20% on taxable estate ABOVE exclusion)
export function calcWaEstateTax(taxableAboveExcl: number): number {
  return calcGraduatedTax(taxableAboveExcl, WA_ESTATE_BANDS_POST_JUL_2026, 1);
}

// WA Estate Tax by exact date of death (REQ-DATA-05: handles Jan-Jun 2026 35% top-rate vs Jul 2026+ 20% top-rate)
export function calcWaEstateTaxByDate(
  grossEstateAfterDeductions: number,
  deathDate: { year: number; month: number },
  creditShelterExclusionMultiplier = 1
): { tax: number; exclusion: number; topRate: number } {
  const isPreJul2026 =
    deathDate.year < 2026 || (deathDate.year === 2026 && deathDate.month <= 6);
  const baseExcl = isPreJul2026 ? 3076000 : 3000000;
  const exclusion = baseExcl * creditShelterExclusionMultiplier;
  const taxable = Math.max(0, grossEstateAfterDeductions - exclusion);
  const bands = isPreJul2026 ? WA_ESTATE_BANDS_PRE_JUL_2026 : WA_ESTATE_BANDS_POST_JUL_2026;
  return {
    tax: calcGraduatedTax(taxable, bands, 1),
    exclusion,
    topRate: isPreJul2026 ? 0.35 : 0.20,
  };
}

export function calcOrEstateTax(taxableAboveExcl: number): number {
  return calcGraduatedTax(taxableAboveExcl, OR_ESTATE_BANDS, 1);
}

type BracketKey = "mfj" | "single" | "hoh";

export function federalLawParams(year: number | undefined, idx: number, inf = 0.025) {
  if (year !== undefined && year >= 2027) {
    return {
      brackets: FED_BRACKETS_2027,
      std: STD_DEDUCTION_2027,
      ageAdd: AGE_65_ADDITION_2027,
      ltcg: LTCG_THRESHOLDS_2027,
      idx: Math.pow(1 + inf, Math.max(0, year - 2027)),
    };
  }
  return {
    brackets: FED_BRACKETS_2026,
    std: STD_DEDUCTION_2026,
    ageAdd: AGE_65_ADDITION_2026,
    ltcg: LTCG_THRESHOLDS_2026,
    idx,
  };
}

export function calcFedOrdTax(
  taxableOrd: number,
  isMFJ: boolean,
  idx: number,
  bracketKey?: BracketKey,
  year?: number,
  inf = 0.025
): { tax: number; rate: number } {
  if (taxableOrd <= 0) return { tax: 0, rate: 0 };
  const key = bracketKey ?? (isMFJ ? "mfj" : "single");
  const law = federalLawParams(year, idx, inf);
  const table = law.brackets[key];
  let tax = 0;
  let prev = 0;
  let marg = 0.10;
  for (const [top26, rate] of table) {
    const top = top26 === Infinity ? Infinity : top26 * law.idx;
    if (taxableOrd <= prev) break;
    tax += (Math.min(taxableOrd, top) - prev) * rate;
    marg = rate;
    prev = top;
  }
  return { tax, rate: marg };
}

export function getFedBracketTop(
  rateTarget: number,
  isMFJ: boolean,
  idx: number,
  bracketKey?: BracketKey,
  year?: number,
  inf = 0.025
): number {
  const key = bracketKey ?? (isMFJ ? "mfj" : "single");
  const law = federalLawParams(year, idx, inf);
  const table = law.brackets[key];
  for (const [top26, rate] of table) {
    if (Math.abs(rate - rateTarget) < 0.001) return top26 * law.idx;
  }
  return (isMFJ ? 403550 : 201775) * idx;
}

export function calcLtcgTax(
  ltcg: number,
  taxableOrd: number,
  isMFJ: boolean,
  idx: number,
  bracketKey?: BracketKey,
  year?: number,
  inf = 0.025
): number {
  if (ltcg <= 0) return 0;
  const key = bracketKey ?? (isMFJ ? "mfj" : "single");
  const law = federalLawParams(year, idx, inf);
  const thr = law.ltcg[key];
  const zTop = thr.zeroTop * law.idx;
  const fTop = thr.fifteenTop * law.idx;
  let rem = ltcg;
  let cur = taxableOrd;
  let tax = 0;
  if (cur < zTop) {
    const take = Math.min(rem, zTop - cur);
    rem -= take;
    cur += take;
  }
  if (rem > 0 && cur < fTop) {
    const take = Math.min(rem, fTop - cur);
    tax += take * 0.15;
    rem -= take;
    cur += take;
  }
  if (rem > 0) tax += rem * 0.20;
  return tax;
}

// Tax on unrecaptured §1250 gain (capped at 25%) or collectibles gain (capped at 28%)
// stacked above taxableOrd
export function calcCappedGainTax(
  gain: number,
  capRate: number,
  taxableOrd: number,
  isMFJ: boolean,
  idx: number,
  bracketKey?: BracketKey,
  year?: number,
  inf = 0.025
): number {
  if (gain <= 0) return 0;
  const key = bracketKey ?? (isMFJ ? "mfj" : "single");
  const law = federalLawParams(year, idx, inf);
  const table = law.brackets[key];
  let rem = gain;
  let cur = taxableOrd;
  let tax = 0;
  for (const [top26, rate] of table) {
    if (rem <= 0) break;
    const top = top26 === Infinity ? Infinity : top26 * law.idx;
    if (cur >= top) continue;
    const take = Math.min(rem, top - cur);
    tax += take * Math.min(rate, capRate);
    rem -= take;
    cur += take;
  }
  return tax;
}

export function calcPropertySaleGainCharacter(params: {
  property: PropertyAsset;
  amountRealized: number;
  isMFJ: boolean;
  isSurvivingSpouseWithin2Yr?: boolean;
}): {
  realizedGain: number;
  section121Exclusion: number;
  unrecaptured1250Gain: number;
  collectibleGain: number;
  ltcgGain: number;
  totalTaxableGain: number;
} {
  const { property, amountRealized, isMFJ, isSurvivingSpouseWithin2Yr = false } = params;
  const realizedGain = amountRealized - Math.max(0, property.costBasis || 0);
  if (realizedGain <= 0) {
    return {
      realizedGain,
      section121Exclusion: 0,
      unrecaptured1250Gain: 0,
      collectibleGain: 0,
      ltcgGain: 0,
      totalTaxableGain: 0,
    };
  }

  let section121Exclusion = 0;
  if (property.type === "primary_residence" && property.meets121OwnershipUseTest !== false) {
    const cap = isMFJ || isSurvivingSpouseWithin2Yr ? 500000 : 250000;
    section121Exclusion = Math.min(realizedGain, cap);
  }

  const after121 = Math.max(0, realizedGain - section121Exclusion);

  if (property.type === "rental_property") {
    const depr = Math.max(0, property.accumulatedDepreciation || 0);
    const unrecaptured1250Gain = Math.min(after121, depr);
    const ltcgGain = Math.max(0, after121 - unrecaptured1250Gain);
    return {
      realizedGain,
      section121Exclusion,
      unrecaptured1250Gain,
      collectibleGain: 0,
      ltcgGain,
      totalTaxableGain: after121,
    };
  }

  if (property.type === "other_major_asset" && property.isCollectible) {
    return {
      realizedGain,
      section121Exclusion: 0,
      unrecaptured1250Gain: 0,
      collectibleGain: after121,
      ltcgGain: 0,
      totalTaxableGain: after121,
    };
  }

  return {
    realizedGain,
    section121Exclusion,
    unrecaptured1250Gain: 0,
    collectibleGain: 0,
    ltcgGain: after121,
    totalTaxableGain: after121,
  };
}

export function calcIrmaaPerPerson(
  magi: number,
  isMFJ: boolean,
  premYear: number,
  inf: number
): { surcharge: number; tierIdx: number; nextThreshold: number } {
  const key = isMFJ ? "mfj" : "single";
  const use2027Base = premYear >= 2027;
  const tiers = use2027Base ? IRMAA_2027[key] : IRMAA_2026[key];
  const idx = use2027Base ? Math.pow(1 + inf, Math.max(0, premYear - 2027)) : 1;

  let surcharge = 0;
  let tierIdx = 0;
  let nextThreshold = Infinity;
  for (let i = 0; i < tiers.length; i++) {
    const [thrBase, amtBase, fixed] = tiers[i];
    const thr = thrBase === Infinity ? Infinity : fixed ? thrBase : thrBase * idx;
    if (magi <= thr) {
      surcharge = amtBase * idx;
      tierIdx = i;
      nextThreshold = thr;
      break;
    }
  }
  return { surcharge, tierIdx, nextThreshold };
}

export function getIrmaaThresholds(isMFJ: boolean, premYear: number, inf: number): number[] {
  const key = isMFJ ? "mfj" : "single";
  const use2027Base = premYear >= 2027;
  const tiers = use2027Base ? IRMAA_2027[key] : IRMAA_2026[key];
  const idx = use2027Base ? Math.pow(1 + inf, Math.max(0, premYear - 2027)) : 1;
  return tiers
    .slice(0, -1)
    .map(([thrBase, , fixed]) => (fixed ? thrBase : Math.round(thrBase * idx)));
}

export function calcTaxableSS(ssGross: number, otherAgi: number, isMFJ: boolean): number {
  if (ssGross <= 0) return 0;
  const prov = otherAgi + 0.5 * ssGross;
  const t1 = isMFJ ? 32000 : 25000;
  const t2 = isMFJ ? 44000 : 34000;
  if (prov <= t1) return 0;
  if (prov <= t2) return Math.min(0.5 * ssGross, 0.5 * (prov - t1));
  const base = Math.min(0.5 * ssGross, 0.5 * (t2 - t1));
  return Math.min(0.85 * ssGross, base + 0.85 * (prov - t2));
}

export function ssFullRetirementAge(birthYear: number): number {
  if (birthYear <= 1954) return 66;
  if (birthYear >= 1960) return 67;
  return 66 + (birthYear - 1954) * (2 / 12);
}

export function ssBenefitAtClaimAge(fraBenefit: number, claimAge: number, fra: number = 67): number {
  if (fraBenefit <= 0) return 0;
  const diff = claimAge - fra;
  if (diff >= 0) return fraBenefit * (1 + diff * 0.08);
  const months = Math.round(-diff * 12);
  const red =
    months <= 36
      ? months * (5 / 900)
      : 36 * (5 / 900) + (months - 36) * (5 / 1200);
  return fraBenefit * Math.max(0, 1 - red);
}

export function ssSpousalExcessAtClaimAge(
  spousalExcess: number,
  claimAge: number,
  fra: number = 67
): number {
  if (spousalExcess <= 0) return 0;
  const monthsEarly = Math.max(0, Math.round((fra - claimAge) * 12));
  if (monthsEarly === 0) return spousalExcess;
  const red =
    monthsEarly <= 36
      ? monthsEarly * (25 / 3600)
      : 36 * (25 / 3600) + (monthsEarly - 36) * (5 / 1200);
  return spousalExcess * Math.max(0, 1 - red);
}

export function calcSocialSecurityYear(params: {
  isCouple: boolean;
  aliveA: boolean;
  aliveB: boolean;
  ageA: number;
  ageB: number;
  birthYearA: number;
  birthYearB: number;
  deathAgeA: number;
  deathAgeB: number;
  piaA: number;
  piaB: number;
  claimAgeA: number;
  claimAgeB: number;
  idx: number;
}): number {
  const {
    isCouple,
    aliveA,
    aliveB,
    ageA,
    ageB,
    birthYearA,
    birthYearB,
    deathAgeA,
    deathAgeB,
    piaA,
    piaB,
    claimAgeA,
    claimAgeB,
    idx,
  } = params;

  const fraA = ssFullRetirementAge(birthYearA);
  const fraB = ssFullRetirementAge(birthYearB);
  const ownA = ssBenefitAtClaimAge(piaA, claimAgeA, fraA);
  const ownB = isCouple ? ssBenefitAtClaimAge(piaB, claimAgeB, fraB) : 0;

  if (!isCouple) {
    return aliveA && ageA >= claimAgeA ? ownA * idx : 0;
  }

  if (aliveA && aliveB) {
    const claimedA = ageA >= claimAgeA;
    const claimedB = ageB >= claimAgeB;
    const excessA = Math.max(0, 0.5 * piaB - piaA);
    const excessB = Math.max(0, 0.5 * piaA - piaB);
    const totA = claimedA
      ? ownA + (claimedB ? ssSpousalExcessAtClaimAge(excessA, claimAgeA, fraA) : 0)
      : 0;
    const totB = claimedB
      ? ownB + (claimedA ? ssSpousalExcessAtClaimAge(excessB, claimAgeB, fraB) : 0)
      : 0;
    return (totA + totB) * idx;
  }

  // Surviving spouse (RIB-LIM 82.5% PIA floor per SSA POMS RS 00615.320)
  const survivorIsA = aliveA && !aliveB;
  const ageS = survivorIsA ? ageA : ageB;
  const ownS = survivorIsA ? ownA : ownB;
  const claimAgeS = survivorIsA ? claimAgeA : claimAgeB;
  const piaD = survivorIsA ? piaB : piaA;
  const claimAgeD = survivorIsA ? claimAgeB : claimAgeA;
  const fraD = survivorIsA ? fraB : fraA;
  const ageDAtDeath = survivorIsA ? deathAgeB : deathAgeA;

  let deceasedSurvivorBase = 0;
  if (piaD > 0) {
    if (ageDAtDeath < claimAgeD) {
      deceasedSurvivorBase =
        ageDAtDeath < fraD
          ? piaD
          : ssBenefitAtClaimAge(piaD, Math.min(70, ageDAtDeath), fraD);
    } else {
      const actualD = ssBenefitAtClaimAge(piaD, claimAgeD, fraD);
      deceasedSurvivorBase = Math.max(actualD, 0.825 * piaD);
    }
  }

  const ownIfClaimed = ageS >= claimAgeS ? ownS : 0;
  let survBenefit = 0;
  if (ageS >= 60 && deceasedSurvivorBase > 0) {
    const factor =
      ageS >= 67 ? 1 : 0.715 + 0.285 * Math.max(0, Math.min(1, (ageS - 60) / 7));
    survBenefit = deceasedSurvivorBase * factor;
  }
  return Math.max(ownIfClaimed, survBenefit) * idx;
}

// ACA Applicable Percentage (Rev. Proc. 2025-25 for 2026; Rev. Proc. 2026-26 for 2027+)
export function getAcaApplicablePct(fplPct: number, coverageYear: number): number {
  const table = coverageYear <= 2026 ? ACA_APP_PCT_2026 : ACA_APP_PCT_2027;
  if (fplPct > 400) return Infinity;
  for (const [low, high, initRate, finalRate] of table) {
    if (fplPct <= high) {
      if (high === low || initRate === finalRate) return initRate;
      const clamped = Math.max(low, fplPct);
      const frac = (clamped - low) / (high - low);
      return initRate + frac * (finalRate - initRate);
    }
  }
  return table[table.length - 1][3];
}

// Age-rated default SLCSP per covered adult (today's 2026 dollars)
export function estimateAgeRatedSlcsp(age: number): number {
  if (age < 55) return 9600;
  if (age < 60) return 11400;
  return 13800;
}

export interface AcaPtcResult {
  fpl: number;
  fpl400: number;
  fplPct: number;
  appPct: number;
  ptc: number;
  netPremium: number;
  overCliff: boolean;
  inMedicaidRange: boolean;
  below100Fpl: boolean;
  lostCreditAtCliff: number;
}

export function calcAcaPtc(params: {
  acaMagi: number;
  stateCode: string;
  householdSize: number;
  coverageYear: number;
  slcspAnnual: number;
  planPremiumAnnual: number;
  inf?: number;
}): AcaPtcResult {
  const {
    acaMagi,
    stateCode,
    householdSize,
    coverageYear,
    slcspAnnual,
    planPremiumAnnual,
    inf = 0.025,
  } = params;
  const fpl = getAcaFpl(stateCode, householdSize, coverageYear, inf);
  const fpl400 = fpl * 4;
  const fplPct = fpl > 0 ? (acaMagi / fpl) * 100 : 999;
  const isExpansion = MEDICAID_EXPANSION_STATES.has(stateCode);
  const below100Fpl = fplPct < 100;
  const inMedicaidRange = isExpansion && fplPct < 138;
  const overCliff = acaMagi > fpl400;

  const appPct400 = getAcaApplicablePct(400, coverageYear);
  const ptcAt400 = Math.max(0, Math.min(planPremiumAnnual, slcspAnnual - fpl400 * appPct400));

  if (below100Fpl || overCliff) {
    return {
      fpl,
      fpl400,
      fplPct,
      appPct: overCliff ? Infinity : 0,
      ptc: 0,
      netPremium: Math.max(0, planPremiumAnnual),
      overCliff,
      inMedicaidRange,
      below100Fpl,
      lostCreditAtCliff: overCliff ? ptcAt400 : 0,
    };
  }

  const appPct = getAcaApplicablePct(fplPct, coverageYear);
  const expectedContrib = acaMagi * appPct;
  const ptc = Math.max(0, Math.min(planPremiumAnnual, slcspAnnual - expectedContrib));
  const netPremium = Math.max(0, planPremiumAnnual - ptc);
  return {
    fpl,
    fpl400,
    fplPct,
    appPct,
    ptc,
    netPremium,
    overCliff: false,
    inMedicaidRange,
    below100Fpl: false,
    lostCreditAtCliff: 0,
  };
}

// Self-Employment Tax (IRC §1401, §1402(a)(12), §164(f))
export function calcSelfEmploymentTax(params: {
  seIncome: number;
  w2Wages: number;
  year: number;
  isMFJ: boolean;
  otherSpouseEarned?: number;
  inf?: number;
}): { seTax: number; halfSeDeduction: number; addlMedicareTax: number } {
  const { seIncome, w2Wages, year, isMFJ, otherSpouseEarned = 0, inf = 0.025 } = params;
  if (seIncome <= 0) return { seTax: 0, halfSeDeduction: 0, addlMedicareTax: 0 };
  const netSe = 0.9235 * seIncome;
  const wageBase = getSsWageBase(year, inf);
  const remOasdi = Math.max(0, wageBase - Math.max(0, w2Wages));
  const oasdiTax = Math.min(netSe, remOasdi) * 0.124;
  const medicareTax = netSe * 0.029;
  const baseSeTax = oasdiTax + medicareTax;
  const halfSeDeduction = 0.5 * baseSeTax;

  // 0.9% Additional Medicare Tax above $250k MFJ / $200k Single on combined W-2 + net SE
  const addlThr = isMFJ ? 250000 : 200000;
  const baseOther = Math.max(0, w2Wages) + Math.max(0, otherSpouseEarned);
  const excessOverThr = Math.max(0, baseOther + netSe - addlThr) - Math.max(0, baseOther - addlThr);
  const addlMedicareTax = Math.max(0, excessOverThr) * 0.009;

  return {
    seTax: baseSeTax + addlMedicareTax,
    halfSeDeduction,
    addlMedicareTax,
  };
}

// OBBBA Senior Deduction ($6,000 per 65+ person, 2025-2028 unless extended)
export function calcSeniorDeduction(
  magi: number,
  isMFJ: boolean,
  seniors65Count: number,
  year: number,
  seniorSunset2028: boolean
): number {
  if (seniors65Count <= 0) return 0;
  if (year > 2028 && seniorSunset2028) return 0;
  const start = isMFJ ? 150000 : 75000;
  const perPerson = Math.max(0, 6000 - 0.06 * Math.max(0, magi - start));
  return perPerson * seniors65Count;
}

// IRS Form 8606 Pro-Rata Rule (per person)
export function calcProRataConversion(params: {
  basis: number;
  yearEndRemainingValue: number;
  amountConverted: number;
}): { taxableShare: number; nontaxableAmount: number; taxableAmount: number; remainingBasis: number } {
  const { basis, yearEndRemainingValue, amountConverted } = params;
  const totalPool = yearEndRemainingValue + amountConverted;
  if (totalPool <= 0 || amountConverted <= 0) {
    return { taxableShare: 1, nontaxableAmount: 0, taxableAmount: 0, remainingBasis: Math.max(0, basis) };
  }
  const nontaxableShare = Math.min(1, Math.max(0, basis) / totalPool);
  const taxableShare = 1 - nontaxableShare;
  const nontaxableAmount = amountConverted * nontaxableShare;
  const taxableAmount = amountConverted * taxableShare;
  const remainingBasis = Math.max(0, basis - nontaxableAmount);
  return { taxableShare, nontaxableAmount, taxableAmount, remainingBasis };
}

/** Form 8606 annual pro-rata calculation using year-end post-growth remaining IRA FMV (Line 6+7+8).
 *  QCDs are excluded from totalNonQcdDist because IRC §408(d)(8)(B) draws QCDs from pre-tax dollars first. */
export function calcForm8606AnnualProRata(params: {
  basisStart: number;
  tradRemainingBeforeGrowth: number;
  totalNonQcdDistAndConv: number;
  ret: number;
}): { taxableShare: number; nontaxableAmount: number; taxableAmount: number; remainingBasis: number } {
  const yearEndRemainingValue = Math.max(0, params.tradRemainingBeforeGrowth) * (1 + params.ret);
  return calcProRataConversion({
    basis: params.basisStart,
    yearEndRemainingValue,
    amountConverted: params.totalNonQcdDistAndConv,
  });
}

export interface StateTaxExtras {
  taxableSS?: number;
  seniors65Count?: number;
  adults55To64Count?: number;
  /** Long-term real estate capital gain excluded from WA cap gains & WA 2028 9.9% tax per RCW 82.87.050 & ESSB 6346 §302 */
  realEstateLtcg?: number;
  /** State-tax-exempt pension amount (subtracted in OR, CA, AZ, ID, CO) */
  stateExemptPension?: number;
  /** CA HSA non-conformity addback (contributions + estimated earnings) */
  caHsaAddback?: number;
}

const ZERO_INCOME_TAX_STATES = new Set(["NV", "TX", "FL", "WY", "SD", "TN", "AK", "NH"]);

export function calcStateIncomeTax(
  stateName: string,
  agi: number,
  ltcg: number,
  isMFJ: boolean,
  year: number,
  waTaxActive: boolean,
  idx: number,
  extras?: StateTaxExtras
): { incTax: number; cgTax: number; wa99: number } {
  const code = normalizeStateCode(stateName);
  const taxableSS = Math.max(0, extras?.taxableSS ?? 0);
  const realEstateLtcg = Math.max(0, Math.min(ltcg, extras?.realEstateLtcg ?? 0));
  const stateExemptPension = Math.max(0, extras?.stateExemptPension ?? 0);
  const caHsaAddback = Math.max(0, extras?.caHsaAddback ?? 0);

  if (!code || ZERO_INCOME_TAX_STATES.has(code)) {
    return { incTax: 0, cgTax: 0, wa99: 0 };
  }

  if (code === "WA") {
    // RCW 82.87.050(1): real estate transfers are exempt from WA capital gains excise tax
    const nonReLtcg = Math.max(0, ltcg - realEstateLtcg);
    const waCgDed = 290000 * idx;
    const taxableCg = Math.max(0, nonReLtcg - waCgDed);
    const cgTax =
      taxableCg <= 1000000
        ? taxableCg * 0.07
        : 1000000 * 0.07 + (taxableCg - 1000000) * 0.099;
    let wa99 = 0;
    // ESSB 6346 §302(1) & §302(3): long-term real estate gains are excluded from the WA 2028 9.9% income tax base
    const wa99Base = Math.max(0, agi - realEstateLtcg);
    if (waTaxActive && year >= 2028 && wa99Base > 1000000) {
      const raw99 = (wa99Base - 1000000) * 0.099;
      wa99 = Math.max(0, raw99 - cgTax); // nonrefundable credit for WA cap gains tax paid
    }
    return { incTax: wa99, cgTax, wa99 };
  }

  if (code === "OR") {
    // Tax Foundation 2026: OR std ded $2,910 single / $5,820 MFJ; SS exempt; 4.75% / 6.75% / 8.75% / 9.9%
    const std = (isMFJ ? 5820 : 2910) * idx;
    const ti = Math.max(0, agi - taxableSS - stateExemptPension - std);
    const bands: [number, number][] = isMFJ
      ? [
          [8800, 0.0475],
          [22100, 0.0675],
          [250000, 0.0875],
          [Infinity, 0.099],
        ]
      : [
          [4400, 0.0475],
          [11050, 0.0675],
          [125000, 0.0875],
          [Infinity, 0.099],
        ];
    return { incTax: calcGraduatedTax(ti, bands, idx), cgTax: 0, wa99: 0 };
  }

  if (code === "CA") {
    // Tax Foundation 2026 CA brackets (John's v1.2 Domain Spec §4.3 notes); SS exempt
    const std = (isMFJ ? 11412 : 5706) * idx;
    const ti = Math.max(0, agi + caHsaAddback - taxableSS - stateExemptPension - std);
    const bands: [number, number][] = isMFJ
      ? [
          [22158, 0.01],
          [52528, 0.02],
          [82904, 0.04],
          [115084, 0.06],
          [145448, 0.08],
          [742958, 0.093],
          [891542, 0.103],
          [1000000, 0.113],
          [1485906, 0.123],
          [Infinity, 0.133],
        ]
      : [
          [11079, 0.01],
          [26264, 0.02],
          [41452, 0.04],
          [57542, 0.06],
          [72724, 0.08],
          [371479, 0.093],
          [445771, 0.103],
          [742953, 0.113],
          [1000000, 0.123],
          [Infinity, 0.133],
        ];
    return { incTax: calcGraduatedTax(ti, bands, idx), cgTax: 0, wa99: 0 };
  }

  if (code === "AZ") {
    // Flat 2.5%; SS exempt; 25% of net long-term capital gain subtracted; federal std ded applies
    const std = (isMFJ ? 32200 : 16100) * idx;
    const azLtcgSub = ltcg * 0.25;
    const ti = Math.max(0, agi - taxableSS - stateExemptPension - azLtcgSub - std);
    return { incTax: ti * 0.025, cgTax: 0, wa99: 0 };
  }

  if (code === "ID") {
    // Flat 5.3% (HB 40); SS exempt; federal std ded applies
    const std = (isMFJ ? 32200 : 16100) * idx;
    const ti = Math.max(0, agi - taxableSS - stateExemptPension - std);
    return { incTax: ti * 0.053, cgTax: 0, wa99: 0 };
  }

  if (code === "CO") {
    // Flat 4.40%; federal std ded; age 65+: SS fully subtractable + pension/IRA subtraction up to $24k/person
    // (reduced by SS subtracted); age 55-64: $20k cap per person.
    const std = (isMFJ ? 32200 : 16100) * idx;
    const s65 = extras?.seniors65Count ?? 0;
    const s55 = extras?.adults55To64Count ?? 0;
    const ssSub = s65 > 0 ? taxableSS : 0;
    const remCap65 = Math.max(0, s65 * 24000 - ssSub);
    const cap55 = s55 * 20000;
    const otherRetSub = Math.min(Math.max(0, agi - taxableSS - ltcg), remCap65 + cap55);
    const ti = Math.max(0, agi - ssSub - otherRetSub - stateExemptPension - std);
    return { incTax: ti * 0.044, cgTax: 0, wa99: 0 };
  }

  return { incTax: 0, cgTax: 0, wa99: 0 };
}

export function calcHeir10YearTax(params: {
  endTrad: number;
  endHsa?: number;
  fedEstateNom: number;
  grossEstateNom: number;
  heirFedRatePct: number;
  heirStateRatePct: number;
  beneficiaryCount: number;
  endIdx: number;
}): { heirTaxNom: number; effectiveFedRate: number; annualPerHeir: number } {
  const {
    endTrad,
    endHsa = 0,
    fedEstateNom,
    grossEstateNom,
    heirFedRatePct,
    heirStateRatePct,
    beneficiaryCount,
    endIdx,
  } = params;

  const hsaVal = Math.max(0, endHsa || 0);
  if (endTrad <= 0 && hsaVal <= 0) {
    return { heirTaxNom: 0, effectiveFedRate: heirFedRatePct / 100, annualPerHeir: 0 };
  }

  const n = Math.max(1, Math.round(beneficiaryCount || 1));
  const heirFed = Math.max(0, Math.min(0.37, heirFedRatePct / 100));
  const heirSt = Math.max(0, heirStateRatePct / 100);

  const fedEstateShareOnTrad =
    fedEstateNom > 0 && grossEstateNom > 0 ? fedEstateNom * (endTrad / grossEstateNom) : 0;
  const heirTaxableTrad = Math.max(0, endTrad - fedEstateShareOnTrad);
  const annualPerHeir = heirTaxableTrad / n / 10;

  const singleTable = FED_BRACKETS_2026.single;
  let baseTaxable = 0;
  let prevTop = 0;
  for (const [top26, rate] of singleTable) {
    if (rate >= heirFed - 0.001) {
      baseTaxable = prevTop * endIdx;
      break;
    }
    prevTop = top26 === Infinity ? prevTop : top26;
  }

  const taxAtBase = calcFedOrdTax(baseTaxable, false, endIdx).tax;
  const taxWithDist = calcFedOrdTax(baseTaxable + annualPerHeir, false, endIdx).tax;
  const stackedFedTaxPerYearPerHeir = Math.max(annualPerHeir * heirFed, taxWithDist - taxAtBase);
  const totalFedTax = endTrad > 0 ? stackedFedTaxPerYearPerHeir * 10 * n : 0;
  const totalStateTax = Math.max(0, endTrad) * heirSt;

  // IRC §223(f)(8): non-spouse heir owes single-year ordinary income tax on full HSA FMV
  const fedEstateShareOnHsa =
    hsaVal > 0 && fedEstateNom > 0 && grossEstateNom > 0
      ? fedEstateNom * (hsaVal / grossEstateNom)
      : 0;
  const taxableHsaFed = Math.max(0, hsaVal - fedEstateShareOnHsa);
  const hsaHeirTax = taxableHsaFed * heirFed + hsaVal * heirSt;

  return {
    heirTaxNom: totalFedTax + totalStateTax + hsaHeirTax,
    effectiveFedRate: heirTaxableTrad > 0 ? totalFedTax / heirTaxableTrad : heirFed,
    annualPerHeir,
  };
}

export interface YearTaxInput {
  ordNoSS: number;
  ssGross: number;
  ltcg: number;
  unrecaptured1250?: number;
  collectibleGain?: number;
  realEstateLtcg?: number;
  isMFJ: boolean;
  bracketKey?: BracketKey;
  year: number;
  idx: number;
  /** Index for published state tax parameters, anchored to 2026. */
  taxIdx?: number;
  inf: number;
  seniors65Count: number;
  adults55To64Count?: number;
  seniorSunset2028: boolean;
  stateName: string;
  waTaxActive: boolean;
  enrolledInPlus2: number;
  isMFJPlus2: boolean;
  priorIrmaaPaid?: number;
  earlyPenalty?: number;
  extraStateTax?: number;
  stateExemptPension?: number;
  caHsaAddback?: number;
  seTax?: number;
}

export interface YearTaxResult {
  agi: number;
  taxableSS: number;
  totalDed: number;
  seniorDed: number;
  taxableOrd: number;
  fedOrdTax: number;
  fedBracket: number;
  ltcgTax: number;
  niit: number;
  stateIncTax: number;
  stateCgTax: number;
  wa99: number;
  irmaaCaused: number;
  priorIrmaaPaid: number;
  earlyPenalty: number;
  extraStateTax: number;
  irmaaTierIdx: number;
  irmaaNextThr: number;
  totalTaxNoIrmaa: number;
  totalTaxWithIrmaa: number;
}

export function calcTotalYearTax(params: YearTaxInput): YearTaxResult {
  const {
    ordNoSS,
    ssGross,
    ltcg,
    unrecaptured1250 = 0,
    collectibleGain = 0,
    realEstateLtcg = 0,
    isMFJ,
    bracketKey,
    year,
    idx,
    taxIdx,
    inf,
    seniors65Count,
    adults55To64Count = 0,
    seniorSunset2028,
    stateName,
    waTaxActive,
    enrolledInPlus2,
    isMFJPlus2,
    priorIrmaaPaid = 0,
    earlyPenalty = 0,
    extraStateTax = 0,
    stateExemptPension = 0,
    caHsaAddback = 0,
    seTax = 0,
  } = params;

  const key = bracketKey ?? (isMFJ ? "mfj" : "single");
  const totalCapGains = ltcg + unrecaptured1250 + collectibleGain;
  const taxableSS = calcTaxableSS(ssGross, ordNoSS + totalCapGains, isMFJ);
  const agi = ordNoSS + taxableSS + totalCapGains;
  const law = federalLawParams(year, idx, inf);
  const stdBase = law.std[key] * law.idx;
  const ageAdd = seniors65Count * law.ageAdd[key] * law.idx;
  const seniorDed = calcSeniorDeduction(agi, isMFJ, seniors65Count, year, seniorSunset2028);
  const totalDed = stdBase + ageAdd + seniorDed;
  const taxableOrd = Math.max(0, ordNoSS + taxableSS - totalDed);
  const fedOrd = calcFedOrdTax(taxableOrd, isMFJ, idx, key, year, inf);

  // Unused standard/age/senior deduction offsets capital gains
  let unusedDed = Math.max(0, totalDed - (ordNoSS + taxableSS));
  const taxableLtcg = Math.max(0, ltcg - unusedDed);
  unusedDed = Math.max(0, unusedDed - ltcg);
  const taxable1250 = Math.max(0, unrecaptured1250 - unusedDed);
  unusedDed = Math.max(0, unusedDed - unrecaptured1250);
  const taxableCollectible = Math.max(0, collectibleGain - unusedDed);

  const ltcgTaxRegular = calcLtcgTax(taxableLtcg, taxableOrd, isMFJ, idx, key, year, inf);
  const tax1250 = calcCappedGainTax(taxable1250, 0.25, taxableOrd + taxableLtcg, isMFJ, idx, key, year, inf);
  const taxCollectible = calcCappedGainTax(
    taxableCollectible,
    0.28,
    taxableOrd + taxableLtcg + taxable1250,
    isMFJ,
    idx,
    key,
    year,
    inf
  );
  const ltcgTax = ltcgTaxRegular + tax1250 + taxCollectible;

  const niitThr = isMFJ ? 250000 : 200000;
  const niit = totalCapGains > 0 && agi > niitThr ? Math.min(totalCapGains, agi - niitThr) * 0.038 : 0;

  const st = calcStateIncomeTax(stateName, agi, totalCapGains, isMFJ, year, waTaxActive, taxIdx ?? Math.pow(1 + inf, Math.max(0, year - 2026)), {
    taxableSS,
    seniors65Count,
    adults55To64Count,
    realEstateLtcg,
    stateExemptPension,
    caHsaAddback,
  });

  let irmaaCaused = 0;
  let irmaaTierIdx = 0;
  let irmaaNextThr = Infinity;
  if (enrolledInPlus2 > 0) {
    const ir = calcIrmaaPerPerson(agi, isMFJPlus2, year + 2, inf);
    irmaaCaused = ir.surcharge * enrolledInPlus2;
    irmaaTierIdx = ir.tierIdx;
    irmaaNextThr = ir.nextThreshold;
  }

  const totalTaxNoIrmaa = fedOrd.tax + ltcgTax + niit + st.incTax + st.cgTax + extraStateTax + earlyPenalty + seTax;
  const totalTaxWithIrmaa = totalTaxNoIrmaa + irmaaCaused + priorIrmaaPaid;

  return {
    agi,
    taxableSS,
    totalDed,
    seniorDed,
    taxableOrd,
    fedOrdTax: fedOrd.tax,
    fedBracket: fedOrd.rate,
    ltcgTax,
    niit,
    stateIncTax: st.incTax,
    stateCgTax: st.cgTax,
    wa99: st.wa99,
    irmaaCaused,
    priorIrmaaPaid,
    earlyPenalty,
    extraStateTax,
    irmaaTierIdx,
    irmaaNextThr,
    totalTaxNoIrmaa,
    totalTaxWithIrmaa,
  };
}
