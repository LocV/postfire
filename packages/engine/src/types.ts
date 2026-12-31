export type HouseholdType = "couple" | "single";
export type FilingStatus =
  | "Married filing jointly"
  | "Single"
  | "Head of household"
  // QSS is retained for the v1.5 backlog; loading, importing, and the UI normalize it to Single.
  | "Qualifying surviving spouse";

export type StrategyId = "tax_savings" | "balanced" | "inheritance";
export type ScenarioId = "baseline" | "stay_wa" | "relocate";
export type WaTaxMode = "in_force" | "struck_down";
export type PropertyRegime = "community" | "common_law";
export type ConversionFundingSource = "cash_high_basis" | "brokerage_only" | "ira_withholding";

export type CostBasisMode = "estimate" | "exact";
export type CostBasisPreset = "mostly_gains" | "mixed" | "recent_deposits";
export type SpendingPresetId = "modest" | "comfortable" | "affluent" | "fat_fire" | "custom";

export type PropertyType =
  | "primary_residence"
  | "vacation_home"
  | "rental_property"
  | "other_major_asset";

export type PropertyOwnership = "community" | "joint_common_law" | "spouseA" | "spouseB";

export interface PropertyAsset {
  id: string;
  name: string;
  type: PropertyType;
  currentValue: number;
  costBasis: number;
  basisIsEstimated: boolean;
  basisMode?: CostBasisMode;
  basisPreset?: CostBasisPreset;
  appreciationRate: number; // NOMINAL annual, default 0.03
  state: string; // 2-letter code, e.g. "WA"
  ownership: PropertyOwnership;
  isRealEstate: boolean;

  // Mortgage (fixed nominal, annual payment)
  mortgageBalance: number;
  annualMortgagePayment: number;
  mortgagePayoffYear: number | null;

  sellingCostPct: number; // default 0.06 real estate; 0.00-0.02 other major assets
  localReetPct?: number; // WA only, default 0.005
  plannedSaleYear?: number | null;

  // primary_residence only
  meets121OwnershipUseTest?: boolean;

  // rental_property only
  accumulatedDepreciation?: number;
  netAnnualRentalIncome?: number;

  // other_major_asset only
  isCollectible?: boolean;
}

export type MortgageValidationSeverity = "error" | "warning" | "info";

export interface MortgageValidationIssue {
  code:
    | "payoff_year_required"
    | "payment_required"
    | "payoff_impossible"
    | "high_implied_rate"
    | "low_implied_rate";
  severity: MortgageValidationSeverity;
  message: string;
  impliedRate?: number;
}

export interface MortgageSchedule {
  balance: number;
  annualPayment: number;
  payoffYear: number | null;
  remainingYears: number;
  impliedRate: number;
  isStraightLineFallback: boolean;
  balancesByYear: Record<number, number>; // balance at START of year Y
  issues: MortgageValidationIssue[];
  isValid: boolean;
}

export type BindingConstraintKind =
  | "baseline"
  | "policy_none"
  | "bracket_ceiling"
  | "annual_cap"
  | "irmaa_guard"
  | "irmaa_deadzone"
  | "bracket_24_guard"
  | "wa_1m_guard"
  | "aca_cliff_guard"
  | "rmd_pause"
  | "sleeve"
  | "window"
  | "balance_exhausted"
  | "drain";

export type PersonOwner = "A" | "B";

export type PensionColaType = "none" | "inflation" | "fixed";

export interface PensionStream {
  id: string;
  owner: PersonOwner;
  label: string;
  /** Annual pre-tax pension: today's (2026) dollars if colaType === "inflation",
   *  or nominal dollars at startAge if colaType === "none" | "fixed". */
  annualAmount: number;
  startAge: number;
  /** Whether the user explicitly set the pension start age. */
  startAgeTouched?: boolean;
  colaType: PensionColaType;
  customColaRate?: number; // decimal 0..0.10
  survivorPct: 0 | 50 | 75 | 100 | null; // null = unanswered -> engine assumes 50 (couple) / 0 (single)
  stateTaxExempt?: boolean;
}

export type PreMedicareCoverageType =
  | "aca_marketplace"
  | "cobra"
  | "employer_or_spouse"
  | "none";

export interface PreMedicareHealthConfig {
  enabled: boolean;
  coverageType: PreMedicareCoverageType;
  annualBenchmarkPremium: number;
  annualPlanPremium?: number;
  cobraMonths?: number; // 0..18, default 18
  cobraAnnualPremium?: number;
  acaHouseholdSize?: number;
  healthcareInflationRate?: number; // default 0.045
}

