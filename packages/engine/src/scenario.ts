import {
  buildMortgageSchedule,
  mortgageBalanceAtStartOfYear,
  mortgagePaymentInYear,
} from "./mortgage.js";
import { assertHouseholdComplete, draftBirthYear, planForEngine } from "./household.js";
import {
  COST_BASIS_PRESETS,
  matchSpendingPreset,
  normalizeStateCode,
  stateNameFromCode,
} from "./presets.js";
import {
  calcAcaPtc,
  calcForm8606AnnualProRata,
  calcHeir10YearTax,
  calcIrmaaPerPerson,
  calcOrEstateTax,
  calcPropertySaleGainCharacter,
  calcSelfEmploymentTax,
  calcSocialSecurityYear,
  calcStateIncomeTax,
  calcTaxableSS,
  calcTotalYearTax,
  calcWaEstateTax,
  calcWaStateReet,
  estimateAgeRatedSlcsp,
  federalLawParams,
  getFedBracketTop,
  getIrmaaThresholds,
  ultDivisor,
  type AcaPtcResult,
  type YearTaxResult,
} from "./taxCalc.js";
import {
  getDefaultPlanStartYear,
  LEGACY_DEFAULT_START_YEAR,
  LEGACY_V11_TAX_PARAMS_VERSION,
  getAcaFpl,
  getHsaLimits,
  getRetirementLimits,
  getQcdLimit,
  singleLifeDivisor,
  TAX_PARAMS_VERSION,
} from "./taxParams.js";
import type {
  AcaCliffSummary,
  BindingConstraintKind,
  BridgeIncome,
  ExpectedInheritance,
  PensionStream,
  CandidatePolicy,
  MortgageSchedule,
  NetWorthPoint,
  PlanInput,
  PropertyAsset,
  PropertyOwnership,
  SavedPlanEnvelope,
  ScenarioId,
  ScenarioRun,
  ScheduleRow,
  StrategyId,
} from "./types.js";

function rateLabel(r: number): string {
  return Math.round(r * 100) + "%";
}

function fmtUsd(n: number): string {
  return "$" + Math.round(n).toLocaleString("en-US");
}

export function defaultPrimaryProperty(st?: Partial<PlanInput>): PropertyAsset {
  const value = st?.homeValue != null ? st.homeValue : 1400000;
  const mortBal = st?.mortgageBalance != null ? st.mortgageBalance : 320000;
  const annualPay = st?.mortgage != null ? st.mortgage : 36000;
  const payoffYear = st?.mortgagePayoffYear != null ? st.mortgagePayoffYear : 2036;
  const stateCode = normalizeStateCode(st?.homeState || "Washington") || "WA";
  const ownership: PropertyOwnership =
    st?.propertyRegime === "common_law" ? "joint_common_law" : "community";
  return {
    id: "prop-primary-1",
    name: "Primary Home",
    type: "primary_residence",
    currentValue: value,
    costBasis: Math.round(value * 0.5),
    basisIsEstimated: true,
    basisMode: "estimate",
    basisPreset: "mixed",
    appreciationRate: 0.03,
    state: stateCode,
    ownership,
    isRealEstate: true,
    mortgageBalance: mortBal,
    annualMortgagePayment: mortBal > 0 ? annualPay : 0,
    mortgagePayoffYear: mortBal > 0 ? payoffYear : null,
    sellingCostPct: 0.06,
    localReetPct: stateCode === "WA" ? 0.005 : 0,
    plannedSaleYear: null,
    meets121OwnershipUseTest: true,
  };
}

export function resolvePlanStartYear(st?: Pick<PlanInput, "planStartYear"> | null): number {
  const y = st?.planStartYear;
  if (typeof y === "number" && Number.isFinite(y) && y >= LEGACY_DEFAULT_START_YEAR) {
    return Math.round(y);
  }
  return LEGACY_DEFAULT_START_YEAR;
}

export function defaultState(): PlanInput {
  return {
    household: "couple",
    birthYearA: 1964,
    birthYearB: 1966,
    deathAgeA: 92,
    deathAgeB: 94,
    medicareAgeA: 65,
    medicareAgeB: 65,
    filingStatus: "Married filing jointly",
    homeState: "Washington",
    propertyRegime: "community",
    preTaxA: 1680000,
    preTaxB: 1120000,
    iraBasisA: 0,
    iraBasisB: 0,
    rothBal: 400000,
    rothSplitA: 55,
    cashBal: 300000,
    brokerageBal: 2200000,
    brokerageBasis: 1430000,
    brokerageBasisMode: "estimate",
    brokerageBasisPreset: "mixed",
    showHomeFields: true,
    homeValue: 1400000,
    mortgageBalance: 320000,
    keepWaRealEstate: true,
    personalSpending: 144000,
    spendingPreset: "custom",
    mortgage: 36000,
    mortgagePayoffYear: 2036,
    retireAgeA: 62,
    retireAgeB: 60,
    preRetireWagesA: 0,
    preRetireWagesB: 0,
    otherIncome: 0,
    pensionAnnual: 0,
    ssEnabled: false,
    ssBenefitA: 42000,
    ssBenefitB: 30000,
    ssClaimAgeA: 70,
    ssClaimAgeB: 70,
    priorMagiY2: 180000,
    priorMagiY1: 180000,
    scenario: "stay_wa",
    waTaxMode: "in_force",
    strategy: "balanced",
    displayReal: true,
    discountRate: 0.025,
    seniorSunset2028: true,
    irmaaGuard: false,
    wa1mGuard: false,
    bracket24Guard: false,
    conversionFunding: "cash_high_basis",
    qcdAnnual: 0,
    annualGifts: 0,
    beneficiaryCount: 2,
    heirFedRate: 32,
    heirStateRate: 0,
    destState: "Nevada (0% / 0%)",
    moveYear: 2028,
    creditShelter: false,
    isSample: false,
    checklistDone: [],
    taxParamsVersion: TAX_PARAMS_VERSION,
    pensions: [],
    acaCliffGuard: false,
    qcdAnnualA: 0,
    qcdAnnualB: 0,
    oneTimeExpenses: [],
    expectedInheritances: [],
    bridgeIncomes: [],
    contribPreTaxA: 0,
    contribPreTaxB: 0,
    employerMatchA: 0,
    employerMatchB: 0,
    contribRothA: 0,
    contribRothB: 0,
    contribBrokerage: 0,
    intakeAdded: {},
    migratedPensionNote: null,
    planStartYear: LEGACY_DEFAULT_START_YEAR,
  };
}

export function sampleState(now?: Date): PlanInput {
  const base = defaultState();
  return {
    ...base,
    planStartYear: getDefaultPlanStartYear(now),
    ssEnabled: true,
    properties: [defaultPrimaryProperty(base)],
    destStates: ["NV"],
    isSample: true,
    spendingSource: "user",
    ssMode: "estimate",
  };
}

/** Editable draft shown to a new user. Personal choices remain empty until entered. */
export function newUserPlan(now?: Date): PlanInput {
  const base = blankState(now);
  return {
    ...base,
    newPlanChoices: true,
    household: null as unknown as PlanInput["household"],
    filingStatus: "" as PlanInput["filingStatus"],
    birthYearA: draftBirthYear(null),
    birthYearB: draftBirthYear(null),
    retireAgeA: null as unknown as number,
    retireAgeB: null as unknown as number,
    ssClaimAgeA: null as unknown as number,
    ssClaimAgeB: null as unknown as number,
    homeState: "",
    propertyRegime: "common_law",
    moveYear: resolvePlanStartYear(base) + 2,
    spendingSource: "default",
    ssMode: "estimate",
  };
}

export function blankState(now?: Date): PlanInput {
  return {
    ...defaultState(),
    planStartYear: getDefaultPlanStartYear(now),
    preTaxA: 0,
    preTaxB: 0,
    iraBasisA: 0,
    iraBasisB: 0,
    rothBal: 0,
    cashBal: 0,
    brokerageBal: 0,
    brokerageBasis: 0,
    brokerageBasisMode: "estimate",
    brokerageBasisPreset: "mixed",
    showHomeFields: false,
    homeValue: 0,
    mortgageBalance: 0,
    mortgage: 0,
    personalSpending: 0,
    spendingPreset: undefined,
    preRetireWagesA: 0,
    preRetireWagesB: 0,
    otherIncome: 0,
    pensionAnnual: 0,
    ssEnabled: true,
    ssBenefitA: 0,
    ssBenefitB: 0,
    ssClaimAgeA: 70,
    ssClaimAgeB: 70,
    priorMagiY2: 0,
    priorMagiY1: 0,
    properties: [],
    destStates: [],
    destState: "",
    isSample: false,
    checklistDone: [],
    taxParamsVersion: TAX_PARAMS_VERSION,
    acknowledgedTaxParamsVersion: TAX_PARAMS_VERSION,
    migratedSpendingNote: null,
    migratedWaLawNote: null,
  };
}

export function resolveBrokerageBasis(st: PlanInput): number {
  const brok = Math.max(0, st.brokerageBal || 0);
  if (st.brokerageBasisMode === "estimate") {
    const preset = st.brokerageBasisPreset ?? "mixed";
    const ratio = COST_BASIS_PRESETS[preset]?.ratio ?? 0.65;
    return Math.round(brok * ratio);
  }
  return Math.min(brok, Math.max(0, st.brokerageBasis != null ? st.brokerageBasis : brok * 0.65));
}

export function resolveProperties(st: PlanInput): PropertyAsset[] {
  if (Array.isArray(st.properties)) {
    return st.properties.map((p) => {
      const stateCode = normalizeStateCode(p.state || st.homeState) || "WA";
      const val = Math.max(0, Number(p.currentValue) || 0);
      let basis = Math.max(0, Number(p.costBasis) || 0);
      if (p.basisMode === "estimate" && p.basisPreset && COST_BASIS_PRESETS[p.basisPreset]) {
        basis = Math.round(val * COST_BASIS_PRESETS[p.basisPreset].ratio);
      }
      return {
        ...p,
        state: stateCode,
        currentValue: val,
        costBasis: basis,
        appreciationRate: typeof p.appreciationRate === "number" ? p.appreciationRate : 0.03,
        isRealEstate: p.isRealEstate !== false,
        mortgageBalance: Math.max(0, Number(p.mortgageBalance) || 0),
        annualMortgagePayment:
          Math.max(0, Number(p.mortgageBalance) || 0) > 0
            ? Math.max(0, Number(p.annualMortgagePayment) || 0)
            : 0,
        sellingCostPct:
          typeof p.sellingCostPct === "number"
            ? p.sellingCostPct
            : p.type === "other_major_asset"
            ? 0.02
            : 0.06,
        localReetPct:
          p.localReetPct != null ? p.localReetPct : stateCode === "WA" ? 0.005 : 0,
        ownership:
          p.ownership ||
          (st.propertyRegime === "common_law" ? "joint_common_law" : "community"),
      };
    });
  }
  // Legacy fallback for direct unit tests that mutate homeValue / showHomeFields / mortgage
  if (st.showHomeFields && (st.homeValue || 0) > 0) {
    return [defaultPrimaryProperty(st)];
  }
  return [];
}


export function resolvePensions(st: PlanInput): PensionStream[] {
  if (Array.isArray(st.pensions) && st.pensions.length > 0) {
    return st.pensions.map((p) => ({
      ...p,
      owner: (p.owner as string) === "spouseB" || p.owner === "B" ? "B" : "A",
      annualAmount: Math.max(0, Number(p.annualAmount) || 0),
      survivorPct: st.household === "single" ? 0 : p.survivorPct ?? null,
    }));
  }
  if (!Array.isArray(st.pensions) && (st.pensionAnnual || 0) > 0) {
    return [
      {
        id: "pension-legacy-1",
        label: "Pension",
        owner: "A",
        annualAmount: st.pensionAnnual,
        startAge: 2026 - st.birthYearA,
        colaType: "inflation",
        survivorPct: st.household === "couple" ? 100 : 0,
        stateTaxExempt: false,
      },
    ];
  }
  return [];
}

export function resolveDestStates(st: PlanInput): string[] {
  if (Array.isArray(st.destStates)) {
    return st.destStates
      .map((s) => normalizeStateCode(s))
      .filter((c) => Boolean(c))
      .slice(0, 2);
  }
  const legacyCode = normalizeStateCode(st.destState);
  return legacyCode ? [legacyCode] : [];
}

export interface MigratePlanResult {
  plan: PlanInput;
  envelope: SavedPlanEnvelope | null;
  migratedFromV1: boolean;
  hadStruckDown: boolean;
  savedTaxParamsVersion: string;
}

