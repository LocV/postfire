import type { TaxLawChangelogEntry, TaxParameterMetadata } from "./types.js";

export const ENGINE_VERSION = "1.4.0";
export const TAX_PARAMS_VERSION = "2027.01.0";
export const LEGACY_V11_TAX_PARAMS_VERSION = "2026.12.0";
export const LEGACY_DEFAULT_START_YEAR = 2026;
export const LAST_ENACTED_TAX_YEAR = 2027;

export function getDefaultPlanStartYear(now?: Date): number {
  const year = (now ?? new Date()).getFullYear();
  return Number.isFinite(year) && year >= LEGACY_DEFAULT_START_YEAR ? year : LEGACY_DEFAULT_START_YEAR;
}

export function isProjectedStartYear(startYear: number): boolean {
  return startYear > LAST_ENACTED_TAX_YEAR;
}

export function formatPlanStartYearNote(startYear: number): string {
  if (isProjectedStartYear(startYear)) {
    return `Plan starts in ${startYear}. Figures for ${startYear} and later are projections based on ${LAST_ENACTED_TAX_YEAR} tax rules and assumed inflation.`;
  }
  return `Plan starts in ${startYear}. Uses published ${startYear} tax figures. Later years are projected with assumed inflation.`;
}


export function parseTaxParamsVersion(v: string | undefined | null): [number, number, number] {
  if (!v) return [2026, 12, 0];
  if (v === "2026.12-obbba-wa6346") return [2026, 12, 0];
  const m = String(v).match(/^(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!m) return [2026, 12, 0];
  return [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
}

export function compareTaxParamsVersions(a: string | undefined | null, b: string | undefined | null): number {
  const pa = parseTaxParamsVersion(a);
  const pb = parseTaxParamsVersion(b);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

export const TAX_PARAMS_CHANGELOG: TaxLawChangelogEntry[] = [
  {
    version: "2026.12.1",
    effectiveDate: "2027-01-01",
    title: "Washington real estate excise tax thresholds rise",
    summary:
      "For sales on or after Jan 1, 2027, WA state real estate excise tax brackets start at $551,000, $1,551,000, and $3,051,000 (up from $525,000, $1,525,000, and $3,025,000). Rates are unchanged.",
    details: [
      "WA state real estate excise tax thresholds effective Jan 1, 2027: $551k / $1,551k / $3,051k (1.1% / 1.28% / 2.75% / 3.0%).",
      "WA nonresident estate tax apportionment updated to gross value of property located in Washington divided by gross worldwide estate (RCW 83.100.040(2)(b)).",
      "Enacted law modeled unconditionally, including WA's 2028 9.9% income tax over $1M of income (Washington 2028 income tax law; long-term real estate gains excluded).",
    ],
    affectedJurisdictions: ["WA"],
    impactTag: "wa_reet",
    sourceCitation: "WA DOR, real estate excise tax thresholds effective January 1, 2027 (RCW 82.45.060)",
  },
  {
    version: "2027.01.0",
    effectiveDate: "2027-01-01",
    title: "2027 IRS retirement, HSA, and QCD contribution limits",
    summary:
      "Updated 2027 contribution and giving limits: 401(k) $25,500 ($34,000 at 50+; $37,250 at 60-63), Roth catch-up wage threshold $155,000, IRA $7,500 ($8,600 at 50+), HSA $4,500 self / $9,000 family (+$1,000 at 55+), and QCD $114,000 per person.",
    details: [
      "401(k)/403(b)/457(b) elective deferral rises to $25,500 in 2027 (up from $24,500 in 2026); age 50+ catch-up $8,500; age 60-63 super catch-up $11,750; total defined-contribution cap $75,000.",
      "SECURE 2.0 mandatory Roth catch-up prior-year FICA wage threshold rises from $150,000 (2026) to $155,000 (2027).",
      "HSA limits rise to $4,500 self-only / $9,000 family (+$1,000 catch-up at 55+) in 2027 (up from $4,400 / $8,750 in 2026).",
      "Per-person IRA Qualified Charitable Distribution (QCD) limit rises from $111,000 (2026) to $114,000 (2027).",
    ],
    affectedJurisdictions: ["US"],
    impactTag: "retirement_limits",
    sourceCitation: "IRS IR-2026-136 / Notice 2026-66 & Rev. Proc. 2026-24",
  },
  {
    version: "2027.01.0",
    effectiveDate: "2026-01-01",
    title: "ACA Marketplace 400% poverty-line cliff & 2026-2027 tables",
    summary:
      "Enhanced ACA subsidies expired after 2025. For 2026 and 2027, the statutory 400% federal poverty level cliff and full dollar-for-dollar repayment apply under enacted law.",
    details: [
      "2026 coverage uses 2025 HHS Poverty Guidelines (90 FR 5917): 400% threshold is $62,600 (1-person) / $84,600 (2-person) in contiguous 48 states + DC, with applicable percentages 2.10%-9.96% (Rev. Proc. 2025-25).",
      "2027 coverage uses 2026 HHS Poverty Guidelines (91 FR 1797): 400% threshold is $63,840 (1-person) / $86,560 (2-person) in contiguous 48 states + DC, with applicable percentages 2.15%-10.22% (Rev. Proc. 2026-26).",
      "OBBBA (P.L. 119-21) removed advance premium tax credit repayment caps starting tax year 2026.",
    ],
    affectedJurisdictions: ["US"],
    impactTag: "federal_income",
    sourceCitation: "90 FR 5917, 91 FR 1797, IRS Rev. Proc. 2025-25 & Rev. Proc. 2026-26",
  },
];

export const TAX_LAW_CHANGELOG = TAX_PARAMS_CHANGELOG;

export function getChangelogEntriesBetween(
  fromVersion: string | undefined | null,
  toVersion: string = TAX_PARAMS_VERSION,
  jurisdictions?: string[]
): { relevant: TaxLawChangelogEntry[]; other: TaxLawChangelogEntry[] } {
  const between = TAX_PARAMS_CHANGELOG.filter(
    (e) =>
      compareTaxParamsVersions(fromVersion, e.version) < 0 &&
      compareTaxParamsVersions(e.version, toVersion) <= 0
  );
  if (!jurisdictions || jurisdictions.length === 0) {
    return { relevant: between, other: [] };
  }
  const jSet = new Set(jurisdictions.map((j) => j.toUpperCase()));
  const relevant: TaxLawChangelogEntry[] = [];
  const other: TaxLawChangelogEntry[] = [];
  for (const e of between) {
    const hits = e.affectedJurisdictions.some((j) => j === "US" || jSet.has(j.toUpperCase()));
    if (hits) relevant.push(e);
    else other.push(e);
  }
  return { relevant, other };
}

export const TAX_PARAM_METADATA: TaxParameterMetadata = {
  engineVersion: ENGINE_VERSION,
  paramsVersion: TAX_PARAMS_VERSION,
  verifiedDate: "2026-12-28",
  sources: [
    "IRS Rev. Proc. 2025-32 & IR-2025-103 (2026 brackets, deductions, estate $15M)",
    "IRS Rev. Proc. 2026-35 & IR-2026-133 (2027 brackets, estate $15.48M)",
    "CMS 2026 & 2027 Medicare Parts A & B Premiums and Medicare income-surcharge fact sheets",
    "HHS 2025 & 2026 Federal Poverty Guidelines (90 FR 5917 & 91 FR 1797, used for 2026 & 2027 ACA Marketplace coverage)",
    "Social Security Administration (2026 & 2027 OASDI wage base and retirement benefit rules)",
    "Oregon Revised Statutes Chapter 118 (Oregon estate tax)",
    "WA DOR Estate Tax (RCW 83.100.040), Cap Gains (RCW 82.87), & 2027 real estate excise tax (RCW 82.45.060)",
    "Washington 2028 income tax law (enacted 2028 9.9% income tax >$1M of income; long-term real estate gains excluded)",
    "Tax Foundation 2026 State Individual Income, Estate, Property & Sales Tax Tables",
    "BLS Consumer Expenditure Survey 2025 Annual Release (Oct 29, 2026)",
  ],
  uncertainFlags: [
    {
      id: "wa_2028_income_tax",
      label: "WA 9.9% Income Tax (2028+, >$1M of income)",
      status: "Modeled as enacted law (Washington 2028 income tax law; long-term real estate gains excluded)",
    },
    {
      id: "wa_estate_indexing",
      label: "WA $3M Estate Tax Exclusion",
      status: "Modeled flat at $3,000,000 per WA DOR post-Jul 1, 2026 table",
    },
    {
      id: "obbba_senior_deduction",
      label: "OBBBA $6,000 Senior Deduction (65+)",
      status: "Modeled per statute (scheduled to sunset after 2028)",
    },
  ],
};

// 2026 Federal ordinary income brackets (taxable income) — IRS Rev. Proc. 2025-32
export const FED_BRACKETS_2026: Record<"mfj" | "single" | "hoh", [number, number][]> = {
  mfj: [
    [24800, 0.10],
    [100800, 0.12],
    [211400, 0.22],
    [403550, 0.24],
    [512450, 0.32],
    [768700, 0.35],
    [Infinity, 0.37],
  ],
  single: [
    [12400, 0.10],
    [50400, 0.12],
    [105700, 0.22],
    [201775, 0.24],
    [256225, 0.32],
    [640600, 0.35],
    [Infinity, 0.37],
  ],
  // IRS Rev. Proc. 2025-32, section 4.01, Table 2.
  hoh: [
    [17700, 0.10],
    [67450, 0.12],
    [105700, 0.22],
    [201750, 0.24],
    [256200, 0.32],
    [640600, 0.35],
    [Infinity, 0.37],
  ],
};

export const STD_DEDUCTION_2026 = {
  mfj: 32200,
  single: 16100,
  hoh: 24150,
} as const;

export const AGE_65_ADDITION_2026 = {
  mfj: 1650,
  single: 2050,
  hoh: 2050,
} as const;

// 2027 Federal ordinary income brackets (taxable income) — IRS Rev. Proc. 2026-35 (exact)
export const FED_BRACKETS_2027: Record<"mfj" | "single" | "hoh", [number, number][]> = {
  mfj: [
    [25600, 0.10],
    [104050, 0.12],
    [218250, 0.22],
    [416650, 0.24],
    [529100, 0.32],
    [793650, 0.35],
    [Infinity, 0.37],
  ],
  single: [
    [12800, 0.10],
    [52025, 0.12],
    [109125, 0.22],
    [208325, 0.24],
    [264550, 0.32],
    [661375, 0.35],
    [Infinity, 0.37],
  ],
  // IRS Rev. Proc. 2026-35, Table 2.
  hoh: [
    [18250, 0.10],
    [69650, 0.12],
    [109100, 0.22],
    [208300, 0.24],
    [264550, 0.32],
    [661350, 0.35],
    [Infinity, 0.37],
  ],
};

export const STD_DEDUCTION_2027 = {
  mfj: 33200,
  single: 16600,
  hoh: 24925,
} as const;

export const AGE_65_ADDITION_2027 = {
  mfj: 1700,
  single: 2100,
  hoh: 2100,
} as const;

// 2027 LTCG / Qualified Dividends thresholds (taxable income) — Rev. Proc. 2026-35
export const LTCG_THRESHOLDS_2027 = {
  mfj: { zeroTop: 102100, fifteenTop: 633600 },
  single: { zeroTop: 51050, fifteenTop: 563200 },
  hoh: { zeroTop: 68350, fifteenTop: 598400 },
} as const;

export const QCD_LIMIT_2026 = 111000;
export const QCD_LIMIT_2027 = 114000;

export function getQcdLimit(year: number, inf: number = 0.025): number {
  return year >= 2027
    ? QCD_LIMIT_2027 * Math.pow(1 + inf, year - 2027)
    : QCD_LIMIT_2026 * Math.pow(1 + inf, Math.max(0, year - 2026));
}
export const FED_ESTATE_EXEMPTION_2026 = 15000000;
export const FED_ESTATE_EXEMPTION_2027 = 15480000;

// 2026 LTCG / Qualified Dividends thresholds (taxable income)
export const LTCG_THRESHOLDS_2026 = {
  mfj: { zeroTop: 98900, fifteenTop: 613700 },
  single: { zeroTop: 49450, fifteenTop: 545500 },
  hoh: { zeroTop: 66200, fifteenTop: 579600 },
} as const;

// 2026 Medicare income-surcharge tiers: [maxMagi, annualPartBPlusDPerPerson, isFixedByStatute]
export const IRMAA_2026: Record<"mfj" | "single", [number, number, boolean][]> = {
  mfj: [
    [218000, 0, false],
    [274000, 1148.4, false],
    [342000, 2884.8, false],
    [410000, 4620.0, false],
    [749999, 6355.2, true],
    [Infinity, 6936.0, true],
  ],
  single: [
    [109000, 0, false],
    [137000, 1148.4, false],
    [171000, 2884.8, false],
    [205000, 4620.0, false],
    [499999, 6355.2, true],
    [Infinity, 6936.0, true],
  ],
};

// 2027 CMS Medicare income-surcharge tiers (exact CMS fact sheet figures)
export const IRMAA_2027: Record<"mfj" | "single", [number, number, boolean][]> = {
  mfj: [
    [224000, 0, false],
    [282000, 1189.2, false],
    [354000, 2989.2, false],
    [424000, 4788.0, false],
    [749999, 6586.8, true],
    [Infinity, 7185.6, true],
  ],
  single: [
    [112000, 0, false],
    [141000, 1189.2, false],
    [177000, 2989.2, false],
    [212000, 4788.0, false],
    [499999, 6586.8, true],
    [Infinity, 7185.6, true],
  ],
};

// IRS Uniform Lifetime Table divisors (ages 72-100)
export const ULT_TABLE: Record<number, number> = {
  72: 27.4, 73: 26.5, 74: 25.5, 75: 24.6, 76: 23.7, 77: 22.9, 78: 22.0, 79: 21.1,
  80: 20.2, 81: 19.4, 82: 18.5, 83: 17.7, 84: 16.8, 85: 16.0, 86: 15.2, 87: 14.4,
  88: 13.7, 89: 12.9, 90: 12.2, 91: 11.5, 92: 10.8, 93: 10.1, 94: 9.5, 95: 8.9,
  96: 8.4, 97: 7.8, 98: 7.3, 99: 6.8, 100: 6.4,
};

// WA Estate Tax tables
// Post-July 1, 2026: $3,000,000 exclusion, 10% - 20%
export const WA_ESTATE_BANDS_POST_JUL_2026: [number, number][] = [
  [1000000, 0.10],
  [2000000, 0.14],
  [3000000, 0.15],
  [4000000, 0.16],
  [6000000, 0.18],
  [7000000, 0.19],
  [9000000, 0.195],
  [Infinity, 0.20],
];

// Pre-July 1, 2026 (Jan 1 - Jun 30, 2026): $3,076,000 exclusion, 10% - 35%
export const WA_ESTATE_BANDS_PRE_JUL_2026: [number, number][] = [
  [1000000, 0.10],
  [2000000, 0.15],
  [3000000, 0.17],
  [4000000, 0.19],
  [6000000, 0.23],
  [7000000, 0.26],
  [9000000, 0.30],
  [Infinity, 0.35],
];

// Oregon Estate Tax ($1M exclusion, 10%-16% graduated brackets)
export const OR_ESTATE_BANDS: [number, number][] = [
  [500000, 0.10],
  [1500000, 0.1025],
  [2500000, 0.105],
  [3500000, 0.11],
  [4500000, 0.115],
  [5500000, 0.12],
  [6500000, 0.13],
  [7500000, 0.14],
  [8500000, 0.15],
  [Infinity, 0.16],
];

// WA State Real Estate Excise Tax (RCW 82.45.060)
export const WA_REET_THRESHOLDS_2026: [number, number, number] = [525000, 1525000, 3025000];
export const WA_REET_THRESHOLDS_2027: [number, number, number] = [551000, 1551000, 3051000];
export const WA_REET_RATES: [number, number, number, number] = [0.011, 0.0128, 0.0275, 0.030];


// 2026 & 2027 HSA Limits (IRS Rev. Proc. 2025-19 & Rev. Proc. 2026-24)
export const HSA_LIMITS_2026 = {
  self: 4400,
  family: 8750,
  catchup55: 1000,
} as const;

export const HSA_LIMITS_2027 = {
  self: 4500,
  family: 9000,
  catchup55: 1000,
} as const;

export function getHsaLimits(year: number, inf: number = 0.025): {
  self: number;
  family: number;
  catchup55: number;
} {
  if (year <= 2026) return { ...HSA_LIMITS_2026 };
  if (year === 2027) return { ...HSA_LIMITS_2027 };
  const factor = Math.pow(1 + inf, year - 2027);
  return {
    self: Math.round((HSA_LIMITS_2027.self * factor) / 50) * 50,
    family: Math.round((HSA_LIMITS_2027.family * factor) / 50) * 50,
    catchup55: 1000, // IRC §223(b)(3)(B) is not inflation-indexed
  };
}

// 2026 & 2027 Retirement Plan Contribution Limits (IR-2025-111 / Notice 2025-67; IR-2026-136 / Notice 2026-66)
export const RETIREMENT_LIMITS_2026 = {
  electiveDeferral: 24500,
  catchup50: 8000,
  superCatchup60to63: 11250,
  limit415c: 72000,
  iraBase: 7500,
  iraCatchup50: 1100,
  rothCatchupWageThreshold: 150000,
} as const;

export const RETIREMENT_LIMITS_2027 = {
  electiveDeferral: 25500,
  catchup50: 8500,
  superCatchup60to63: 11750,
  limit415c: 75000,
  iraBase: 7500,
  iraCatchup50: 1100,
  rothCatchupWageThreshold: 155000,
} as const;

export function getRetirementLimits(year: number, inf: number = 0.025) {
  if (year <= 2026) return { ...RETIREMENT_LIMITS_2026 };
  if (year === 2027) return { ...RETIREMENT_LIMITS_2027 };
  const f = Math.pow(1 + inf, year - 2027);
  return {
    electiveDeferral: Math.round((RETIREMENT_LIMITS_2027.electiveDeferral * f) / 500) * 500,
    catchup50: Math.round((RETIREMENT_LIMITS_2027.catchup50 * f) / 500) * 500,
    superCatchup60to63: Math.round((RETIREMENT_LIMITS_2027.superCatchup60to63 * f) / 500) * 500,
    limit415c: Math.round((RETIREMENT_LIMITS_2027.limit415c * f) / 1000) * 1000,
    iraBase: Math.round((RETIREMENT_LIMITS_2027.iraBase * f) / 500) * 500,
    iraCatchup50: Math.round((RETIREMENT_LIMITS_2027.iraCatchup50 * f) / 100) * 100,
    rothCatchupWageThreshold: Math.round((RETIREMENT_LIMITS_2027.rothCatchupWageThreshold * f) / 5000) * 5000,
  };
}

// Social Security OASDI Wage Base (SSA)
export const SS_WAGE_BASE_2026 = 184500;
export const SS_WAGE_BASE_2027 = 192300;

export function getSsWageBase(year: number, inf: number = 0.025): number {
  if (year <= 2026) return SS_WAGE_BASE_2026;
  if (year === 2027) return SS_WAGE_BASE_2027;
  return Math.round((SS_WAGE_BASE_2027 * Math.pow(1 + inf, year - 2027)) / 300) * 300;
}

// HHS Federal Poverty Guidelines (IRC §36B(d)(3)(B): coverage year Y uses year Y-1 guidelines)
// 2025 guidelines (90 FR 5917) -> used for 2026 ACA coverage
export const HHS_FPL_FOR_2026 = {
  contiguous: { base1: 15650, perAddl: 5500 },
  AK: { base1: 19550, perAddl: 6880 },
  HI: { base1: 17990, perAddl: 6330 },
} as const;

// 2026 guidelines (91 FR 1797) -> used for 2027 ACA coverage
export const HHS_FPL_FOR_2027 = {
  contiguous: { base1: 15960, perAddl: 5680 },
  AK: { base1: 19950, perAddl: 7100 },
  HI: { base1: 18360, perAddl: 6530 },
} as const;

export function getAcaFpl(stateCode: string, householdSize: number, coverageYear: number, inf: number = 0.025): number {
  const size = Math.max(1, Math.round(householdSize || 1));
  const region: "AK" | "HI" | "contiguous" =
    stateCode === "AK" ? "AK" : stateCode === "HI" ? "HI" : "contiguous";
  if (coverageYear <= 2026) {
    const t = HHS_FPL_FOR_2026[region];
    return t.base1 + (size - 1) * t.perAddl;
  }
  const t27 = HHS_FPL_FOR_2027[region];
  const base27 = t27.base1 + (size - 1) * t27.perAddl;
  if (coverageYear === 2027) return base27;
  return Math.round((base27 * Math.pow(1 + inf, coverageYear - 2027)) / 10) * 10;
}

// ACA Applicable Percentage Tables (IRC §36B(b)(3)(A)(i)): [minPctFpl, maxPctFpl, initialRate, finalRate]
export const ACA_APP_PCT_2026: readonly [number, number, number, number][] = [
  [0, 133, 0.0210, 0.0210],
  [133, 150, 0.0314, 0.0419],
  [150, 200, 0.0419, 0.0660],
  [200, 250, 0.0660, 0.0844],
  [250, 300, 0.0844, 0.0996],
  [300, 400, 0.0996, 0.0996],
];

export const ACA_APP_PCT_2027: readonly [number, number, number, number][] = [
  [0, 133, 0.0215, 0.0215],
  [133, 150, 0.0323, 0.0430],
  [150, 200, 0.0430, 0.0678],
  [200, 250, 0.0678, 0.0866],
  [250, 300, 0.0866, 0.1022],
  [300, 400, 0.1022, 0.1022],
];

export const MEDICAID_EXPANSION_STATES = new Set([
  "WA", "OR", "CA", "NV", "AZ", "CO", "ID", "AK", "NH",
]);

// IRS Table I (Single Life Expectancy, 26 CFR §1.401(a)(9)-9(b)) for inherited IRA rmd_then_year10
export const SINGLE_LIFE_TABLE_I: Record<number, number> = {
  20: 65.0, 21: 64.1, 22: 63.1, 23: 62.1, 24: 61.1, 25: 60.2, 26: 59.2, 27: 58.2, 28: 57.3, 29: 56.3,
  30: 55.3, 31: 54.4, 32: 53.4, 33: 52.5, 34: 51.5, 35: 50.5, 36: 49.6, 37: 48.6, 38: 47.7, 39: 46.7,
  40: 45.7, 41: 44.8, 42: 43.8, 43: 42.9, 44: 41.9, 45: 41.0, 46: 40.0, 47: 39.0, 48: 38.1, 49: 37.1,
  50: 36.2, 51: 35.3, 52: 34.3, 53: 33.4, 54: 32.5, 55: 31.6, 56: 30.6, 57: 29.8, 58: 28.9, 59: 28.0,
  60: 27.1, 61: 26.2, 62: 25.4, 63: 24.5, 64: 23.7, 65: 22.9, 66: 22.0, 67: 21.2, 68: 20.4, 69: 19.6,
  70: 18.8, 71: 18.0, 72: 17.2, 73: 16.4, 74: 15.6, 75: 14.8, 76: 14.1, 77: 13.3, 78: 12.6, 79: 11.9,
  80: 11.2, 81: 10.5, 82: 9.9, 83: 9.3, 84: 8.7, 85: 8.1, 86: 7.6, 87: 7.1, 88: 6.6, 89: 6.1,
  90: 5.7, 91: 5.3, 92: 4.9, 93: 4.6, 94: 4.3, 95: 4.0, 96: 3.7, 97: 3.4, 98: 3.2, 99: 3.0, 100: 2.8,
};

export function singleLifeDivisor(age: number): number {
  const a = Math.max(20, Math.min(100, Math.round(age)));
  return SINGLE_LIFE_TABLE_I[a] ?? Math.max(1.0, 102.8 - a);
}