export interface AcaCliffSummary {
  crossingYears: number[];
  totalLostSubsidy: number;
  lostSubsidyByYear: Record<number, number>;
  firstCrossingYear: number | null;
  guardActive: boolean;
  guardCannotHelpYears: number[];
  medicaidRangeYears: number[];
  usedEstimatedBenchmark: boolean;
}

export type HsaCoverageType = "self" | "family";

export interface HsaConfig {
  balanceA: number;
  balanceB: number;
  annualContribA: number;
  annualContribB: number;
  coverageType: HsaCoverageType;
  useForMedicalInRetirement: boolean;
}

export interface OneTimeExpense {
  id: string;
  label: string;
  year: number;
  amount: number;
  inflationAdjusted: boolean;
}

export type InheritanceAssetType =
  | "cash_or_stepped_up_brokerage"
  | "property"
  | "inherited_traditional_ira"
  | "inherited_roth_ira";

export interface ExpectedInheritance {
  id: string;
  label: string;
  year: number;
  amount: number;
  inflationAdjusted?: boolean;
  type: InheritanceAssetType;
  recipient: PersonOwner;
  decedentWasTakingRmds?: boolean;
  distributionStrategy?: "even_10yr" | "rmd_then_year10";
  inheritedIraOriginalDeathYear?: number;
}

export interface BridgeIncome {
  id: string;
  label: string;
  owner: PersonOwner;
  annualAmount: number;
  startYear: number;
  endYear: number;
  inflationAdjusted: boolean;
  isSelfEmployment?: boolean;
}

export interface IntakeAddedFlags {
  hsa?: boolean;
  iraBasis?: boolean;
  contributions?: boolean;
  bridge?: boolean;
  qcd?: boolean;
}

export interface PlanInput {
  household: HouseholdType;
  birthYearA: number;
  birthYearB: number;
  deathAgeA: number;
  deathAgeB: number;
  medicareAgeA: number;
  medicareAgeB: number;
  filingStatus: FilingStatus;
  homeState: string;
  propertyRegime: PropertyRegime;

  // Balances ($)
  preTaxA: number;
  preTaxB: number;
  iraBasisA: number;
  iraBasisB: number;
  rothBal: number;
  rothSplitA: number; // 0-100 %
  cashBal: number;
  brokerageBal: number;
  brokerageBasis: number;
  brokerageBasisMode?: CostBasisMode;
  brokerageBasisPreset?: CostBasisPreset;

  // Multi-property array (canonical in v1.2)
  properties?: PropertyAsset[];

  // Legacy primary residence fields (kept for backward-compatible migration & tests)
  showHomeFields: boolean;
  homeValue: number;
  mortgageBalance: number;
  keepWaRealEstate: boolean;

  // Spending & Income ($)
  personalSpending: number;
  spendingPreset?: SpendingPresetId;
  spendingSource?: "default" | "user";
  mortgage: number;
  mortgagePayoffYear: number;
  retireAgeA: number;
  retireAgeB: number;
  preRetireWagesA: number;
  preRetireWagesB: number;
  otherIncome: number; // rentals, royalties, business
  pensionAnnual: number;
  ssEnabled: boolean;
  ssMode?: "estimate" | "unknown" | "none";
  ssBenefitA: number;
  ssBenefitB: number;
  ssClaimAgeA: number;
  ssClaimAgeB: number;

  // Prior 2-yr MAGI relative to planStartYear for Medicare IRMAA lookback
  priorMagiY2: number; // (planStartYear - 2) MAGI -> drives planStartYear IRMAA
  priorMagiY1: number; // (planStartYear - 1) MAGI -> drives (planStartYear + 1) IRMAA

  // Scenario & Strategy
  scenario: ScenarioId;
  /** @deprecated v1.2 models enacted law unconditionally; kept only for legacy backup migration */
  waTaxMode: WaTaxMode;
  strategy: StrategyId;
  displayReal: boolean;
  discountRate: number;
  seniorSunset2028: boolean;

  // Guardrails
  irmaaGuard: boolean;
  wa1mGuard: boolean;
  bracket24Guard: boolean;

  // Conversion tax funding source
  conversionFunding: ConversionFundingSource;

  // Gifting, Estate & Heirs
  qcdAnnual: number;
  annualGifts: number;
  beneficiaryCount: number;
  heirFedRate: number; // % (e.g. 24, 32, 37)
  heirStateRate: number; // % (e.g. 0, 9.9, 13.3)
  /** @deprecated v1.2 uses destStates (2-letter codes); kept for legacy backup migration */
  destState: string;
  destStates?: string[]; // 0, 1, or 2 two-letter state codes; [] = not chosen
  moveYear: number;
  creditShelter: boolean;