export function migratePlan(raw: unknown): MigratePlanResult {
  if (!raw || typeof raw !== "object") {
    return {
      plan: blankState(),
      envelope: null,
      migratedFromV1: false,
      hadStruckDown: false,
      savedTaxParamsVersion: TAX_PARAMS_VERSION,
    };
  }

  const obj = raw as Record<string, unknown>;
  let envelope: SavedPlanEnvelope | null = null;
  let rawPlan: Record<string, unknown>;
  let migratedFromV1 = false;
  let savedTaxParamsVersion: string;

  if (obj.schemaVersion === 2 && obj.plan && typeof obj.plan === "object") {
    envelope = obj as unknown as SavedPlanEnvelope;
    rawPlan = obj.plan as Record<string, unknown>;
    savedTaxParamsVersion =
      typeof obj.taxParamsVersion === "string"
        ? obj.taxParamsVersion
        : LEGACY_V11_TAX_PARAMS_VERSION;
  } else {
    rawPlan = obj;
    migratedFromV1 = true;
    savedTaxParamsVersion =
      typeof rawPlan.taxParamsVersion === "string"
        ? rawPlan.taxParamsVersion
        : LEGACY_V11_TAX_PARAMS_VERSION;
  }

  const hadStruckDown = rawPlan.waTaxMode === "struck_down";
  const savedStartYear =
    typeof rawPlan.planStartYear === "number" &&
    Number.isFinite(rawPlan.planStartYear) &&
    rawPlan.planStartYear >= LEGACY_DEFAULT_START_YEAR
      ? Math.round(rawPlan.planStartYear)
      : LEGACY_DEFAULT_START_YEAR;

  const merged: PlanInput = {
    ...defaultState(),
    ...(rawPlan as Partial<PlanInput>),
    planStartYear: savedStartYear,
    waTaxMode: "in_force",
  };

  // Migrate brokerage basis mode.
  // Only an explicitly saved v1.2 mode is honored. Missing mode (v1.1 and older)
  // opens the easy estimate flow; the stored dollar basis stays on the plan.
  if (rawPlan.brokerageBasisMode === "exact" || rawPlan.brokerageBasisMode === "estimate") {
    merged.brokerageBasisMode = rawPlan.brokerageBasisMode;
    merged.brokerageBasisPreset =
      rawPlan.brokerageBasisPreset === "mostly_gains" ||
      rawPlan.brokerageBasisPreset === "mixed" ||
      rawPlan.brokerageBasisPreset === "recent_deposits"
        ? rawPlan.brokerageBasisPreset
        : merged.brokerageBasisPreset ?? "mixed";
  } else {
    merged.brokerageBasisMode = "estimate";
    merged.brokerageBasisPreset = "mixed";
  }

  // Migrate properties from v1.1 single home fields if missing
  if (!Array.isArray(rawPlan.properties)) {
    if (merged.showHomeFields || (merged.homeValue || 0) > 0) {
      const prop = defaultPrimaryProperty(merged);
      // John §1.1: keepWaRealEstate=false means property is sold at moveYear for migrated plans
      if (merged.keepWaRealEstate === false && merged.scenario === "relocate") {
        prop.plannedSaleYear = merged.moveYear || 2028;
      }
      merged.properties = [prop];
    } else {
      merged.properties = [];
    }
  } else {
    merged.properties = resolveProperties(merged);
  }

  // Migrate destStates (John §4.1: no silent Nevada default on migrated plans that weren't relocating)
  if (!Array.isArray(rawPlan.destStates)) {
    const legacyDest = typeof rawPlan.destState === "string" ? rawPlan.destState : "";
    const code = normalizeStateCode(legacyDest);
    const isSilentLegacyNv =
      legacyDest === "Nevada (0% / 0%)" && merged.scenario !== "relocate";
    if (isSilentLegacyNv || !code) {
      merged.destStates = [];
    } else {
      merged.destStates = [code];
    }
  } else {
    merged.destStates = resolveDestStates(merged);
  }

  // Spending preset & one-time migration note (John §3.4)
  if (!merged.spendingPreset && merged.personalSpending > 0) {
    merged.spendingPreset = matchSpendingPreset(merged.personalSpending, merged.household) ?? "custom";
  }
  if (migratedFromV1 && merged.personalSpending > 0 && !merged.migratedSpendingNote) {
    merged.migratedSpendingNote = `Spending defaults changed in v1.2. Your saved spending of ${fmtUsd(
      merged.personalSpending
    )}/yr was kept.`;
  }
  if (hadStruckDown) {
    merged.migratedWaLawNote =
      "PostFIRE now models current enacted law only. Your plan was recalculated with Washington's 2028 income tax included.";
  }


  // v1.3 Migration steps (read rawPlan so defaultState() never leaks into legacy plans)
  // 1. Social Security: preserve saved value; legacy plans lacking ssEnabled stay false
  if ("ssEnabled" in rawPlan && typeof rawPlan.ssEnabled === "boolean") {
    merged.ssEnabled = rawPlan.ssEnabled;
  } else {
    merged.ssEnabled = false;
  }

  // 2. Legacy pensionAnnual -> PensionStream[] (unclamped startAge = 2026 - birthYearA)
  if (Array.isArray(rawPlan.pensions)) {
    merged.pensions = (rawPlan.pensions as PensionStream[]).map((p, i) => ({
      ...p,
      id: p.id || `pension-${i + 1}`,
      owner: (p.owner as string) === "spouseB" || p.owner === "B" ? "B" : "A",
      label: p.label || `Pension ${i + 1}`,
      annualAmount: Math.max(0, Number(p.annualAmount) || 0),
      startAge: Number.isFinite(Number(p.startAge)) ? Number(p.startAge) : merged.retireAgeA,
      colaType: p.colaType === "inflation" || p.colaType === "fixed" ? p.colaType : "none",
      survivorPct:
        merged.household === "single"
          ? 0
          : p.survivorPct === 0 || p.survivorPct === 50 || p.survivorPct === 75 || p.survivorPct === 100
          ? p.survivorPct
          : null,
      stateTaxExempt: !!p.stateTaxExempt,
    }));
  } else if ((merged.pensionAnnual || 0) > 0) {
    merged.pensions = [
      {
        id: "pension-migrated-1",
        label: "Pension",
        owner: "A",
        annualAmount: merged.pensionAnnual,
        startAge: 2026 - merged.birthYearA,
        colaType: "inflation",
        survivorPct: merged.household === "couple" ? 100 : 0,
        stateTaxExempt: false,
      },
    ];
    if (!merged.migratedPensionNote) {
      merged.migratedPensionNote =
        "We kept your pension as entered. Add a start age or survivor benefit if you know them.";
    }
  } else {
    merged.pensions = [];
  }

  // 3. otherIncome: NOT migrated into bridgeIncomes (PM reconciliation §2.1)
  merged.bridgeIncomes = Array.isArray(rawPlan.bridgeIncomes)
    ? (rawPlan.bridgeIncomes as BridgeIncome[]).map((b, i) => ({
        ...b,
        id: b.id || `bridge-${i + 1}`,
        owner: (b.owner as string) === "spouseB" || b.owner === "B" ? "B" : "A",
      }))
    : [];

  // 4. Legacy qcdAnnual -> qcdAnnualA/B
  if (rawPlan.qcdAnnualA == null && rawPlan.qcdAnnualB == null && (merged.qcdAnnual || 0) > 0) {
    if (merged.household === "couple") {
      merged.qcdAnnualA = merged.qcdAnnual / 2;
      merged.qcdAnnualB = merged.qcdAnnual / 2;
    } else {
      merged.qcdAnnualA = merged.qcdAnnual;
      merged.qcdAnnualB = 0;
    }
  } else {
    merged.qcdAnnualA = Math.max(0, Number(merged.qcdAnnualA) || 0);
    merged.qcdAnnualB = merged.household === "couple" ? Math.max(0, Number(merged.qcdAnnualB) || 0) : 0;
  }

  // 5. Normalize expectedInheritances & oneTimeExpenses & HSA & ACA
  merged.oneTimeExpenses = Array.isArray(rawPlan.oneTimeExpenses) ? rawPlan.oneTimeExpenses : [];
  merged.expectedInheritances = Array.isArray(rawPlan.expectedInheritances)
    ? (rawPlan.expectedInheritances as ExpectedInheritance[]).map((inh, i) => ({
        ...inh,
        id: inh.id || `inh-${i + 1}`,
        recipient: (inh.recipient as string) === "spouseB" || inh.recipient === "B" ? "B" : "A",
      }))
    : [];
  merged.acaCliffGuard = typeof rawPlan.acaCliffGuard === "boolean" ? rawPlan.acaCliffGuard : false;
  if (rawPlan.hsa && typeof rawPlan.hsa === "object") {
    const h = rawPlan.hsa as Record<string, unknown>;
    merged.hsa = {
      balanceA: Math.max(0, Number(h.balanceA) || 0),
      balanceB: merged.household === "couple" ? Math.max(0, Number(h.balanceB) || 0) : 0,
      annualContribA: Math.max(0, Number(h.annualContribA) || 0),
      annualContribB: merged.household === "couple" ? Math.max(0, Number(h.annualContribB) || 0) : 0,
      coverageType:
        h.coverageType === "self" || h.coverageType === "self_only"
          ? "self"
          : h.coverageType === "family"
          ? "family"
          : merged.household === "couple"
          ? "family"
          : "self",
      useForMedicalInRetirement: h.useForMedicalInRetirement !== false,
    };
  }

  // 6. intakeAdded flags
  const rawAdded =
    rawPlan.intakeAdded && typeof rawPlan.intakeAdded === "object"
      ? { ...(rawPlan.intakeAdded as Record<string, boolean>) }
      : {};
  if ((merged.iraBasisA || 0) > 0 || (merged.iraBasisB || 0) > 0) rawAdded.iraBasis = true;
  if ((merged.qcdAnnualA || 0) > 0 || (merged.qcdAnnualB || 0) > 0) rawAdded.qcd = true;
  if (
    merged.hsa &&
    (merged.hsa.balanceA > 0 ||
      merged.hsa.balanceB > 0 ||
      merged.hsa.annualContribA > 0 ||
      merged.hsa.annualContribB > 0)
  ) {
    rawAdded.hsa = true;
  }
  merged.intakeAdded = rawAdded;

  // Derive filing status from household when an imported plan is inconsistent.
  // Qualifying surviving spouse is disabled for this release (v1.5 backlog).
  // Only the in-memory plan changes until the user edits and saves it.
  if (merged.filingStatus === "Qualifying surviving spouse") {
    merged.filingStatus = "Single";
    merged.qssNormalizedToSingle = true;
  } else if (merged.household === "single" && merged.filingStatus === "Married filing jointly") {
    merged.filingStatus = "Single";
  } else if (
    merged.household === "couple" &&
    merged.filingStatus !== "Married filing jointly" &&
    merged.filingStatus !== "Single"
  ) {
    merged.filingStatus = "Married filing jointly";
  } else if (merged.household === "single" && !merged.filingStatus) {
    merged.filingStatus = "Single";
  }

  merged.checklistDone = Array.isArray(merged.checklistDone) ? merged.checklistDone : [];
  merged.taxParamsVersion = savedTaxParamsVersion;

  return {
    plan: merged,
    envelope,
    migratedFromV1,
    hadStruckDown,
    savedTaxParamsVersion,
  };
}

export interface RunScenarioOptions {
  /** Override destination state code (e.g. "WY" for second state or ranking) */
  destStateOverride?: string;
  /** Override planned sale year per property id (null = hold for heirs, number = sell in year Y) */
  propertySaleOverrides?: Record<string, number | null>;
  /** Include heirs' liquidation selling costs + WA real estate excise tax on held properties (default false; true for Hold-vs-Sell) */
  heirsLiquidationCosts?: boolean;
}

interface ActivePropertyRuntime {
  prop: PropertyAsset;
  sched: MortgageSchedule;
  basis: number;
  accumulatedDepreciation: number;
  sold: boolean;
  saleYear: number | null;
}

interface TrialResult {
  convA: number;
  convB: number;
  convTotal: number;
  taxableConv: number;
  iraWithheld: number;
  tradA: number;
  tradB: number;
  iraBasisA: number;
  iraBasisB: number;
  rothA: number;
  rothB: number;
  cash: number;
  brok: number;
  brokBasis: number;
  ltcg: number;
  tax: YearTaxResult;
  outflow: number;
  fromCash: number;
  sold: number;
  fromRoth: number;
  fromTrad: number;
  fromTradTaxable: number;
  earlyPenalty: number;
  withheldPenalty: number;
  tradPenalty: number;
  surplus: number;
  unfunded: number;
  acaMagi: number;
  acaRes: AcaPtcResult | null;
  netHealthPrem: number;
  hsaWithdraw: number;
}

