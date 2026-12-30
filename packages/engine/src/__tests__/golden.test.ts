import { describe, expect, it } from "vitest";
import {
  calcFedOrdTax,
  calcIrmaaPerPerson,
  calcLtcgTax,
  calcProRataConversion,
  calcSeniorDeduction,
  calcStateIncomeTax,
  calcTaxableSS,
  calcWaEstateTaxByDate,
  computeModel,
  defaultState,
} from "../index.js";

describe("PRD Golden Tests (REQ-NFR-01 — all 10)", () => {
  it("Golden 1: MFJ 2026 taxable income $300,000 ordinary bracket tax", () => {
    // 24800*0.10 + (100800-24800)*0.12 + (211400-100800)*0.22 + (300000-211400)*0.24
    // = 2480 + 9120 + 24332 + 21264 = 57,196
    const res = calcFedOrdTax(300000, true, 1);
    expect(res.tax).toBeCloseTo(57196, 2);
    expect(res.rate).toBe(0.24);
  });

  it("Golden 2: Single 2027 IRMAA MAGI $141,001 -> tier 2 surcharge ($2,989.20/yr)", () => {
    // 2027 CMS Single: tier 0 <= $112k, tier 1 <= $141k, tier 2 <= $177k ($209.40 + $39.70)/mo * 12 = $2,989.20
    const res = calcIrmaaPerPerson(141001, false, 2027, 0.025);
    expect(res.tierIdx).toBe(2);
    expect(res.surcharge).toBeCloseTo(2989.2, 2);
  });

  it("Golden 3: MFJ Social Security taxation across both tiers ($32k / $44k)", () => {
    // Below tier 1 ($32k): $0 taxable
    expect(calcTaxableSS(40000, 10000, true)).toBe(0);
    // Between tier 1 and tier 2: provisional = 18000 + 20000 = 38000 -> 50%*(38000-32000) = $3,000
    expect(calcTaxableSS(40000, 18000, true)).toBeCloseTo(3000, 2);
    // Above tier 2: provisional = 40000 + 20000 = 60000 -> min(0.85*40000, 6000 + 0.85*(60000-44000)) = 19,600
    expect(calcTaxableSS(40000, 40000, true)).toBeCloseTo(19600, 2);
    // Capped at 85% of SS: provisional = 100000 + 20000 = 120000 -> 0.85 * 40000 = $34,000
    expect(calcTaxableSS(40000, 100000, true)).toBeCloseTo(34000, 2);
  });

  it("Golden 4: OBBBA senior deduction at MAGI $200,000 MFJ, both 65+ -> $6,000", () => {
    // Per person: max(0, 6000 - 0.06*(200000 - 150000)) = 3000; 2 seniors = $6,000
    const ded = calcSeniorDeduction(200000, true, 2, 2026, true);
    expect(ded).toBeCloseTo(6000, 2);
    // Sunsets after 2028 when seniorSunset2028 = true
    expect(calcSeniorDeduction(200000, true, 2, 2029, true)).toBe(0);
    expect(calcSeniorDeduction(200000, true, 2, 2029, false)).toBeCloseTo(6000, 2);
  });

  it("Golden 5: Pro-rata (Form 8606): basis $50,000, total pool $500,000 ($400k remaining + $100k converted) -> 90% taxable", () => {
    const pr = calcProRataConversion({
      basis: 50000,
      yearEndRemainingValue: 400000,
      amountConverted: 100000,
    });
    expect(pr.taxableShare).toBeCloseTo(0.9, 6);
    expect(pr.taxableAmount).toBeCloseTo(90000, 2);
    expect(pr.nontaxableAmount).toBeCloseTo(10000, 2);
    expect(pr.remainingBasis).toBeCloseTo(40000, 2);
  });

  it("Golden 6: WA estate tax death Aug 2026 (post-Jul 1, 2026 table), $2.5M taxable above $3M exclusion -> $315,000", () => {
    // Per WA DOR Jul 1, 2026+ table: $0-1M @10% ($100k) + $1M-2M @14% ($140k) + $2M-2.5M @15% ($75k) = $315,000
    // (Note: PRD prose had a typo writing 15% * $1.5M instead of 15% * $0.5M over $2M; statutory DOR table is $240k + 15% over $2M.)
    const res = calcWaEstateTaxByDate(5500000, { year: 2026, month: 8 });
    expect(res.exclusion).toBe(3000000);
    expect(res.topRate).toBe(0.20);
    expect(res.tax).toBeCloseTo(315000, 2);
  });

  it("Golden 7: WA estate tax death Mar 2026 (pre-Jul 1, 2026 table) uses 35% top-rate table & $3,076,000 exclusion", () => {
    const mar = calcWaEstateTaxByDate(15076000, { year: 2026, month: 3 });
    const aug = calcWaEstateTaxByDate(15000000, { year: 2026, month: 8 });
    expect(mar.exclusion).toBe(3076000);
    expect(mar.topRate).toBe(0.35);
    // Taxable = $12M -> $1,930,000 + 35% * ($12M - $9M) = $2,980,000
    expect(mar.tax).toBeCloseTo(2980000, 2);
    expect(mar.tax).toBeGreaterThan(aug.tax);
  });

  it("Golden 8: LTCG bump zone — ordinary taxable income below 0% ceiling ($98,900 MFJ) stacks gains at 0% then 15%", () => {
    // Ordinary taxable = $60,000, LTCG = $80,000 -> first $38,900 at 0%, remaining $41,100 at 15% = $6,165
    const tax = calcLtcgTax(80000, 60000, true, 1);
    expect(tax).toBeCloseTo(41100 * 0.15, 2);
    // Adding $10k of ordinary income pushes $10k of LTCG from 0% into 15% (+$1,500 bump)
    const taxAfterOrd = calcLtcgTax(80000, 70000, true, 1);
    expect(taxAfterOrd - tax).toBeCloseTo(1500, 2);
  });

  it("Golden 9: Widow's penalty — survivor year switches from MFJ to Single thresholds", () => {
    const m = computeModel(defaultState());
    const sched = m.runs.stay_wa.schedule;
    const deathYearA = 1964 + 92; // 2056
    const lastJoint = sched.find((r) => r.year === deathYearA);
    const firstSurvivor = sched.find((r) => r.year === deathYearA + 1);
    expect(lastJoint?.isMFJ).toBe(true);
    expect(firstSurvivor?.isMFJ).toBe(false);
  });

  it("Golden 10: WA 2028 income tax AGI $1.3M -> $29,700 in force, $0 when struck down", () => {
    const inForce = calcStateIncomeTax("Washington", 1300000, 0, true, 2028, true, 1);
    const struck = calcStateIncomeTax("Washington", 1300000, 0, true, 2028, false, 1);
    expect(inForce.wa99).toBeCloseTo(29700, 2);
    expect(inForce.incTax).toBeCloseTo(29700, 2);
    expect(struck.wa99).toBe(0);
    expect(struck.incTax).toBe(0);
  });
});