  // v1.2 UX & versioning metadata
  isSample?: boolean;
  checklistDone?: string[];
  taxParamsVersion?: string;
  acknowledgedTaxParamsVersion?: string;
  migratedSpendingNote?: string | null;
  migratedWaLawNote?: string | null;
  // v1.3 canonical fields (all optional for backward compatibility)
  pensions?: PensionStream[];
  preMedicareHealth?: PreMedicareHealthConfig;
  acaCliffGuard?: boolean;
  qcdAnnualA?: number;
  qcdAnnualB?: number;
  birthMonthA?: number;
  birthMonthB?: number;
  hsa?: HsaConfig;
  oneTimeExpenses?: OneTimeExpense[];
  expectedInheritances?: ExpectedInheritance[];
  bridgeIncomes?: BridgeIncome[];
  contribPreTaxA?: number;
  contribPreTaxB?: number;
  employerMatchA?: number;
  employerMatchB?: number;
  contribRothA?: number;
  contribRothB?: number;
  contribBrokerage?: number;
  intakeAdded?: IntakeAddedFlags;
  /** Setup progress. Absent on legacy plans, which are inferred from their data. */
  intakeComplete?: boolean;
  intakeStep?: 1 | 2 | 3;
  migratedPensionNote?: string | null;
  /** Calendar year the simulation starts. Absent on legacy plans, which default to 2026. */
  planStartYear?: number;
  /** New plans collect personal choices explicitly. */
  newPlanChoices?: boolean;
  /** Set when a loaded plan used qualifying surviving spouse. */
  qssNormalizedToSingle?: boolean;
  /** Original start year of Medicare income entries that still need review after rolling forward. */
  priorMagiReviewFromYear?: number;
}

export interface CandidatePolicy {
  id: string;
  none?: boolean;
  drain?: boolean;
  rate?: number;
  preRate?: number;
  irmaaAware?: boolean;
  sleeve?: number;
  pauseRmd?: boolean;
  annualCap?: number;
  startYear?: number;
  stopYear?: number;
}

export interface StrategyMeta {
  id: StrategyId;
  name: string;
  recommended: boolean;
  tagline: string;
  goal: string;
}

export interface PresetCopy {
  id: StrategyId;
  name: string;
  recommended: boolean;
  tagline: string;
  goal: string;
  summary: string;
  tradeoff: string;
  liquidityWarning: string | null;
}

export interface ScheduleRow {
  year: number;
  ageA: number;
  ageB: number;
  aliveA: boolean;
  aliveB: boolean;
  isMFJ: boolean;
  activeState: string;
  convTotal: number;
  convA: number;
  convB: number;
  rmd: number;
  rmdA: number;
  rmdB: number;
  agi: number;
  taxableOrd: number;
  totalTax: number;
  convTaxDelta: number;
  irmaaCaused: number;
  priorIrmaaPaid: number;
  irmaaEnrolled: number;
  irmaaPremYear: number;
  irmaaHeadroom: number;
  wa1mHeadroom: number;
  waActiveThisYear: boolean;
  marginalRate: number;
  bracketRate: number;
  ssTorpedo: number;
  irmaaCost: number;
  niitCost: number;
  seniorPhase: number;
  stateMarg: number;
  bindingConstraint: BindingConstraintKind;
  limiter: string;
  marker: string;
  ltcgRealized: number;
  withdrawnFromPortfolio: number;
  fromTradFallback: number;
  earlyWithdrawalPenalty: number;
  /** Out-of-state property-sale situs state tax (separate from early-withdrawal penalty; BUG-001). */
  propSaleExtraSitusTax?: number;
  iraWithheld: number;
  unfundedTax: number;
  cashflowGap: number;
  spendNeed: number;
  giftOut: number;
  cashInflows: number;
  surplus: number;
  irmaaGuardCapThr: number | null;
  irmaaCliffDeadzone: boolean;
  milestones: string[];
  acaMagi?: number;
  acaFpl400?: number;
  acaPtc?: number;
  acaCliffLostCredit?: number;
  acaNetPremium?: number;
  /** Pre-Medicare health insurance premium paid in this year (Marketplace net, COBRA, or employer/spouse). */
  netHealthPrem: number;
  hsaBalance?: number;
  hsaWithdrawal?: number;
  qcdTotal?: number;
  seTax?: number;
}