export function runScenario(
  st: PlanInput,
  scenarioId: ScenarioId,
  strategyId: StrategyId,
  waTaxForceOverride?: boolean,
  policy?: CandidatePolicy,
  options?: RunScenarioOptions
): ScenarioRun {
  assertHouseholdComplete(st);
  st = planForEngine(st);
  const isCouple = st.household === "couple";
  const inf = 0.025;
  const ret = 0.06;
  // BUG-005: Lifetime tax is deflated at the app's 2.5% inflation rate (true today's dollars).
  // v1.2 models enacted law unconditionally unless explicitly overridden by an internal test hook
  const waTaxActive = waTaxForceOverride !== undefined ? waTaxForceOverride : true;

  const startYear = resolvePlanStartYear(st);
  const deathYearA = st.birthYearA + (st.deathAgeA || 92);
  const deathYearB = isCouple ? st.birthYearB + (st.deathAgeB || 94) : deathYearA;
  const firstDeathYear = isCouple ? Math.min(deathYearA, deathYearB) : deathYearA;
  const secondDeathYear = Math.max(startYear, isCouple ? Math.max(deathYearA, deathYearB) : deathYearA);
  const rmdAgeA = st.birthYearA <= 1959 ? 73 : 75;
  const rmdAgeB = st.birthYearB <= 1959 ? 73 : 75;
  const retireYearA = st.birthYearA + st.retireAgeA;
  const retireYearB = st.birthYearB + st.retireAgeB;
  const medAgeA = st.medicareAgeA || 65;
  const medAgeB = st.medicareAgeB || 65;

  const homeStateCode = normalizeStateCode(st.homeState) || "WA";
  const resolvedDests = resolveDestStates(st);
  const destCode =
    normalizeStateCode(options?.destStateOverride) ||
    resolvedDests[0] ||
    homeStateCode;

  let tradA = Math.max(0, st.preTaxA || 0);
  let tradB = isCouple ? Math.max(0, st.preTaxB || 0) : 0;
  let iraBasisA = Math.min(tradA, Math.max(0, st.iraBasisA || 0));
  let iraBasisB = isCouple ? Math.min(tradB, Math.max(0, st.iraBasisB || 0)) : 0;
  const rothFracA = isCouple ? (st.rothSplitA != null ? st.rothSplitA / 100 : 0.55) : 1;
  let rothA = Math.max(0, (st.rothBal || 0) * rothFracA);
  let rothB = isCouple ? Math.max(0, (st.rothBal || 0) * (1 - rothFracA)) : 0;
  let cash = Math.max(0, st.cashBal || 0);
  let brok = Math.max(0, st.brokerageBal || 0);
  let brokBasis = resolveBrokerageBasis(st);
  let hsaA = Math.max(0, st.hsa?.balanceA || 0);
  let hsaB = isCouple ? Math.max(0, st.hsa?.balanceB || 0) : 0;

  const pensions = resolvePensions(st);
  const oneTimeExpenses = st.oneTimeExpenses ?? [];
  const expectedInheritances = st.expectedInheritances ?? [];
  const bridgeIncomes = st.bridgeIncomes ?? [];

  interface InheritedTradRuntime {
    balance: number;
    receiveYear: number;
    originalDeathYear: number;
    deadlineYear: number;
    recipient: "A" | "B";
    decedentWasTakingRmds: boolean;
    strategy: "even_10yr" | "rmd_then_year10";
  }
  interface InheritedRothRuntime {
    balance: number;
    deadlineYear: number;
  }
  const inhTradAccounts: InheritedTradRuntime[] = [];
  const inhRothAccounts: InheritedRothRuntime[] = [];

  const preMedCfg = st.preMedicareHealth;
  const preMedEnabled = !!(preMedCfg?.enabled && preMedCfg.coverageType !== "none");
  let cobraMonthsRemaining =
    preMedEnabled && preMedCfg?.coverageType === "cobra"
      ? Math.max(0, Math.min(18, preMedCfg.cobraMonths ?? 18))
      : 0;
  const acaCrossingYears: number[] = [];
  const acaLostSubsidyByYear: Record<number, number> = {};
  const acaGuardCannotHelpYears: number[] = [];
  const acaMedicaidRangeYears: number[] = [];
  let acaTotalLostSubsidy = 0;
  let acaUsedEstimatedBenchmark = false;
  let acaGuardEverActive = false;

  // Build property runtimes with amortization schedules
  const resolvedProps = resolveProperties(st);
  const props: ActivePropertyRuntime[] = resolvedProps.map((prop) => {
    const override = options?.propertySaleOverrides?.[prop.id];
    let saleYear: number | null =
      override !== undefined ? override : prop.plannedSaleYear ?? null;
    // Legacy compatibility: when keepWaRealEstate is false on relocate and no explicit override,
    // sell WA property at moveYear if not already scheduled
    if (
      override === undefined &&
      saleYear == null &&
      scenarioId === "relocate" &&
      st.keepWaRealEstate === false &&
      prop.state === "WA"
    ) {
      saleYear = st.moveYear || 2028;
    }
    return {
      prop,
      sched: buildMortgageSchedule(
        prop.mortgageBalance,
        prop.annualMortgagePayment,
        prop.mortgagePayoffYear,
        startYear
      ),
      basis: prop.costBasis,
      accumulatedDepreciation: Math.max(0, prop.accumulatedDepreciation ?? 0),
      sold: false,
      saleYear,
    };
  });

  const propValueAt = (p: PropertyAsset, year: number): number =>
    p.currentValue * Math.pow(1 + (p.appreciationRate ?? 0.03), Math.max(0, year - startYear));

  const schedule: ScheduleRow[] = [];
  const netWorth: NetWorthPoint[] = [];
  let totalConv = 0;
  let upfrontConvTax2627 = 0;
  let pvLifetimeIncIrmaa = 0;
  let nomLifetimeIncIrmaa = 0;
  let pvIrmaa = 0;
  let realStateTax = 0;
  let realPreMoveStateTax = 0;
  let peakFedBracket = 0;
  let tradFallbackYears = 0;
  let rolledOverAtFirstDeath = false;

  for (let year = startYear; year <= secondDeathYear; year++) {
    const t = year - startYear;
    const idx = Math.pow(1 + inf, t);
    // Published tax rules and default estimates are anchored to calendar year 2026.
    // idx remains the index for the user's own inputs, entered at the plan's start.
    const taxIdx = Math.pow(1 + inf, Math.max(0, year - 2026));
    const realFac = 1 / Math.pow(1 + inf, t);
    const ageA = year - st.birthYearA;
    // A single new plan has no spouse data; keep the unused output finite.
    const ageB = !isCouple && st.newPlanChoices ? year - st.birthYearA : year - st.birthYearB;
    const aliveA = year <= deathYearA;
    const aliveB = isCouple && year <= deathYearB;

    if (isCouple && !rolledOverAtFirstDeath && (!aliveA || !aliveB)) {
      rolledOverAtFirstDeath = true;
      const aDiedFirst = !aliveA && aliveB;
      if (aDiedFirst) {
        tradB += tradA;
        tradA = 0;
        iraBasisB += iraBasisA;
        iraBasisA = 0;
        rothB += rothA;
        rothA = 0;
        hsaB += hsaA;
        hsaA = 0;
      } else if (aliveA && !aliveB) {
        tradA += tradB;
        tradB = 0;
        iraBasisA += iraBasisB;
        iraBasisB = 0;
        rothA += rothB;
        rothB = 0;
        hsaA += hsaB;
        hsaB = 0;
      }
      if (st.propertyRegime === "community") brokBasis = brok;
      else brokBasis = brokBasis + 0.5 * Math.max(0, brok - brokBasis);

      // step-up on held properties at first death (John §1.4)
      for (const pr of props) {
        if (pr.sold) continue;
        const fmv = propValueAt(pr.prop, year);
        if (pr.prop.ownership === "community") {
          pr.basis = fmv;
          pr.accumulatedDepreciation = 0;
        } else if (pr.prop.ownership === "joint_common_law") {
          pr.basis = pr.basis + 0.5 * Math.max(0, fmv - pr.basis);
          pr.accumulatedDepreciation = pr.accumulatedDepreciation * 0.5;
        } else if (
          (pr.prop.ownership === "spouseA" && aDiedFirst) ||
          (pr.prop.ownership === "spouseB" && !aDiedFirst)
        ) {
          pr.basis = fmv;
          pr.accumulatedDepreciation = 0;
        }
      }
    }

    const bothAlive = aliveA && aliveB;
    let isMFJ = false;
    let bracketKey: "mfj" | "single" | "hoh" = "single";
    if (isCouple) {
      if (st.filingStatus === "Single") {
        isMFJ = false;
        bracketKey = "single";
      } else if (bothAlive) {
        isMFJ = true;
        bracketKey = "mfj";
      } else if (
        // Unreachable from the UI and from load/import. Proper QSS rules are on the v1.5 backlog.
        st.filingStatus === "Qualifying surviving spouse" &&
        year <= firstDeathYear + 2
      ) {
        isMFJ = true;
        bracketKey = "mfj";
      } else {
        isMFJ = false;
        bracketKey = "single";
      }
    } else {
      if (
        st.filingStatus === "Married filing jointly" ||
        // QSS is unreachable from the UI and from load/import; see the v1.5 backlog.
        (st.filingStatus === "Qualifying surviving spouse" && t < 2)
      ) {
        isMFJ = true;
        bracketKey = "mfj";
      } else if (st.filingStatus === "Head of household") {
        isMFJ = false;
        bracketKey = "hoh";
      } else {
        isMFJ = false;
        bracketKey = "single";
      }
    }

    const activeStateCode =
      scenarioId === "relocate" && year >= st.moveYear ? destCode : homeStateCode;
    const stateShort = stateNameFromCode(activeStateCode) || activeStateCode;
    const waActiveThisYear = activeStateCode === "WA" && waTaxActive && year >= 2028;

    const milestones: string[] = [];
    if (isCouple) {
      if (year === retireYearA && year === retireYearB) {
        milestones.push("Retire (both)");
      } else {
        if (year === retireYearA) milestones.push("Retire (You)");
        if (year === retireYearB) milestones.push("Retire (Spouse)");
      }
    } else if (year === retireYearA) {
      milestones.push("Retire");
    }
    if (aliveA && ageA === medAgeA) milestones.push(isCouple ? "Med A" : "Medicare");
    if (isCouple && aliveB && ageB === medAgeB) milestones.push("Med B");
    if (year === 2028 && activeStateCode === "WA") milestones.push("WA 9.9%");
    if (scenarioId === "relocate" && year === st.moveYear) milestones.push("Move");
    if (st.ssEnabled && aliveA && ageA === (st.ssClaimAgeA || 70))
      milestones.push(isCouple ? "SS A" : "SS");
    if (isCouple && st.ssEnabled && aliveB && ageB === (st.ssClaimAgeB || 70))
      milestones.push("SS B");
    if (aliveA && ageA === rmdAgeA) milestones.push(isCouple ? "RMD A" : "RMD");
    if (isCouple && aliveB && ageB === rmdAgeB) milestones.push("RMD B");
    if (isCouple && year === firstDeathYear) milestones.push("1st death");
    if (year === secondDeathYear) milestones.push(isCouple ? "2nd death" : "End");

    // Process any property sales closing at start of year Y
    let propSaleLtcg = 0;
    let propSale1250 = 0;
    let propSaleCollectible = 0;
    let propSaleRealEstateLtcg = 0;
    let propSalePreTaxProceeds = 0;
    let propSaleUnderwaterShortfall = 0;
    let propSaleExtraSitusTax = 0;

    const isSurvivingSpouseWithin2Yr =
      isCouple && !bothAlive && year >= firstDeathYear && year <= firstDeathYear + 2;

    for (const pr of props) {
      if (pr.sold) continue;
      if (pr.saleYear != null && year === pr.saleYear) {
        const valY = propValueAt(pr.prop, year);
        const sellCosts = (pr.prop.sellingCostPct ?? 0.06) * valY;
        const reet =
          pr.prop.isRealEstate && pr.prop.state === "WA"
            ? calcWaStateReet(valY, year) + (pr.prop.localReetPct ?? 0.005) * valY
            : 0;
        const amountRealized = Math.max(0, valY - sellCosts - reet);
        const mortPayoff = mortgageBalanceAtStartOfYear(pr.sched, year, startYear);
        const gainChar = calcPropertySaleGainCharacter({
          property: { ...pr.prop, costBasis: pr.basis, accumulatedDepreciation: pr.accumulatedDepreciation },
          amountRealized,
          isMFJ,
          isSurvivingSpouseWithin2Yr,
        });
        propSaleLtcg += gainChar.ltcgGain;
        propSale1250 += gainChar.unrecaptured1250Gain;
        propSaleCollectible += gainChar.collectibleGain;
        if (pr.prop.isRealEstate) {
          propSaleRealEstateLtcg += gainChar.ltcgGain + gainChar.unrecaptured1250Gain;
        }
        // Situs state income tax if real estate sits in a different state than domicile (John §1.3)
        if (
          pr.prop.isRealEstate &&
          pr.prop.state !== activeStateCode &&
          gainChar.totalTaxableGain > 0
        ) {
          const situsTax = calcStateIncomeTax(
            pr.prop.state,
            gainChar.totalTaxableGain,
            gainChar.totalTaxableGain,
            isMFJ,
            year,
            waTaxActive,
            taxIdx,
            { realEstateLtcg: gainChar.totalTaxableGain }
          );
          const domTaxOnGain = calcStateIncomeTax(
            activeStateCode,
            gainChar.totalTaxableGain,
            gainChar.totalTaxableGain,
            isMFJ,
            year,
            waTaxActive,
            taxIdx,
            { realEstateLtcg: gainChar.totalTaxableGain }
          );
          const extra = Math.max(
            0,
            situsTax.incTax + situsTax.cgTax - (domTaxOnGain.incTax + domTaxOnGain.cgTax)
          );
          propSaleExtraSitusTax += extra;
        }
        const netPreTax = amountRealized - mortPayoff;
        if (netPreTax >= 0) {
          propSalePreTaxProceeds += netPreTax;
        } else {
          propSaleUnderwaterShortfall += -netPreTax;
        }
        pr.sold = true;
        milestones.push("Sell " + (pr.prop.name || "Property"));
      }
    }

    // Compute current property equity & fixed-nominal mortgage payments for held properties
    let curHomeEq = 0;
    let annualMortgageOutflow = 0;
    let annualRentalIncome = 0;
    for (const pr of props) {
      if (pr.sold) continue;
      const valY = propValueAt(pr.prop, year);
      const mortY = mortgageBalanceAtStartOfYear(pr.sched, year, startYear);
      curHomeEq += Math.max(0, valY - mortY);
      annualMortgageOutflow += mortgagePaymentInYear(pr.sched, year);
      if (pr.prop.type === "rental_property" && (pr.prop.netAnnualRentalIncome || 0) > 0) {
        annualRentalIncome += (pr.prop.netAnnualRentalIncome || 0) * idx;
      }
    }

    const curInhTrad = inhTradAccounts.reduce((s, a) => s + a.balance, 0);
    const curInhRoth = inhRothAccounts.reduce((s, a) => s + a.balance, 0);
    const curHsa = hsaA + hsaB;
    netWorth.push({
      year,
      ageA,
      ageB,
      aliveA,
      aliveB,
      traditional: Math.round(tradA + tradB + curInhTrad),
      roth: Math.round(rothA + rothB + curInhRoth),
      taxable: Math.round(cash + brok),
      homeEquity: Math.round(curHomeEq),
      hsa: Math.round(curHsa),
      total: Math.round(tradA + tradB + rothA + rothB + cash + brok + curInhTrad + curInhRoth + curHsa),
      totalWithHome: Math.round(
        tradA + tradB + rothA + rothB + cash + brok + curInhTrad + curInhRoth + curHsa + curHomeEq
      ),
      realFac,
      milestones,
    });

    // Process expected inheritances received in this year
    for (const inh of expectedInheritances) {
      if (inh.year === year && inh.amount > 0) {
        const amt = inh.inflationAdjusted !== false ? inh.amount * idx : inh.amount;
        if (inh.type === "cash_or_stepped_up_brokerage" || inh.type === "property") {
          brok += amt;
          brokBasis += amt;
          milestones.push("Inheritance (" + (inh.label || "Estate") + ")");
        } else if (inh.type === "inherited_roth_ira") {
          const deadlineYear = (inh.inheritedIraOriginalDeathYear ?? inh.year) + 10;
          inhRothAccounts.push({ balance: amt, deadlineYear });
          milestones.push("Inherited Roth IRA");
        } else if (inh.type === "inherited_traditional_ira") {
          const deadlineYear = (inh.inheritedIraOriginalDeathYear ?? inh.year) + 10;
          inhTradAccounts.push({
            balance: amt,
            receiveYear: inh.year,
            originalDeathYear: inh.inheritedIraOriginalDeathYear ?? inh.year,
            deadlineYear,
            recipient: (inh.recipient as string) === "spouseB" || inh.recipient === "B" ? "B" : "A",
            decedentWasTakingRmds: inh.decedentWasTakingRmds !== false,
            strategy: inh.distributionStrategy || "even_10yr",
          });
          milestones.push("Inherited Traditional IRA");
        }
      }
    }

    // Distributions from active Inherited Traditional & Roth IRAs
    let inhTradDistTotal = 0;
    for (const acc of inhTradAccounts) {
      if (acc.balance <= 0 || year <= acc.originalDeathYear) continue;
      const yearsLeft = Math.max(1, acc.deadlineYear - year + 1);
      let dist = 0;
      if (yearsLeft <= 1) {
        dist = acc.balance;
      } else if (acc.strategy === "rmd_then_year10") {
        if (acc.decedentWasTakingRmds) {
          const recAge = acc.recipient === "B" && isCouple ? ageB : ageA;
          const div = singleLifeDivisor(recAge);
          dist = Math.min(acc.balance, acc.balance / div);
        } else {
          dist = 0;
        }
      } else {
        // even_10yr default
        dist = Math.min(acc.balance, acc.balance / yearsLeft);
      }
      acc.balance = Math.max(0, acc.balance - dist);
      inhTradDistTotal += dist;
    }
    for (const acc of inhRothAccounts) {
      if (acc.balance <= 0) continue;
      if (year >= acc.deadlineYear || year === secondDeathYear) {
        brok += acc.balance;
        brokBasis += acc.balance;
        acc.balance = 0;
      }
    }

    // Per-person RMDs & Age 70.5+ QCDs (IRC §408(d)(8)(B): QCD from pre-tax dollars only, never reduces basis)
    const rmdA =
      aliveA && ageA >= rmdAgeA && tradA > 0 ? Math.min(tradA, tradA / ultDivisor(ageA)) : 0;
    const rmdB =
      aliveB && ageB >= rmdAgeB && tradB > 0 ? Math.min(tradB, tradB / ultDivisor(ageB)) : 0;
    const qcdCap = getQcdLimit(year, inf);
    const qcdReqA =
      st.qcdAnnualA != null
        ? st.qcdAnnualA
        : (st.qcdAnnual || 0) * (isCouple ? 0.5 : 1);
    const qcdReqB =
      isCouple
        ? st.qcdAnnualB != null
          ? st.qcdAnnualB
          : (st.qcdAnnual || 0) * 0.5
        : 0;
    const eligQcdA = aliveA && (ageA >= 71 || (ageA === 70 && (st.birthMonthA ?? 6) <= 6));
    const eligQcdB = isCouple && aliveB && (ageB >= 71 || (ageB === 70 && (st.birthMonthB ?? 6) <= 6));
    const preTaxOnlyA = Math.max(0, tradA - iraBasisA);
    const preTaxOnlyB = Math.max(0, tradB - iraBasisB);
    const qcdA = eligQcdA ? Math.min(preTaxOnlyA, qcdCap, Math.max(0, qcdReqA) * idx) : 0;
    const qcdB = eligQcdB ? Math.min(preTaxOnlyB, qcdCap, Math.max(0, qcdReqB) * idx) : 0;
    const remRmdA = Math.max(0, rmdA - qcdA);
    const remRmdB = Math.max(0, rmdB - qcdB);
    tradA = Math.max(0, tradA - (qcdA + remRmdA));
    tradB = Math.max(0, tradB - (qcdB + remRmdB));

    // Pre-retirement wages & contributions (with SECURE 2.0 §603 mandatory Roth catch-up)
    const wagesAGross = aliveA && year < retireYearA ? (st.preRetireWagesA || 0) * idx : 0;
    const wagesBGross = aliveB && year < retireYearB ? (st.preRetireWagesB || 0) * idx : 0;
    const retLim = getRetirementLimits(year, inf);

    const calcSpouseContrib = (
      working: boolean,
      age: number,
      grossWages: number,
      reqPreTax: number,
      reqRoth: number,
      reqMatch: number
    ) => {
      if (!working || grossWages <= 0) {
        return { actualPreTax: 0, actualRoth: 0, actualMatch: 0 };
      }
      const catchup401k =
        age >= 60 && age <= 63
          ? retLim.superCatchup60to63
          : age >= 50
          ? retLim.catchup50
          : 0;
      const iraCap = retLim.iraBase + (age >= 50 ? retLim.iraCatchup50 : 0);
      const totalEmpCap = Math.min(grossWages, retLim.electiveDeferral + catchup401k + iraCap);
      const preTaxReq = Math.max(0, Math.min(totalEmpCap, reqPreTax * idx));
      const rothReq = Math.max(0, Math.min(Math.max(0, totalEmpCap - preTaxReq), reqRoth * idx));

      // SECURE 2.0 §603: if age >= 50 and prior-year wages > threshold, 401(k) catch-up must be Roth
      const priorYearWages = grossWages / (1 + inf);
      const mandatoryRothCatchup = age >= 50 && priorYearWages > retLim.rothCatchupWageThreshold;
      let actualPreTax = preTaxReq;
      let actualRoth = rothReq;
      if (mandatoryRothCatchup && preTaxReq > retLim.electiveDeferral) {
        const forcedRoth = Math.min(catchup401k, preTaxReq - retLim.electiveDeferral);
        actualPreTax = Math.max(0, preTaxReq - forcedRoth);
        actualRoth += forcedRoth;
      }
      const empBase401k = Math.min(retLim.electiveDeferral, actualPreTax + actualRoth);
      const maxMatch = Math.max(0, retLim.limit415c - empBase401k);
      const actualMatch = Math.max(0, Math.min(maxMatch, reqMatch * idx));
      return { actualPreTax, actualRoth, actualMatch };
    };

    const cAWork = calcSpouseContrib(
      aliveA && year < retireYearA,
      ageA,
      wagesAGross,
      st.contribPreTaxA || 0,
      st.contribRothA || 0,
      st.employerMatchA || 0
    );
    const cBWork = calcSpouseContrib(
      isCouple && aliveB && year < retireYearB,
      ageB,
      wagesBGross,
      st.contribPreTaxB || 0,
      st.contribRothB || 0,
      st.employerMatchB || 0
    );
    tradA += cAWork.actualPreTax + cAWork.actualMatch;
    tradB += cBWork.actualPreTax + cBWork.actualMatch;
    rothA += cAWork.actualRoth;
    rothB += cBWork.actualRoth;
    const wagesA = Math.max(0, wagesAGross - cAWork.actualPreTax);
    const wagesB = Math.max(0, wagesBGross - cBWork.actualPreTax);

    const anyWorking = (aliveA && year < retireYearA) || (isCouple && aliveB && year < retireYearB);
    const brokContribY = anyWorking ? Math.max(0, (st.contribBrokerage || 0) * idx) : 0;
    if (brokContribY > 0) {
      brok += brokContribY;
      brokBasis += brokContribY;
    }

    // HSA contributions (pre-Medicare only, capped at IRS self/family + $1,000 catch-up at 55+)
    let hsaContribA = 0;
    let hsaContribB = 0;
    if (st.hsa) {
      const hsaLim = getHsaLimits(year, inf);
      const eligHsaA = aliveA && ageA < medAgeA;
      const eligHsaB = isCouple && aliveB && ageB < medAgeB;
      const reqHsaA = eligHsaA ? Math.max(0, (st.hsa.annualContribA || 0) * idx) : 0;
      const reqHsaB = eligHsaB ? Math.max(0, (st.hsa.annualContribB || 0) * idx) : 0;
      const catchA = eligHsaA && ageA >= 55 ? hsaLim.catchup55 : 0;
      const catchB = eligHsaB && ageB >= 55 ? hsaLim.catchup55 : 0;
      if (st.hsa.coverageType === "family" && isCouple) {
        const baseCap = hsaLim.family;
        const capA = baseCap + catchA;
        hsaContribA = Math.min(reqHsaA, capA);
        const baseUsedByA = Math.min(baseCap, hsaContribA);
        const remBaseForB = Math.max(0, baseCap - baseUsedByA);
        hsaContribB = Math.min(reqHsaB, remBaseForB + catchB);
      } else {
        const baseCap = st.hsa.coverageType === "family" ? hsaLim.family : hsaLim.self;
        hsaContribA = Math.min(reqHsaA, baseCap + catchA);
        hsaContribB = Math.min(reqHsaB, baseCap + catchB);
      }
      hsaA += hsaContribA;
      hsaB += hsaContribB;
    }
    const hsaContribTotal = hsaContribA + hsaContribB;
    const caHsaAddback =
      activeStateCode === "CA" && st.hsa
        ? hsaContribTotal + (hsaA + hsaB) * 0.02
        : 0;

    // Pensions (PensionStream[])
    let pension = 0;
    let stateExemptPension = 0;
    for (const p of pensions) {
      const isA = p.owner !== "B";
      const ownerBirth = isA ? st.birthYearA : st.birthYearB;
      const ownerAlive = isA ? aliveA : aliveB;
      const spouseAlive = isA ? aliveB : aliveA;
      const startYear = ownerBirth + p.startAge;
      if (year < startYear || p.annualAmount <= 0) continue;
      let nomBase = 0;
      if (p.colaType === "inflation") {
        nomBase = p.annualAmount * idx;
      } else if (p.colaType === "fixed") {
        const rate = Math.max(0, Math.min(0.10, p.customColaRate ?? 0));
        nomBase = p.annualAmount * Math.pow(1 + rate, year - startYear);
      } else {
        nomBase = p.annualAmount;
      }
      let paid = 0;
      if (ownerAlive) {
        paid = nomBase;
      } else if (isCouple && spouseAlive) {
        const pct = p.survivorPct === null ? 50 : p.survivorPct;
        if (pct > 0) paid = nomBase * (pct / 100);
      }
      pension += paid;
      if (p.stateTaxExempt) stateExemptPension += paid;
    }

    // Bridge income & Self-Employment tax
    let bridgeTotal = 0;
    let seIncA = 0;
    let seIncB = 0;
    for (const b of bridgeIncomes) {
      const isA = b.owner !== "B";
      const ownerAlive = isA ? aliveA : aliveB;
      if (!ownerAlive || year < b.startYear || year > b.endYear || b.annualAmount <= 0) continue;
      const amt = b.inflationAdjusted ? b.annualAmount * idx : b.annualAmount;
      bridgeTotal += amt;
      if (b.isSelfEmployment) {
        if (isA) seIncA += amt;
        else seIncB += amt;
      }
    }
    const seResA = calcSelfEmploymentTax({
      seIncome: seIncA,
      w2Wages: wagesAGross,
      year,
      isMFJ,
      otherSpouseEarned: wagesBGross,
      inf,
    });
    const seResB = calcSelfEmploymentTax({
      seIncome: seIncB,
      w2Wages: wagesBGross,
      year,
      isMFJ,
      otherSpouseEarned: wagesAGross + 0.9235 * seIncA,
      inf,
    });
    const seTaxTotal = seResA.seTax + seResB.seTax;
    const halfSeDedTotal = seResA.halfSeDeduction + seResB.halfSeDeduction;

    const otherInc = (st.otherIncome || 0) * idx + annualRentalIncome;
    const ssGross = st.ssEnabled
      ? calcSocialSecurityYear({
          isCouple,
          aliveA,
          aliveB,
          ageA,
          ageB,
          birthYearA: st.birthYearA,
          birthYearB: st.birthYearB,
          deathAgeA: st.deathAgeA,
          deathAgeB: st.deathAgeB,
          piaA: st.ssBenefitA || 0,
          piaB: st.ssBenefitB || 0,
          claimAgeA: st.ssClaimAgeA || 70,
          claimAgeB: st.ssClaimAgeB || 70,
          idx,
        })
      : 0;

    // Approximate taxable RMD for initial bracket-room estimate (exact Form 8606 computed in trial())
    const approxProRataA = calcForm8606AnnualProRata({
      basisStart: iraBasisA,
      tradRemainingBeforeGrowth: tradA,
      totalNonQcdDistAndConv: remRmdA,
      ret,
    });
    const approxProRataB = calcForm8606AnnualProRata({
      basisStart: iraBasisB,
      tradRemainingBeforeGrowth: tradB,
      totalNonQcdDistAndConv: remRmdB,
      ret,
    });
    const baseOrdNoSSNoRmd = Math.max(
      0,
      wagesA +
        wagesB +
        pension +
        otherInc +
        bridgeTotal +
        inhTradDistTotal -
        hsaContribTotal -
        halfSeDedTotal
    );
    const baseOrdNoSS = baseOrdNoSSNoRmd + approxProRataA.taxableAmount + approxProRataB.taxableAmount;

    const enrolledNow =
      (aliveA && ageA >= medAgeA ? 1 : 0) + (aliveB && ageB >= medAgeB ? 1 : 0);
    let priorIrmaaPaid = 0;
    if (enrolledNow > 0 && year === startYear && st.priorMagiY2 > 0) {
      priorIrmaaPaid =
        calcIrmaaPerPerson(st.priorMagiY2, isMFJ, startYear, inf).surcharge * enrolledNow;
    } else if (enrolledNow > 0 && year === startYear + 1 && st.priorMagiY1 > 0) {
      priorIrmaaPaid =
        calcIrmaaPerPerson(st.priorMagiY1, isMFJ, startYear + 1, inf).surcharge * enrolledNow;
    }

    const aliveA2 = year + 2 <= deathYearA;
    const aliveB2 = isCouple && year + 2 <= deathYearB;
    const enrolledInPlus2 =
      (aliveA2 && ageA + 2 >= medAgeA ? 1 : 0) + (aliveB2 && ageB + 2 >= medAgeB ? 1 : 0);
    const isMFJPlus2 = isCouple && aliveA2 && aliveB2 && st.filingStatus !== "Single";
    const seniors65Count = (aliveA && ageA >= 65 ? 1 : 0) + (aliveB && ageB >= 65 ? 1 : 0);
    const adults55To64Count =
      (aliveA && ageA >= 55 && ageA < 65 ? 1 : 0) +
      (aliveB && ageB >= 55 && ageB < 65 ? 1 : 0);

    const fedLaw = federalLawParams(year, idx, inf);
    const stdDedEst =
      fedLaw.std[bracketKey] * fedLaw.idx +
      seniors65Count * fedLaw.ageAdd[bracketKey] * fedLaw.idx;
    const availTrad = tradA + tradB;

    let desiredConv = 0;
    let bindingConstraint: BindingConstraintKind = "baseline";
    let limiter = "No conversion (Baseline)";
    let policyIrmaaAware = false;

    if (scenarioId !== "baseline") {
      if (!policy || policy.none) {
        bindingConstraint = "policy_none";
        limiter = "No conversion under this policy";
      } else if (availTrad <= 1000) {
        bindingConstraint = "balance_exhausted";
        limiter = "Traditional IRA balance exhausted ($0 remaining)";
      } else {
        const taxableSSBase = calcTaxableSS(ssGross, baseOrdNoSS, isMFJ);
        const baseOrdAll = baseOrdNoSS + taxableSSBase;
        const isRmdActive = (aliveA && ageA >= rmdAgeA) || (aliveB && ageB >= rmdAgeB);
        const roomTo = (rate: number) =>
          Math.max(
            0,
            getFedBracketTop(rate, isMFJ, idx, bracketKey, year, inf) + stdDedEst - baseOrdAll
          );
        policyIrmaaAware = !!policy.irmaaAware;

        if (policy.drain) {
          desiredConv = availTrad;
          bindingConstraint = "drain";
          limiter = "Convert remaining Traditional IRA toward $0 for heirs";
        } else {
          const rate = policy.preRate && year <= 2027 ? policy.preRate : policy.rate;
          if (!rate) {
            desiredConv = 0;
            bindingConstraint = "policy_none";
            limiter = "No conversion under this policy";
          } else {
            desiredConv = roomTo(rate);
            bindingConstraint = "bracket_ceiling";
            limiter =
              "Fill to top of " +
              rateLabel(rate) +
              " federal bracket" +
              (policy.preRate && year <= 2027 ? " (pre-2028 window)" : "");
          }
        }

        if (policy.pauseRmd && isRmdActive) {
          desiredConv = 0;
          bindingConstraint = "rmd_pause";
          limiter = "Paused conversions once RMDs start";
        }

        if (policy.annualCap) {
          const capVal = policy.annualCap * idx;
          if (desiredConv > capVal) {
            desiredConv = capVal;
            bindingConstraint = "annual_cap";
            limiter = "Annual conversion cap (" + fmtUsd(capVal) + "/yr indexed)";
          }
        }

        if (policy.startYear && year < policy.startYear) {
          desiredConv = 0;
          bindingConstraint = "window";
          limiter = "Outside policy conversion window (starts " + policy.startYear + ")";
        }
        if (policy.stopYear && year > policy.stopYear) {
          desiredConv = 0;
          bindingConstraint = "window";
          limiter = "Outside policy conversion window (stopped after " + policy.stopYear + ")";
        }

        if (policy.sleeve) {
          const sleeveVal = policy.sleeve * idx;
          const maxAbove = Math.max(0, availTrad - sleeveVal);
          if (desiredConv > maxAbove) {
            desiredConv = maxAbove;
            bindingConstraint = "sleeve";
            limiter =
              "Preserving Traditional sleeve (" +
              fmtUsd(sleeveVal) +
              ") for QCDs & late-life medical deductions";
          }
        }

        if (st.bracket24Guard && desiredConv > roomTo(0.24)) {
          desiredConv = roomTo(0.24);
          bindingConstraint = "bracket_24_guard";
          limiter = "Guardrail: capped at top of 24% federal bracket";
        }

        if (desiredConv > availTrad) {
          desiredConv = availTrad;
          bindingConstraint = "balance_exhausted";
          limiter = "Converted remaining Traditional IRA balance (now $0)";
        }
      }
    }

    desiredConv = Math.max(0, Math.floor(desiredConv / 1000) * 1000);
    if (desiredConv > availTrad) {
      desiredConv = availTrad;
      if (scenarioId !== "baseline") {
        bindingConstraint = "balance_exhausted";
        limiter = "Converted remaining Traditional IRA balance (now $0)";
      }
    }

    // One-time expenses in this year
    let oneTimeExpY = 0;
    for (const e of oneTimeExpenses) {
      if (e.year === year && e.amount > 0) {
        oneTimeExpY += e.inflationAdjusted ? e.amount * idx : e.amount;
        milestones.push(e.label || "One-time expense");
      }
    }

    // Pre-Medicare health insurance & ACA Marketplace / COBRA setup for this year
    const covPreMedA = aliveA && year >= retireYearA && ageA < medAgeA;
    const covPreMedB = isCouple && aliveB && year >= retireYearB && ageB < medAgeB;
    const preMedActiveThisYear = preMedEnabled && (covPreMedA || covPreMedB);
    let cobraMonthsThisYear = 0;
    let acaFracThisYear = 0;
    let cobraPremThisYear = 0;
    let slcspFullYear = 0;
    let planPremFullYear = 0;
    let flatEmployerPremThisYear = 0;
    const acaHouseholdSize = Math.max(
      1,
      Math.round(preMedCfg?.acaHouseholdSize || (aliveA && aliveB ? 2 : 1))
    );
    if (preMedActiveThisYear && preMedCfg) {
      const hcInf = preMedCfg.healthcareInflationRate ?? 0.045;
      const hcIdx = Math.pow(1 + hcInf, year - startYear);
      if (preMedCfg.coverageType === "employer_or_spouse") {
        const basePrem = preMedCfg.annualPlanPremium || preMedCfg.annualBenchmarkPremium || 0;
        flatEmployerPremThisYear = Math.max(0, basePrem * hcIdx);
      } else {
        let slcspBase = preMedCfg.annualBenchmarkPremium || 0;
        if (slcspBase <= 0) {
          slcspBase =
            ((covPreMedA ? estimateAgeRatedSlcsp(ageA) : 0) +
              (covPreMedB ? estimateAgeRatedSlcsp(ageB) : 0)) *
            Math.pow(1 + hcInf, Math.max(0, startYear - 2026));
          acaUsedEstimatedBenchmark = true;
        }
        slcspFullYear = slcspBase * hcIdx;
        const planBase =
          preMedCfg.annualPlanPremium && preMedCfg.annualPlanPremium > 0
            ? preMedCfg.annualPlanPremium
            : slcspBase;
        planPremFullYear = planBase * hcIdx;
        if (preMedCfg.coverageType === "cobra") {
          cobraMonthsThisYear = Math.min(12, cobraMonthsRemaining);
          cobraMonthsRemaining = Math.max(0, cobraMonthsRemaining - cobraMonthsThisYear);
          const cobraFrac = cobraMonthsThisYear / 12;
          acaFracThisYear = 1 - cobraFrac;
          const cobraBase =
            preMedCfg.cobraAnnualPremium && preMedCfg.cobraAnnualPremium > 0
              ? preMedCfg.cobraAnnualPremium
              : slcspBase * 1.02;
          cobraPremThisYear = cobraBase * hcIdx * cobraFrac;
        } else {
          acaFracThisYear = 1;
        }
      }
    }
    const acaMarketplaceActiveThisYear = preMedActiveThisYear && acaFracThisYear > 0;
    const acaFpl400ThisYear = acaMarketplaceActiveThisYear
      ? getAcaFpl(activeStateCode, acaHouseholdSize, year, inf) * 4
      : 0;

    const snap = { tradA, tradB, iraBasisA, iraBasisB, rothA, rothB, cash, brok, brokBasis };
    // John §2.4: Mortgage is FIXED in nominal dollars — do NOT multiply by CPI idx!
    const afterTaxSavingsOut =
      cAWork.actualRoth + cBWork.actualRoth + brokContribY + hsaContribTotal;
    const spendNeedBase =
      (st.personalSpending || 0) * idx +
      annualMortgageOutflow +
      propSaleUnderwaterShortfall +
      oneTimeExpY +
      afterTaxSavingsOut;
    const giftOut = (st.annualGifts || 0) * idx;
    const cashInflows =
      wagesA +
      wagesB +
      pension +
      otherInc +
      bridgeTotal +
      ssGross +
      remRmdA +
      remRmdB +
      inhTradDistTotal +
      propSalePreTaxProceeds;

    const makeTaxParams = (ordNoSS: number, brokLtcg: number, earlyPenalty = 0) => ({
      ordNoSS,
      ssGross,
      ltcg: brokLtcg + propSaleLtcg,
      unrecaptured1250: propSale1250,
      collectibleGain: propSaleCollectible,
      realEstateLtcg: propSaleRealEstateLtcg,
      isMFJ,
      bracketKey,
      year,
      idx,
      taxIdx,
      inf,
      seniors65Count,
      adults55To64Count,
      seniorSunset2028: st.seniorSunset2028,
      stateName: activeStateCode,
      waTaxActive,
      enrolledInPlus2,
      isMFJPlus2,
      priorIrmaaPaid,
      earlyPenalty,
      extraStateTax: propSaleExtraSitusTax,
      stateExemptPension,
      caHsaAddback,
      seTax: seTaxTotal,
    });

    const trial = (conv: number): TrialResult => {
      let tA = snap.tradA;
      let tB = snap.tradB;
      let bA = snap.iraBasisA;
      let bB = snap.iraBasisB;
      let rA = snap.rothA;
      let rB = snap.rothB;
      const csh = snap.cash;
      const brk = snap.brok;
      const basis = snap.brokBasis;
      const avail = tA + tB;

      let cA = 0;
      let cB = 0;
      if (conv > 0) {
        if (!isCouple || !aliveB) {
          cA = Math.min(conv, tA);
        } else if (!aliveA) {
          cB = Math.min(conv, tB);
        } else {
          const fracA = avail > 0 ? tA / avail : 1;
          cA = Math.min(tA, Math.round(conv * fracA));
          cB = Math.min(tB, conv - cA);
          const rem = conv - (cA + cB);
          if (rem > 0) {
            const extraA = Math.min(tA - cA, rem);
            cA += extraA;
            cB += Math.min(tB - cB, rem - extraA);
          }
        }
      }
      const cTot = cA + cB;
      tA = Math.max(0, tA - cA);
      tB = Math.max(0, tB - cB);

      // Initial Form 8606 pro-rata estimate (refined inside loop if Traditional fallback occurs)
      const initPrA = calcForm8606AnnualProRata({
        basisStart: bA,
        tradRemainingBeforeGrowth: tA,
        totalNonQcdDistAndConv: remRmdA + cA,
        ret,
      });
      const initPrB = calcForm8606AnnualProRata({
        basisStart: bB,
        tradRemainingBeforeGrowth: tB,
        totalNonQcdDistAndConv: remRmdB + cB,
        ret,
      });
      const initNoConvPrA = calcForm8606AnnualProRata({
        basisStart: bA,
        tradRemainingBeforeGrowth: tA + cA,
        totalNonQcdDistAndConv: remRmdA,
        ret,
      });
      const initNoConvPrB = calcForm8606AnnualProRata({
        basisStart: bB,
        tradRemainingBeforeGrowth: tB + cB,
        totalNonQcdDistAndConv: remRmdB,
        ret,
      });
      let taxableIraDistAndConv = initPrA.taxableAmount + initPrB.taxableAmount;
      const taxableConv = Math.max(
        0,
        taxableIraDistAndConv - (initNoConvPrA.taxableAmount + initNoConvPrB.taxableAmount)
      );

      let iraWithheld = 0;
      let withheldPenalty = 0;
      if (st.conversionFunding === "ira_withholding" && cTot > 0) {
        const tWith = calcTotalYearTax(makeTaxParams(baseOrdNoSSNoRmd + taxableIraDistAndConv, 0, 0));
        const tWithout = calcTotalYearTax(
          makeTaxParams(
            baseOrdNoSSNoRmd + initNoConvPrA.taxableAmount + initNoConvPrB.taxableAmount,
            0,
            0
          )
        );
        const estConvTax = Math.max(0, tWith.totalTaxNoIrmaa - tWithout.totalTaxNoIrmaa);
        iraWithheld = Math.min(cTot, estConvTax);
        const wA = cTot > 0 ? iraWithheld * (cA / cTot) : 0;
        const wB = iraWithheld - wA;
        if (wA > 0 && ageA < 60) withheldPenalty += wA * 0.10;
        if (wB > 0 && ageB < 60) withheldPenalty += wB * 0.10;
        rA += Math.max(0, cA - wA);
        rB += Math.max(0, cB - wB);
      } else {
        rA += cA;
        rB += cB;
      }

      let ltcg = 0;
      let fromTradTaxable = 0;
      let tradPenalty = 0;
      let tax: YearTaxResult = calcTotalYearTax(
        makeTaxParams(baseOrdNoSSNoRmd + taxableIraDistAndConv, 0, withheldPenalty)
      );
      let acaMagi = tax.agi + (ssGross - tax.taxableSS);
      let acaRes: AcaPtcResult | null = null;
      let netHealthPrem = flatEmployerPremThisYear;
      let hsaWithdraw = 0;
      let fromCash = 0;
      let sold = 0;
      let fromRoth = 0;
      let fromTrad = 0;
      let surplus = 0;
      let unfunded = 0;
      let outflow = 0;

      let eCash = csh;
      let eBrk = brk;
      let eBasis = basis;
      let eRA = rA;
      let eRB = rB;
      let eTA = tA;
      let eTB = tB;
      let eBA = initPrA.remainingBasis;
      let eBB = initPrB.remainingBasis;

      const drawCash = (need: number) => {
        const take = Math.min(eCash, need);
        eCash -= take;
        return take;
      };
      const drawBrok = (need: number) => {
        if (need <= 0 || eBrk <= 0) return { taken: 0, gain: 0 };
        const taken = Math.min(eBrk, need);
        const gainRatio = eBrk > 0 ? Math.max(0, (eBrk - eBasis) / eBrk) : 0;
        const gain = taken * gainRatio;
        eBasis = Math.max(0, eBasis - taken * (1 - gainRatio));
        eBrk = Math.max(0, eBrk - taken);
        return { taken, gain };
      };

      for (let it = 0; it < 16; it++) {
        const totalPenalty = withheldPenalty + tradPenalty;
        tax = calcTotalYearTax(
          makeTaxParams(baseOrdNoSSNoRmd + taxableIraDistAndConv, ltcg, totalPenalty)
        );
        acaMagi = tax.agi + (ssGross - tax.taxableSS);
        if (acaMarketplaceActiveThisYear) {
          acaRes = calcAcaPtc({
            acaMagi,
            stateCode: activeStateCode,
            householdSize: acaHouseholdSize,
            coverageYear: year,
            slcspAnnual: slcspFullYear * acaFracThisYear,
            planPremiumAnnual: planPremFullYear * acaFracThisYear,
            inf,
          });
          netHealthPrem = cobraPremThisYear + acaRes.netPremium;
        } else {
          acaRes = null;
          netHealthPrem = flatEmployerPremThisYear + cobraPremThisYear;
        }

        // HSA tax-free medical withdrawal (Medicare premiums, Medicare income surcharges, pre-Medicare premiums, 65+ medical)
        hsaWithdraw = 0;
        if (st.hsa && st.hsa.useForMedicalInRetirement !== false && hsaA + hsaB > 0) {
          const qualMedNeed =
            netHealthPrem +
            (enrolledNow > 0 ? priorIrmaaPaid + 2400 * enrolledNow * taxIdx : 0) +
            (seniors65Count > 0 ? 3000 * seniors65Count * taxIdx : 0);
          hsaWithdraw = Math.min(hsaA + hsaB, qualMedNeed);
        }

        outflow = spendNeedBase + netHealthPrem + giftOut + tax.totalTaxWithIrmaa;

        eCash = csh;
        eBrk = brk;
        eBasis = basis;
        eRA = rA;
        eRB = rB;
        eTA = tA;
        eTB = tB;

        const effectiveInflows = cashInflows + iraWithheld + hsaWithdraw;
        let short = Math.max(0, outflow - effectiveInflows);
        fromCash = 0;
        sold = 0;
        let newLtcg = 0;

        if (st.conversionFunding === "brokerage_only") {
          const bRes = drawBrok(short);
          sold = bRes.taken;
          newLtcg = bRes.gain;
          short -= sold;
          if (short > 0) {
            fromCash = drawCash(short);
            short -= fromCash;
          }
        } else {
          fromCash = drawCash(short);
          short -= fromCash;
          if (short > 0) {
            const bRes = drawBrok(short);
            sold = bRes.taken;
            newLtcg = bRes.gain;
            short -= sold;
          }
        }

        fromRoth = 0;
        if (short > 0 && eRA + eRB > 0) {
          fromRoth = Math.min(eRA + eRB, short);
          const rFrac = eRA + eRB > 0 ? eRA / (eRA + eRB) : 1;
          eRA = Math.max(0, eRA - fromRoth * rFrac);
          eRB = Math.max(0, eRB - fromRoth * (1 - rFrac));
          short -= fromRoth;
        }

        fromTrad = 0;
        let takeA = 0;
        let takeB = 0;
        let newTradPenalty = 0;
        if (short > 0 && eTA + eTB > 0) {
          fromTrad = Math.min(eTA + eTB, short);
          const tAvail = eTA + eTB;
          const tFracA = !isCouple || !aliveB ? 1 : !aliveA ? 0 : eTA / tAvail;
          takeA = Math.min(eTA, fromTrad * tFracA);
          takeB = Math.min(eTB, fromTrad - takeA);
          if (takeA > 0 && ageA < 60) newTradPenalty += takeA * 0.10;
          if (takeB > 0 && ageB < 60) newTradPenalty += takeB * 0.10;
          eTA = Math.max(0, eTA - takeA);
          eTB = Math.max(0, eTB - takeB);
          short -= takeA + takeB;
        }

        // Exact Form 8606 annual pro-rata with year-end post-growth remaining IRA FMV
        const prA = calcForm8606AnnualProRata({
          basisStart: bA,
          tradRemainingBeforeGrowth: eTA,
          totalNonQcdDistAndConv: remRmdA + cA + takeA,
          ret,
        });
        const prB = calcForm8606AnnualProRata({
          basisStart: bB,
          tradRemainingBeforeGrowth: eTB,
          totalNonQcdDistAndConv: remRmdB + cB + takeB,
          ret,
        });
        eBA = prA.remainingBasis;
        eBB = prB.remainingBasis;
        const newTaxableIraDistAndConv = prA.taxableAmount + prB.taxableAmount;
        const newFromTradTaxable = Math.max(
          0,
          newTaxableIraDistAndConv - (initPrA.taxableAmount + initPrB.taxableAmount)
        );

        unfunded = Math.max(0, short);
        surplus = Math.max(0, effectiveInflows - outflow);
        if (propSalePreTaxProceeds > 0 && surplus > 0) {
          const toBrok = Math.min(surplus, propSalePreTaxProceeds);
          eBrk += toBrok;
          eBasis += toBrok;
          eCash += surplus - toBrok;
        } else {
          eCash += surplus;
        }

        if (
          Math.abs(newLtcg - ltcg) < 0.5 &&
          Math.abs(newTaxableIraDistAndConv - taxableIraDistAndConv) < 0.5 &&
          Math.abs(newTradPenalty - tradPenalty) < 0.5
        ) {
          ltcg = newLtcg;
          taxableIraDistAndConv = newTaxableIraDistAndConv;
          fromTradTaxable = newFromTradTaxable;
          tradPenalty = newTradPenalty;
          tax = calcTotalYearTax(
            makeTaxParams(
              baseOrdNoSSNoRmd + taxableIraDistAndConv,
              ltcg,
              withheldPenalty + tradPenalty
            )
          );
          acaMagi = tax.agi + (ssGross - tax.taxableSS);
          if (acaMarketplaceActiveThisYear) {
            acaRes = calcAcaPtc({
              acaMagi,
              stateCode: activeStateCode,
              householdSize: acaHouseholdSize,
              coverageYear: year,
              slcspAnnual: slcspFullYear * acaFracThisYear,
              planPremiumAnnual: planPremFullYear * acaFracThisYear,
              inf,
            });
            netHealthPrem = cobraPremThisYear + acaRes.netPremium;
          }
          break;
        }
        ltcg = newLtcg;
        taxableIraDistAndConv = newTaxableIraDistAndConv;
        fromTradTaxable = newFromTradTaxable;
        tradPenalty = newTradPenalty;
      }

      return {
        convA: cA,
        convB: cB,
        convTotal: cTot,
        taxableConv,
        iraWithheld,
        tradA: eTA,
        tradB: eTB,
        iraBasisA: eBA,
        iraBasisB: eBB,
        rothA: eRA,
        rothB: eRB,
        cash: eCash,
        brok: eBrk,
        brokBasis: eBasis,
        ltcg,
        tax,
        outflow,
        fromCash,
        sold,
        fromRoth,
        fromTrad,
        fromTradTaxable,
        earlyPenalty: withheldPenalty + tradPenalty,
        withheldPenalty,
        tradPenalty,
        surplus,
        unfunded,
        acaMagi,
        acaRes,
        netHealthPrem,
        hsaWithdraw,
      };
    };

    let chosen = desiredConv;
    let guardCapThr: number | null = null;
    const guardActive =
      (st.irmaaGuard || policyIrmaaAware) && enrolledInPlus2 > 0 && scenarioId !== "baseline";
    if (guardActive && chosen > 0) {
      const thrs = getIrmaaThresholds(isMFJPlus2, year + 2, inf);
      const baseMagi = trial(0).tax.agi;
      let capThr: number | null = null;
      let dzCap: number | null = null;
      if (st.irmaaGuard) {
        const above = thrs.filter((thr) => thr >= baseMagi);
        capThr = above.length ? above[0] - 1 : null;
      }
      if (policyIrmaaAware) {
        const tAgi = trial(chosen).tax.agi;
        for (const thr of thrs) {
          if (tAgi > thr && tAgi - thr < 25000 * taxIdx && baseMagi <= thr) {
            dzCap = thr - 1;
            break;
          }
        }
      }
      if (policyIrmaaAware && dzCap !== null) {
        capThr = capThr === null ? dzCap : Math.min(capThr, dzCap);
      }
      if (capThr !== null && trial(chosen).tax.agi > capThr) {
        let lo = 0;
        let hi = chosen;
        let best = 0;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2000) * 1000;
          if (trial(mid).tax.agi <= capThr) {
            best = mid;
            lo = mid + 1000;
          } else {
            hi = mid - 1000;
          }
        }
        chosen = best;
        guardCapThr = capThr;
        bindingConstraint = st.irmaaGuard ? "irmaa_guard" : "irmaa_deadzone";
        limiter =
          (st.irmaaGuard ? "Guardrail: capped" : "Capped") +
          " $1 below " +
          fmtUsd(capThr + 1) +
          " Medicare surcharge tier incl. realized gains (paid " +
          (year + 2) +
          ")";
        if (best === 0 && baseMagi > capThr) {
          limiter = "No conversion: income + realized gains already exceed Medicare surcharge tier";
        }
      }
    }

    if (st.wa1mGuard && waActiveThisYear && scenarioId !== "baseline" && chosen > 0) {
      const waCap = 999999;
      if (trial(chosen).tax.agi > waCap) {
        let lo = 0;
        let hi = chosen;
        let best = 0;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2000) * 1000;
          if (trial(mid).tax.agi <= waCap) {
            best = mid;
            lo = mid + 1000;
          } else {
            hi = mid - 1000;
          }
        }
        chosen = best;
        bindingConstraint = "wa_1m_guard";
        limiter = "Guardrail: capped at WA $1M income threshold incl. realized gains";
        if (best === 0 && trial(0).tax.agi > waCap) {
          limiter = "No conversion: income + realized gains already exceed WA $1M income threshold";
        }
      }
    }


    // ACA 400% poverty-line cliff guardrail (active whenever either spouse is under Medicare age on Marketplace)
    if (st.acaCliffGuard && acaMarketplaceActiveThisYear && scenarioId !== "baseline") {
      acaGuardEverActive = true;
      const acaCap = Math.floor(acaFpl400ThisYear) - 1;
      if (trial(0).acaMagi > acaFpl400ThisYear) {
        acaGuardCannotHelpYears.push(year);
      }
      if (chosen > 0 && trial(chosen).acaMagi > acaCap) {
        let lo = 0;
        let hi = chosen;
        let best = 0;
        while (lo <= hi) {
          const mid = Math.floor((lo + hi) / 2);
          if (trial(mid).acaMagi <= acaCap) {
            best = mid;
            lo = mid + 1;
          } else {
            hi = mid - 1;
          }
        }
        chosen = best;
        bindingConstraint = "aca_cliff_guard";
        limiter =
          best === 0 && trial(0).acaMagi > acaCap
            ? "No conversion: income already exceeds health-insurance subsidy cutoff"
            : "Guardrail: capped under health-insurance subsidy cutoff";
      }
    }

    desiredConv = chosen;
    const res = trial(desiredConv);

    const convA = res.convA;
    const convB = res.convB;
    const convTotal = res.convTotal;
    tradA = res.tradA;
    tradB = res.tradB;
    iraBasisA = res.iraBasisA;
    iraBasisB = res.iraBasisB;
    rothA = res.rothA;
    rothB = res.rothB;
    cash = res.cash;
    brok = res.brok;
    brokBasis = res.brokBasis;
    if (res.hsaWithdraw > 0 && hsaA + hsaB > 0) {
      const fA = hsaA / (hsaA + hsaB);
      hsaA = Math.max(0, hsaA - res.hsaWithdraw * fA);
      hsaB = Math.max(0, hsaB - res.hsaWithdraw * (1 - fA));
    }
    if (res.acaRes) {
      if (res.acaRes.overCliff) {
        acaCrossingYears.push(year);
        const lost = Math.round(res.acaRes.lostCreditAtCliff);
        acaLostSubsidyByYear[year] = lost;
        acaTotalLostSubsidy += lost;
      }
      if (res.acaRes.inMedicaidRange) {
        acaMedicaidRangeYears.push(year);
      }
    }
    totalConv += convTotal;
    if (res.fromTrad > 0) tradFallbackYears++;

    const spendNeed = spendNeedBase + res.netHealthPrem;
    const ltcgRealized = res.ltcg;
    const taxableConv = res.taxableConv;
    const surplus = res.surplus;
    const withdrawnFromPortfolio = res.fromCash + res.sold + res.fromRoth + res.fromTrad;
    const cashflowGap =
      cashInflows +
      res.hsaWithdraw +
      res.iraWithheld +
      withdrawnFromPortfolio +
      res.unfunded -
      (spendNeed + giftOut + res.tax.totalTaxWithIrmaa + surplus);

    const taxFinal = res.tax;
    const taxNoConv = calcTotalYearTax(
      makeTaxParams(baseOrdNoSS + res.fromTradTaxable, ltcgRealized, res.tradPenalty)
    );
    const convTaxDelta = Math.max(0, taxFinal.totalTaxWithIrmaa - taxNoConv.totalTaxWithIrmaa);
    if (year <= startYear + 1) upfrontConvTax2627 += convTaxDelta;

    const taxPlus1k = calcTotalYearTax(
      makeTaxParams(
        baseOrdNoSS + taxableConv + res.fromTradTaxable + 1000,
        ltcgRealized,
        res.earlyPenalty
      )
    );

    const bracketRate = Number((taxFinal.fedBracket * 100).toFixed(1));
    // Keep the "why this amount" bracket label aligned with the bracket actually reached.
    const fillMatch = limiter.match(/Fill to top of (\d+(?:\.\d+)?)% federal bracket/);
    if (fillMatch && convTotal > 0 && Number(fillMatch[1]) !== bracketRate) {
      limiter = limiter.replace(
        /Fill to top of \d+(?:\.\d+)?% federal bracket/,
        "Fill to top of " + bracketRate + "% federal bracket"
      );
    }
    if (convTotal > 0 && bracketRate > peakFedBracket) peakFedBracket = bracketRate;

    const ssTorpedo =
      st.ssEnabled && ssGross > 0
        ? Number(
            (((taxPlus1k.taxableSS - taxFinal.taxableSS) / 1000) * taxFinal.fedBracket * 100).toFixed(
              1
            )
          )
        : 0;
    const seniorPhase = Number(
      (((taxFinal.seniorDed - taxPlus1k.seniorDed) / 1000) * taxFinal.fedBracket * 100).toFixed(1)
    );
    const niitCost = Number((((taxPlus1k.niit - taxFinal.niit) / 1000) * 100).toFixed(1));
    const stateMarg = Number(
      (((taxPlus1k.stateIncTax - taxFinal.stateIncTax) / 1000) * 100).toFixed(1)
    );
    const irmaaDeltaOnConv = Math.max(0, taxFinal.irmaaCaused - taxNoConv.irmaaCaused);
    const irmaaEffRate =
      convTotal > 0 ? Number(((irmaaDeltaOnConv / convTotal) * 100).toFixed(1)) : 0;
    const marginalRate = Number(
      (bracketRate + ssTorpedo + seniorPhase + niitCost + stateMarg + irmaaEffRate).toFixed(1)
    );

    let irmaaCliffDeadzone = false;
    if (enrolledInPlus2 > 0) {
      const thrsC = getIrmaaThresholds(isMFJPlus2, year + 2, inf);
      irmaaCliffDeadzone = thrsC.some(
        (thr) => taxFinal.agi > thr && taxFinal.agi - thr < 25000 * taxIdx
      );
    }
    const irmaaHeadroom =
      taxFinal.irmaaNextThr === Infinity
        ? 999999
        : Math.max(0, Math.round(taxFinal.irmaaNextThr - taxFinal.agi));
    const wa1mHeadroom = waActiveThisYear
      ? Math.max(0, Math.round(1000000 - taxFinal.agi))
      : 1000000;

    pvLifetimeIncIrmaa += taxFinal.totalTaxWithIrmaa * realFac;
    nomLifetimeIncIrmaa += taxFinal.totalTaxWithIrmaa;
    pvIrmaa += (taxFinal.irmaaCaused + taxFinal.priorIrmaaPaid) * realFac;
    const yearStateTaxReal = (taxFinal.stateIncTax + taxFinal.stateCgTax + propSaleExtraSitusTax) * realFac;
    realStateTax += yearStateTaxReal;
    if (scenarioId === "relocate" && year < st.moveYear) {
      realPreMoveStateTax += yearStateTaxReal;
    }

    schedule.push({
      year,
      ageA,
      ageB,
      aliveA,
      aliveB,
      isMFJ,
      activeState: stateShort,
      convTotal: Math.round(convTotal),
      convA: Math.round(convA),
      convB: Math.round(convB),
      rmd: Math.round(rmdA + rmdB),
      rmdA: Math.round(rmdA),
      rmdB: Math.round(rmdB),
      agi: Math.round(taxFinal.agi),
      taxableOrd: Math.round(taxFinal.taxableOrd),
      totalTax: Math.round(taxFinal.totalTaxWithIrmaa),
      convTaxDelta: Math.round(convTaxDelta),
      irmaaCaused: Math.round(taxFinal.irmaaCaused),
      priorIrmaaPaid: Math.round(taxFinal.priorIrmaaPaid),
      irmaaEnrolled: enrolledInPlus2,
      irmaaPremYear: year + 2,
      irmaaHeadroom,
      wa1mHeadroom,
      waActiveThisYear,
      marginalRate,
      bracketRate,
      ssTorpedo,
      irmaaCost: irmaaEffRate,
      niitCost,
      seniorPhase,
      stateMarg,
      bindingConstraint,
      limiter,
      marker: milestones.join(" · "),
      ltcgRealized: Math.round(ltcgRealized + propSaleLtcg),
      withdrawnFromPortfolio: Math.round(withdrawnFromPortfolio),
      fromTradFallback: Math.round(res.fromTrad),
      earlyWithdrawalPenalty: Math.round(res.earlyPenalty),
      ...(propSaleExtraSitusTax > 0 ? { propSaleExtraSitusTax: Math.round(propSaleExtraSitusTax) } : {}),
      iraWithheld: Math.round(res.iraWithheld),
      unfundedTax: Math.round(res.unfunded),
      cashflowGap: Math.round(cashflowGap),
      spendNeed: Math.round(spendNeed),
      giftOut: Math.round(giftOut),
      cashInflows: Math.round(cashInflows + res.hsaWithdraw),
      surplus: Math.round(surplus),
      irmaaGuardCapThr: guardCapThr,
      irmaaCliffDeadzone,
      milestones,
      netHealthPrem: Math.round(res.netHealthPrem),
      ...(res.acaRes
        ? {
            acaMagi: Math.round(res.acaMagi),
            acaFpl400: Math.round(res.acaRes.fpl400),
            acaPtc: Math.round(res.acaRes.ptc),
            acaCliffLostCredit: Math.round(res.acaRes.lostCreditAtCliff),
            acaNetPremium: Math.round(res.netHealthPrem),
          }
        : {}),
      ...(hsaA + hsaB > 0 || res.hsaWithdraw > 0
        ? {
            hsaBalance: Math.round(hsaA + hsaB),
            hsaWithdrawal: Math.round(res.hsaWithdraw),
          }
        : {}),
      ...(qcdA + qcdB > 0 ? { qcdTotal: Math.round(qcdA + qcdB) } : {}),
      ...(seTaxTotal > 0 ? { seTax: Math.round(seTaxTotal) } : {}),
    });

    tradA *= 1 + ret;
    tradB *= 1 + ret;
    rothA *= 1 + ret;
    rothB *= 1 + ret;
    brok *= 1 + ret;
    cash *= 1.035;
    hsaA *= 1 + ret;
    hsaB *= 1 + ret;
    for (const acc of inhTradAccounts) {
      if (acc.balance > 0) acc.balance *= 1 + ret;
    }
    for (const acc of inhRothAccounts) {
      if (acc.balance > 0) acc.balance *= 1 + ret;
    }
  }

  const endT = secondDeathYear - startYear + 1;
  const endReal = 1 / Math.pow(1 + inf, endT);
  const endTaxIdx = Math.pow(1 + inf, secondDeathYear - 2026 + 1);
  const remInhTrad = inhTradAccounts.reduce((s, a) => s + a.balance, 0);
  const remInhRoth = inhRothAccounts.reduce((s, a) => s + a.balance, 0);
  const endTrad = tradA + tradB + remInhTrad;
  const endRoth = rothA + rothB + remInhRoth;
  const endTaxable = cash + brok;
  const endHsa = hsaA + hsaB;

  // John §1.4: Gross estate includes full property Value_D; mortgages are debt deductions (§2053).
  let endPropGrossNom = 0;
  let endPropDebtNom = 0;
  let waSitusGrossNom = 0;
  let orSitusGrossNom = 0;
  let heirsLiqCostNom = 0;

  for (const pr of props) {
    if (pr.sold) continue;
    const valD = pr.prop.currentValue * Math.pow(1 + (pr.prop.appreciationRate ?? 0.03), endT);
    const debtD = mortgageBalanceAtStartOfYear(pr.sched, secondDeathYear, startYear);
    endPropGrossNom += valD;
    endPropDebtNom += debtD;
    if (pr.prop.state === "WA") waSitusGrossNom += valD;
    if (pr.prop.state === "OR") orSitusGrossNom += valD;
    if (options?.heirsLiquidationCosts) {
      const reetD =
        pr.prop.isRealEstate && pr.prop.state === "WA"
          ? calcWaStateReet(valD, secondDeathYear) + (pr.prop.localReetPct ?? 0.005) * valD
          : 0;
      heirsLiqCostNom += (pr.prop.sellingCostPct ?? 0.06) * valD + reetD;
    }
  }

  const endHomeEq = Math.max(0, endPropGrossNom - endPropDebtNom);
  const grossEstateBeforeDebtNom = endTrad + endRoth + endTaxable + endHsa + endPropGrossNom;
  const grossEstateNom = Math.max(0, grossEstateBeforeDebtNom - endPropDebtNom);

  const finalStateCode =
    scenarioId === "relocate" && secondDeathYear >= st.moveYear ? destCode : homeStateCode;
  const finalState = stateNameFromCode(finalStateCode) || finalStateCode;

  let stateEstateNom = 0;
  let waSitusEstateTaxNom = 0;
  let orSitusEstateTaxNom = 0;
  let csEligible = false;

  if (finalStateCode === "WA") {
    csEligible = isCouple;
    const excl = isCouple && st.creditShelter ? 6000000 : 3000000;
    const fullWaTax = calcWaEstateTax(Math.max(0, grossEstateNom - excl));
    // WA domiciliary: all intangibles + WA real estate are WA property; exclude out-of-state real estate if any
    const outOfStateReGross = Math.max(0, endPropGrossNom - waSitusGrossNom);
    const waFrac =
      grossEstateBeforeDebtNom > 0
        ? Math.max(0, (grossEstateBeforeDebtNom - outOfStateReGross) / grossEstateBeforeDebtNom)
        : 1;
    waSitusEstateTaxNom = fullWaTax * waFrac;
    stateEstateNom += waSitusEstateTaxNom;
    if (orSitusGrossNom > 0 && grossEstateBeforeDebtNom > 0) {
      const orExcl = isCouple && st.creditShelter ? 2000000 : 1000000;
      orSitusEstateTaxNom =
        calcOrEstateTax(Math.max(0, grossEstateNom - orExcl)) *
        (orSitusGrossNom / grossEstateBeforeDebtNom);
      stateEstateNom += orSitusEstateTaxNom;
    }
  } else if (finalStateCode === "OR") {
    csEligible = isCouple;
    const excl = isCouple && st.creditShelter ? 2000000 : 1000000;
    const fullOrTax = calcOrEstateTax(Math.max(0, grossEstateNom - excl));
    const outOfStateReGross = Math.max(0, endPropGrossNom - orSitusGrossNom);
    const orFrac =
      grossEstateBeforeDebtNom > 0
        ? Math.max(0, (grossEstateBeforeDebtNom - outOfStateReGross) / grossEstateBeforeDebtNom)
        : 1;
    orSitusEstateTaxNom = fullOrTax * orFrac;
    stateEstateNom += orSitusEstateTaxNom;
    if (waSitusGrossNom > 0 && grossEstateBeforeDebtNom > 0) {
      const waExcl = isCouple && st.creditShelter ? 6000000 : 3000000;
      waSitusEstateTaxNom =
        calcWaEstateTax(Math.max(0, grossEstateNom - waExcl)) *
        (waSitusGrossNom / grossEstateBeforeDebtNom);
      stateEstateNom += waSitusEstateTaxNom;
    }
  } else {
    // Nonresident of WA / OR: RCW 83.100.040(2)(b) gross WA-situs property / gross worldwide estate
    if (waSitusGrossNom > 0 && grossEstateBeforeDebtNom > 0) {
      const waExcl = isCouple && st.creditShelter ? 6000000 : 3000000;
      const fullWaTax = calcWaEstateTax(Math.max(0, grossEstateNom - waExcl));
      waSitusEstateTaxNom = fullWaTax * (waSitusGrossNom / grossEstateBeforeDebtNom);
      stateEstateNom += waSitusEstateTaxNom;
    }
    if (orSitusGrossNom > 0 && grossEstateBeforeDebtNom > 0) {
      const orExcl = isCouple && st.creditShelter ? 2000000 : 1000000;
      const fullOrTax = calcOrEstateTax(Math.max(0, grossEstateNom - orExcl));
      orSitusEstateTaxNom = fullOrTax * (orSitusGrossNom / grossEstateBeforeDebtNom);
      stateEstateNom += orSitusEstateTaxNom;
    }
  }


  const waTaxShown = waSitusEstateTaxNom > 0.5;
  const orTaxShown = orSitusEstateTaxNom > 0.5;
  let stateEstateLabel = "State Estate Tax (" + finalState + ")";
  if (finalStateCode === "WA") {
    if (waTaxShown && orTaxShown) stateEstateLabel = "State Estate Tax (Washington & OR property)";
    else if (!waTaxShown && orTaxShown) stateEstateLabel = "OR Property Estate Tax";
    else stateEstateLabel = "State Estate Tax (Washington)";
  } else if (finalStateCode === "OR") {
    if (orTaxShown && waTaxShown) stateEstateLabel = "State Estate Tax (Oregon & WA property)";
    else if (!orTaxShown && waTaxShown) stateEstateLabel = "WA Property Estate Tax";
    else stateEstateLabel = "State Estate Tax (Oregon)";
  } else if (waTaxShown && orTaxShown) {
    stateEstateLabel = "WA & OR Property Estate Tax";
  } else if (waTaxShown) {
    stateEstateLabel = "WA Property Estate Tax";
  } else if (orTaxShown) {
    stateEstateLabel = "OR Property Estate Tax";
  }

  const fedBasePerPerson = secondDeathYear >= 2027 ? 15480000 : 15000000;
  const fedExcl26 = (isCouple ? 2 : 1) * fedBasePerPerson;
  const fedIdxEnd =
    secondDeathYear >= 2027 ? Math.pow(1 + inf, secondDeathYear - 2027) : endTaxIdx;
  const fedExclEnd = fedExcl26 * fedIdxEnd;
  const fedEstateNom = Math.max(0, grossEstateNom - stateEstateNom - fedExclEnd) * 0.40;

  const { heirTaxNom } = calcHeir10YearTax({
    endTrad,
    endHsa,
    fedEstateNom,
    grossEstateNom,
    heirFedRatePct: st.heirFedRate != null ? st.heirFedRate : 32,
    heirStateRatePct: st.heirStateRate != null ? st.heirStateRate : 0,
    beneficiaryCount: st.beneficiaryCount != null ? st.beneficiaryCount : 2,
    endIdx: endTaxIdx,
  });

  const netHeirsNom = Math.max(
    0,
    grossEstateNom - fedEstateNom - stateEstateNom - heirTaxNom - heirsLiqCostNom
  );
  const pvEstateAndHeir = (stateEstateNom + fedEstateNom + heirTaxNom) * endReal;
  const pvTotalTax = pvLifetimeIncIrmaa + pvEstateAndHeir;
  const dispScale = st.displayReal ? endReal : 1;

  return {
    scenarioId,
    strategyId,
    policyId: policy?.id ?? "baseline",
    waTaxActive,
    finalState,
    stateEstateLabel,
    csEligible,
    firstDeathYear,
    secondDeathYear,
    schedule,
    netWorth,
    maxConv: Math.max(100000, ...schedule.map((r) => r.convTotal)),
    maxNetWorth: Math.max(
      1,
      ...netWorth.map((p) => (st.displayReal ? Math.round(p.total * p.realFac) : p.total))
    ),
    metrics: {
      totalConv: Math.round(totalConv),
      upfrontConvTax2627: Math.round(upfrontConvTax2627),
      pvLifetimeIncIrmaa: Math.round(pvLifetimeIncIrmaa),
      nomLifetimeIncIrmaa: Math.round(nomLifetimeIncIrmaa),
      pvIrmaa: Math.round(pvIrmaa),
      pvTotalTax: Math.round(pvTotalTax),
      realTotalTax: Math.round(pvTotalTax),
      realStateTax: Math.round(realStateTax),
      realPreMoveStateTax: Math.round(realPreMoveStateTax),
      endTrad: Math.round(endTrad * dispScale),
      endRoth: Math.round(endRoth * dispScale),
      endTaxable: Math.round(endTaxable * dispScale),
      endHomeEq: Math.round(endHomeEq * dispScale),
      grossEstate: Math.round(grossEstateNom * dispScale),
      stateEstate: Math.round(stateEstateNom * dispScale),
      fedEstate: Math.round(fedEstateNom * dispScale),
      heirTax: Math.round(heirTaxNom * dispScale),
      netHeirs: Math.round(netHeirsNom * dispScale),
      grossEstateNom: Math.round(grossEstateNom),
      netHeirsNom: Math.round(netHeirsNom),
      peakFedBracket,
      tradFallbackYears,
      waSitusEstateTax: Math.round(waSitusEstateTaxNom * dispScale),
      orSitusEstateTax: Math.round(orSitusEstateTaxNom * dispScale),
      ...(endHsa > 0 ? { endHsa: Math.round(endHsa * dispScale) } : {}),
    },
    ...(preMedEnabled &&
    (preMedCfg?.coverageType === "aca_marketplace" || preMedCfg?.coverageType === "cobra")
      ? {
          acaCliff: {
            crossingYears: acaCrossingYears,
            totalLostSubsidy: acaTotalLostSubsidy,
            lostSubsidyByYear: acaLostSubsidyByYear,
            firstCrossingYear: acaCrossingYears.length > 0 ? acaCrossingYears[0] : null,
            guardActive: acaGuardEverActive,
            guardCannotHelpYears: acaGuardCannotHelpYears,
            medicaidRangeYears: acaMedicaidRangeYears,
            usedEstimatedBenchmark: acaUsedEstimatedBenchmark,
          } satisfies AcaCliffSummary,
        }
      : {}),
  };
}
