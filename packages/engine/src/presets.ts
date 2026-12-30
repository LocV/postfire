import type {
  CostBasisPreset,
  HouseholdType,
  SpendingPresetId,
  StateCatalogEntry,
} from "./types.js";

export const COST_BASIS_PRESETS: Record<
  CostBasisPreset,
  { id: CostBasisPreset; label: string; shortLabel: string; ratio: number }
> = {
  mostly_gains: {
    id: "mostly_gains",
    label: "Mostly gains (~35% basis)",
    shortLabel: "Mostly gains (~35%)",
    ratio: 0.35,
  },
  mixed: {
    id: "mixed",
    label: "Mixed (~65% basis)",
    shortLabel: "Mixed (~65%)",
    ratio: 0.65,
  },
  recent_deposits: {
    id: "recent_deposits",
    label: "Recent deposits (~85% basis)",
    shortLabel: "Recent deposits (~85%)",
    ratio: 0.85,
  },
};

export interface SpendingPresetOption {
  id: SpendingPresetId;
  label: string;
  annual: number | null;
  recommended?: boolean;
  hint: string;
}

export const SPENDING_PRESETS_BY_HOUSEHOLD: Record<HouseholdType, SpendingPresetOption[]> = {
  couple: [
    {
      id: "modest",
      label: "Modest",
      annual: 54000,
      hint: "Essentials plus light travel (below 65+ household average)",
    },
    {
      id: "comfortable",
      label: "Comfortable",
      annual: 84000,
      recommended: true,
      hint: "Regular travel, dining, and hobbies (above 65+ couple average)",
    },
    {
      id: "affluent",
      label: "Affluent",
      annual: 120000,
      hint: "Frequent travel and generous lifestyle",
    },
    {
      id: "fat_fire",
      label: "Fat-FIRE",
      annual: 180000,
      hint: "High-net-worth spending above the top US income decile",
    },
    {
      id: "custom",
      label: "Custom",
      annual: null,
      hint: "Enter your own annual amount",
    },
  ],
  single: [
    {
      id: "modest",
      label: "Modest",
      annual: 38000,
      hint: "Essentials plus light travel (near 65+ single average)",
    },
    {
      id: "comfortable",
      label: "Comfortable",
      annual: 59000,
      recommended: true,
      hint: "Regular travel, dining, and hobbies",
    },
    {
      id: "affluent",
      label: "Affluent",
      annual: 84000,
      hint: "Frequent travel and generous lifestyle",
    },
    {
      id: "fat_fire",
      label: "Fat-FIRE",
      annual: 126000,
      hint: "High-net-worth single spending",
    },
    {
      id: "custom",
      label: "Custom",
      annual: null,
      hint: "Enter your own annual amount",
    },
  ],
};

export function getSpendingPresets(household: HouseholdType): SpendingPresetOption[] {
  return SPENDING_PRESETS_BY_HOUSEHOLD[household] ?? SPENDING_PRESETS_BY_HOUSEHOLD.couple;
}

export function matchSpendingPreset(
  amount: number | null | undefined,
  household: HouseholdType
): SpendingPresetId | null {
  if (!amount || amount <= 0) return null;
  const presets = getSpendingPresets(household);
  const hit = presets.find((p) => p.annual !== null && Math.round(p.annual) === Math.round(amount));
  return hit ? hit.id : "custom";
}