export interface NetWorthPoint {
  year: number;
  ageA: number;
  ageB: number;
  aliveA: boolean;
  aliveB: boolean;
  traditional: number;
  roth: number;
  taxable: number;
  homeEquity: number;
  hsa?: number;
  total: number;
  totalWithHome: number;
  realFac: number;
  milestones: string[];
}

export interface ScenarioMetrics {
  totalConv: number;
  upfrontConvTax2627: number;
  pvLifetimeIncIrmaa: number;
  nomLifetimeIncIrmaa: number;
  pvIrmaa: number;
  pvTotalTax: number;
  /** Lifetime taxes & Medicare surcharges in true today's dollars (deflated at 2.5% inflation; BUG-005). */
  realTotalTax: number;
  /** Lifetime state income + capital gains + out-of-state property-sale tax in today's dollars (2.5% inflation). */
  realStateTax: number;
  /** Pre-move portion of realStateTax for years before plan.moveYear. */
  realPreMoveStateTax: number;
  endTrad: number;
  endRoth: number;
  endTaxable: number;
  endHomeEq: number;
  grossEstate: number;
  stateEstate: number;
  fedEstate: number;
  heirTax: number;
  netHeirs: number;
  grossEstateNom: number;
  netHeirsNom: number;
  peakFedBracket: number;
  tradFallbackYears: number;
  waSitusEstateTax?: number;
  /** Oregon estate tax on Oregon-situs property (BUG-011). Same dollar basis as stateEstate. */
  orSitusEstateTax?: number;
  endHsa?: number;
}

export interface ScenarioRun {
  scenarioId: ScenarioId;
  strategyId: StrategyId;
  policyId: string;
  waTaxActive: boolean;
  finalState: string;
  /** Waterfall label naming the state(s) that actually impose estate tax (domicile and/or WA/OR situs). */
  stateEstateLabel?: string;
  csEligible: boolean;
  firstDeathYear: number;
  secondDeathYear: number;
  schedule: ScheduleRow[];
  netWorth: NetWorthPoint[];
  maxConv: number;
  maxNetWorth: number;
  metrics: ScenarioMetrics;
  acaCliff?: AcaCliffSummary;
}

export interface PresetPreview {
  upfrontTax: number;
  netHeirs: number;
  pvTotalTax: number;
  endTrad: number;
  endTaxable: number;
  totalConv: number;
  peakFedBracket: number;
  policyId: string;
  copy: PresetCopy;
}

export interface ScenarioSummary extends ScenarioMetrics {
  savingsVsBase: number;
  heirsDeltaVsBase: number;
}

export type TaxLawImpactTag =
  | "federal_income"
  | "federal_estate"
  | "medicare_irmaa"
  | "retirement_limits"
  | "wa_income"
  | "wa_estate"
  | "wa_capital_gains"
  | "wa_reet"
  | "state_other";

export interface TaxLawChangelogEntry {
  version: string;
  effectiveDate: string;
  title: string;
  summary: string;
  details: string[];
  affectedJurisdictions: string[]; // ["US"], ["WA"], etc.
  impactTag: TaxLawImpactTag;
  sourceCitation: string;
  sourceUrl?: string;
}

export interface PlanMetricsSnapshot {
  netHeirs: number;
  pvTotalTax: number;
  conversion2026: number;
  strategy: StrategyId;
  scenario: ScenarioId;
}

export interface SavedPlanEnvelope {
  schemaVersion: 2;
  taxParamsVersion: string;
  savedAt: string;
  plan: PlanInput;
  lastComputedMetrics: PlanMetricsSnapshot | null;
  dismissedNoticeVersions: string[];
}

export interface TaxParameterMetadata {
  engineVersion: string;
  paramsVersion: string;
  verifiedDate: string;
  sources: string[];
  uncertainFlags: { id: string; label: string; status: string }[];
}

export type CommunityPropertyKind = "statutory" | "opt_in_trust" | "none";

export interface StateCatalogEntry {
  code: string;
  name: string;
  incomeTax: "none" | "modeled";
  estateTax: "none" | "modeled";
  incomeTaxSummary: string;
  estateTaxSummary: string;
  communityProperty: CommunityPropertyKind;
  effPropertyTax: number; // e.g. 0.005 for 0.50%
  combinedSalesTax: number; // e.g. 0.0824 for 8.24%
  pnwProximityRank: number; // lower = closer to WA/PNW
  supported: boolean;
}

export interface RankedRelocationState {
  code: string;
  name: string;
  netHeirs: number;
  pvTotalTax: number;
  realStateTax: number;
  realPreMoveStateTax: number;
  stateEstate: number;
  waSitusEstateTax: number;
  orSitusEstateTax: number;
  deltaVsStay: number;
  pvTaxSavingsVsStay: number;
  badges: string[];
  why: string;
}

export interface PropertyTimingYearPoint {
  year: number;
  netHeirsPV: number;
  totalSaleTax: number;
  sellingCosts: number;
  reet: number;
  netProceeds: number;
  taxableGain: number;
  /** §121 exclusion actually applied in this candidate sale year (0 if none). */
  section121Exclusion?: number;
}

export interface PropertyTimingResult {
  propertyId: string;
  propertyName: string;
  propertyType: PropertyType;
  state: string;
  currentValue: number;
  mortgageBalance: number;
  recommendation: "hold_for_heirs" | "sell_in_year" | "close_call" | "user_planned_sale";
  optimalSaleYear?: number;
  netDeltaPV: number; // today's dollars, always >= 0
  pvTaxDelta: number; // PV total tax (sell path - hold path)
  holdNetHeirsPV: number;
  bestSellNetHeirsPV: number;
  lowestTaxSaleYear?: number;
  strategySplitNote?: string | null;
  liquidityNote?: string | null;
  byYear: PropertyTimingYearPoint[];
  bullets: string[];
  caveats: string[];
}

export type ChecklistActionKind =
  | "conversion"
  | "medicare"
  | "medicare_bridge"
  | "ss"
  | "pension"
  | "rmd"
  | "qcd"
  | "property"
  | "relocation"
  | "one_time"
  | "inheritance"
  | "review";

export interface PlanReportModel {
  summary: {
    strategyName: string;
    scenarioName: string;
    lifetimeTaxSavingsPv: number;
    pvTotalTax: number;
    pvTotalTaxBaseline: number;
    netHeirs: number;
    netHeirsBaseline: number;
    heirsDeltaVsBase: number;
    totalConversions: number;
    conversionYears: { start: number; end: number } | null;
    firstYearConversion: number;
  };
  conversionRationale: {
    whyConvert: string[];
    whyPaced: {
      year: number;
      ageA: number;
      amount: number;
      bracketRate: number;
      reason: string;
    }[];
    pacingReasons: string[];
  };
  properties: PropertyTimingResult[];
  relocation: {
    whyMovingHelps: string[];
    topStates: RankedRelocationState[];
    selected: {
      code: string;
      name: string;
      moveYear: number;
      pvTotalTax: number;
      realStateTax: number;
      realPreMoveStateTax: number;
      stateEstate: number;
      netHeirs: number;
      deltaVsStay: number;
      waPropertyEstateTax: number;
      orPropertyEstateTax?: number;
    }[];
    stayBaseline: {
      stateName: string;
      pvTotalTax: number;
      realStateTax: number;
      stateEstate: number;
      netHeirs: number;
      waPropertyEstateTax: number;
      orPropertyEstateTax?: number;
    };
  };
  incomeAndHealthNotes: string[];
  oneTimeEvents: {
    year: number;
    label: string;
    amount: number;
    amountToday: number;
    kind: "expense" | "inheritance";
    treatment: string;
  }[];
  checklist: {
    year: number;
    ageLabel: string;
    actions: {
      id: string;
      text: string;
      kind: ChecklistActionKind;
    }[];
  }[];
}

export type ScenarioMetricsWithDelta = ScenarioMetrics & {
  savingsVsBase: number;
  heirsDeltaVsBase: number;
};

export interface ModelResult {
  meta: TaxParameterMetadata;
  preset: PresetCopy;
  activeRun: ScenarioRun;
  runs: {
    baseline: ScenarioRun;
    stay_wa: ScenarioRun;
    relocate: ScenarioRun;
    relocateAlt: ScenarioRun | null;
  };
  presetPreviews: Record<StrategyId, PresetPreview>;
  summary: {
    baseline: ScenarioMetricsWithDelta;
    stay_wa: ScenarioMetricsWithDelta;
    relocate: ScenarioMetricsWithDelta;
    relocateAlt: ScenarioMetricsWithDelta | null;
    relocDeltaVsStay: number;
    relocAltDeltaVsStay: number | null;
  };
  topRelocationStates: RankedRelocationState[];
  propertyTimings: PropertyTimingResult[];
  acaCliff?: AcaCliffSummary;
  report: PlanReportModel;
}