// All 14 verified 2026 modeled states (John's v1.2 Domain Spec §4.3)
export const STATE_CATALOG: StateCatalogEntry[] = [
  {
    code: "WA",
    name: "Washington",
    incomeTax: "modeled",
    estateTax: "modeled",
    incomeTaxSummary: "0% wages; 7%/9.9% cap gains >$290k; 9.9% >$1M from 2028",
    estateTaxSummary: "$3M exclusion, 10%–20%",
    communityProperty: "statutory",
    effPropertyTax: 0.0075,
    combinedSalesTax: 0.0957,
    pnwProximityRank: 0,
    supported: true,
  },
  {
    code: "NV",
    name: "Nevada",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "statutory",
    effPropertyTax: 0.005,
    combinedSalesTax: 0.0824,
    pnwProximityRank: 1,
    supported: true,
  },
  {
    code: "TX",
    name: "Texas",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "statutory",
    effPropertyTax: 0.014,
    combinedSalesTax: 0.082,
    pnwProximityRank: 6,
    supported: true,
  },
  {
    code: "FL",
    name: "Florida",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "opt_in_trust",
    effPropertyTax: 0.0078,
    combinedSalesTax: 0.0698,
    pnwProximityRank: 8,
    supported: true,
  },
  {
    code: "WY",
    name: "Wyoming",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "none",
    effPropertyTax: 0.0053,
    combinedSalesTax: 0.0539,
    pnwProximityRank: 3,
    supported: true,
  },
  {
    code: "SD",
    name: "South Dakota",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "opt_in_trust",
    effPropertyTax: 0.01,
    combinedSalesTax: 0.0611,
    pnwProximityRank: 5,
    supported: true,
  },
  {
    code: "TN",
    name: "Tennessee",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "opt_in_trust",
    effPropertyTax: 0.0052,
    combinedSalesTax: 0.0961,
    pnwProximityRank: 7,
    supported: true,
  },
  {
    code: "AK",
    name: "Alaska",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "opt_in_trust",
    effPropertyTax: 0.0094,
    combinedSalesTax: 0.0182,
    pnwProximityRank: 10,
    supported: true,
  },
  {
    code: "NH",
    name: "New Hampshire",
    incomeTax: "none",
    estateTax: "none",
    incomeTaxSummary: "No state income tax",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "none",
    effPropertyTax: 0.015,
    combinedSalesTax: 0.0,
    pnwProximityRank: 9,
    supported: true,
  },
  {
    code: "AZ",
    name: "Arizona",
    incomeTax: "modeled",
    estateTax: "none",
    incomeTaxSummary: "Flat 2.5% (SS exempt; 25% exclusion for long-term capital gains)",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "statutory",
    effPropertyTax: 0.0048,
    combinedSalesTax: 0.0854,
    pnwProximityRank: 4,
    supported: true,
  },
  {
    code: "ID",
    name: "Idaho",
    incomeTax: "modeled",
    estateTax: "none",
    incomeTaxSummary: "Flat 5.3% (SS exempt)",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "statutory",
    effPropertyTax: 0.005,
    combinedSalesTax: 0.0603,
    pnwProximityRank: 2,
    supported: true,
  },
  {
    code: "CO",
    name: "Colorado",
    incomeTax: "modeled",
    estateTax: "none",
    incomeTaxSummary: "Flat 4.40% (65+ SS exempt & up to $24k retirement subtraction)",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "none",
    effPropertyTax: 0.005,
    combinedSalesTax: 0.0789,
    pnwProximityRank: 11,
    supported: true,
  },
  {
    code: "OR",
    name: "Oregon",
    incomeTax: "modeled",
    estateTax: "modeled",
    incomeTaxSummary: "4.75%–9.9% (SS exempt)",
    estateTaxSummary: "$1M exemption, 10%–16%",
    communityProperty: "none",
    effPropertyTax: 0.0081,
    combinedSalesTax: 0.0,
    pnwProximityRank: 12,
    supported: true,
  },
  {
    code: "CA",
    name: "California",
    incomeTax: "modeled",
    estateTax: "none",
    incomeTaxSummary: "1%–13.3% (SS exempt)",
    estateTaxSummary: "No estate or inheritance tax",
    communityProperty: "statutory",
    effPropertyTax: 0.007,
    combinedSalesTax: 0.0903,
    pnwProximityRank: 13,
    supported: true,
  },
];

// Additional US states listed as unmodeled (disabled) so the picker is transparent
export const UNMODELED_STATES: StateCatalogEntry[] = [
  { code: "MT", name: "Montana" },
  { code: "UT", name: "Utah" },
  { code: "NM", name: "New Mexico" },
  { code: "HI", name: "Hawaii" },
  { code: "NY", name: "New York" },
  { code: "MA", name: "Massachusetts" },
  { code: "NC", name: "North Carolina" },
  { code: "GA", name: "Georgia" },
  { code: "VA", name: "Virginia" },
].map((s) => ({
  ...s,
  incomeTax: "modeled" as const,
  estateTax: "none" as const,
  incomeTaxSummary: "Not modeled yet",
  estateTaxSummary: "Not modeled yet",
  communityProperty: "none" as const,
  effPropertyTax: 0,
  combinedSalesTax: 0,
  pnwProximityRank: 99,
  supported: false,
}));

export const ALL_STATE_OPTIONS: StateCatalogEntry[] = [...STATE_CATALOG, ...UNMODELED_STATES];

const CODE_TO_ENTRY = new Map<string, StateCatalogEntry>(
  STATE_CATALOG.map((s) => [s.code, s])
);
const NAME_TO_CODE = new Map<string, string>(
  STATE_CATALOG.map((s) => [s.name.toLowerCase(), s.code])
);

export function normalizeStateCode(input: string | null | undefined): string {
  if (!input) return "";
  const trimmed = input.trim();
  const upper = trimmed.toUpperCase();
  if (CODE_TO_ENTRY.has(upper)) return upper;
  // Strip parenthetical legacy suffix e.g. "Nevada (0% / 0%)" or "New Hampshire"
  const withoutParen = trimmed.replace(/\s*\([^)]*\)\s*$/, "").trim().toLowerCase();
  const direct = NAME_TO_CODE.get(withoutParen);
  if (direct) return direct;
  // Fallback first token match
  const firstWord = withoutParen.split(/\s+/)[0];
  const byFirst = NAME_TO_CODE.get(firstWord);
  if (byFirst) return byFirst;
  return "";
}

export function getStateEntry(codeOrName: string | null | undefined): StateCatalogEntry | undefined {
  const code = normalizeStateCode(codeOrName);
  return code ? CODE_TO_ENTRY.get(code) : undefined;
}

export function stateNameFromCode(codeOrName: string | null | undefined): string {
  const entry = getStateEntry(codeOrName);
  if (entry) return entry.name;
  return (codeOrName ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();
}
