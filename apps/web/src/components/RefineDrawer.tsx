import React, { useEffect, useState } from "react";
import { fmtUsd } from "../utils/format";
import { AgeInput, NumberInput } from "./NumberInput";
import {
  resolveDestStates,
  resolvePlanStartYear,
  resolveProperties,
  type ConversionFundingSource,
  type PlanInput,
  type PropertyRegime,
  type RankedRelocationState,
} from "@fire/engine";
import { CostBasisField } from "./CostBasisField";
import { CurrencyInput } from "./CurrencyInput";
import { PropertyList } from "./PropertyList";
import { RelocationStatePicker } from "./RelocationStatePicker";
import { AddOnChip } from "./AddOnChip";
import { HsaCard } from "./HsaCard";
import { IraBasisCard } from "./IraBasisCard";
import { ContributionsCard } from "./ContributionsCard";
import { SocialSecurityBlock } from "./SocialSecurityBlock";
import { PensionList } from "./PensionList";
import { PreMedicareCallout, retiresBeforeMedicare } from "./PreMedicareCallout";
import { OptionalExtrasDrawer } from "./OptionalExtrasDrawer";

interface RefineDrawerProps {
  selectedRelocationRows?: { code: string; deltaVsStay: number }[];
  open: boolean;
  plan: PlanInput;
  topRelocationStates: RankedRelocationState[];
  onChange: (patch: Partial<PlanInput>) => void;
  onClose: () => void;
  usedEstimatedBenchmark?: boolean;
  focusSection?: "social-security" | null;
  onClearFocusSection?: () => void;
}

export const RefineDrawer: React.FC<RefineDrawerProps> = ({
  open,
  plan,
  topRelocationStates,
  selectedRelocationRows,
  onChange,
  onClose,
  usedEstimatedBenchmark = false,
  focusSection = null,
  onClearFocusSection,
}) => {
  const [basisCapNote, setBasisCapNote] = useState<string | null>(null);
  const [negBalanceErr, setNegBalanceErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open || focusSection !== "social-security") return;
    const timer = setTimeout(() => {
      const sec = document.getElementById("refine-ss-section");
      sec?.scrollIntoView({ behavior: "smooth", block: "start" });
      const amtInput = document.getElementById("refine-ss-amt-A") as HTMLInputElement | null;
      amtInput?.focus();
      onClearFocusSection?.();
    }, 50);
    return () => clearTimeout(timer);
  }, [open, focusSection, onClearFocusSection]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  const startYear = resolvePlanStartYear(plan);
  const isCouple = plan.household === "couple";
  const props = resolveProperties(plan);
  const dests = resolveDestStates(plan);

  return (
    <div className="drawer-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Refine plan">
      <aside className="drawer refine-drawer" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <div>
            <h2 className="card-title">Refine Your Plan</h2>
            <p className="card-sub" style={{ marginBottom: 0 }}>
              These settings change the result. Your plan updates as you change them.
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <h3 style={{ fontSize: 13, margin: "12px 0 4px" }}>Account balances</h3>
        <p className="field-hint" style={{ marginTop: 0, marginBottom: 10 }}>
          Changes update your saved plan and recalculate right away.
        </p>
        {negBalanceErr && (
          <div className="field-error" role="alert" style={{ marginBottom: 8 }}>{negBalanceErr}</div>
        )}
        <div className={isCouple ? "grid-2" : "form-grid-1"} data-testid="refine-account-balances">
          <div className="field">
            <label htmlFor="refine-pretax-a">Your Pre-Tax (401k / Traditional IRA)</label>
            <CurrencyInput
              id="refine-pretax-a"
              value={plan.preTaxA}
              ariaLabel="Your Pre-Tax (401k / Traditional IRA)"
              step={50000}
              allowEmpty={false}
              testId="refine-pretax-a"
              onChange={(v) => {
                if (v != null && v < 0) { setNegBalanceErr("Enter $0 or more."); return; }
                setNegBalanceErr(null);
                onChange({ preTaxA: v ?? 0 });
              }}
            />
          </div>
          {isCouple && (
            <div className="field">
              <label htmlFor="refine-pretax-b">Your Spouse&apos;s Pre-Tax (401k / Traditional IRA)</label>
              <CurrencyInput
                id="refine-pretax-b"
                value={plan.preTaxB}
                ariaLabel="Your Spouse's Pre-Tax (401k / Traditional IRA)"
                step={50000}
                allowEmpty={false}
                testId="refine-pretax-b"
                onChange={(v) => {
                  if (v != null && v < 0) { setNegBalanceErr("Enter $0 or more."); return; }
                  setNegBalanceErr(null);
                  onChange({ preTaxB: v ?? 0 });
                }}
              />
            </div>
          )}
        </div>
        {isCouple && (plan.preTaxA + plan.preTaxB) > 0 && (
          <div className="field-hint" style={{ marginBottom: 10 }}>
            Combined pre-tax balance: <strong>{fmtUsd(plan.preTaxA + plan.preTaxB)}</strong>
          </div>
        )}
        <div className="refine-balance-grid" style={{ marginBottom: 8 }}>
          <div className="field">
            <label htmlFor="refine-roth-bal">Roth IRA / Roth 401(k)</label>
            <CurrencyInput
              id="refine-roth-bal"
              value={plan.rothBal}
              ariaLabel="Roth IRA / Roth 401(k)"
              step={25000}
              allowEmpty={false}
              testId="refine-roth-bal"
              onChange={(v) => {
                if (v != null && v < 0) { setNegBalanceErr("Enter $0 or more."); return; }
                setNegBalanceErr(null);
                onChange({ rothBal: v ?? 0 });
              }}
            />
          </div>
          <div className="field" style={{ marginBottom: 8 }}>
            <label htmlFor="refine-brok-bal">Taxable Brokerage</label>
            <CurrencyInput
              id="refine-brok-bal"
              value={plan.brokerageBal}
              ariaLabel="Taxable Brokerage"
              step={50000}
              allowEmpty={false}
              testId="refine-brok-bal"
              onChange={(v) => {
                if (v != null && v < 0) { setNegBalanceErr("Enter $0 or more."); return; }
                setNegBalanceErr(null);
                const nextBal = v ?? 0;
                const patch: Partial<PlanInput> = { brokerageBal: nextBal };
                if ((plan.brokerageBasisMode ?? "estimate") === "estimate") {
                  const ratio =
                    plan.brokerageBasisPreset === "mostly_gains"
                      ? 0.35
                      : plan.brokerageBasisPreset === "recent_deposits"
                      ? 0.85
                      : 0.65;
                  patch.brokerageBasis = Math.round(nextBal * ratio);
                  setBasisCapNote(null);
                } else if (plan.brokerageBasis > nextBal) {
                  patch.brokerageBasis = nextBal;
                  setBasisCapNote(`Cost basis can't be more than the balance, so we lowered it to ${fmtUsd(nextBal)}.`);
                } else {
                  setBasisCapNote(null);
                }
                onChange(patch);
              }}
            />
          </div>
          <div className="field">
            <label htmlFor="refine-cash-bal">Cash / High-Yield / T-Bills</label>
            <CurrencyInput
              id="refine-cash-bal"
              value={plan.cashBal}
              ariaLabel="Cash / High-Yield / T-Bills"
              step={25000}
              allowEmpty={false}
              testId="refine-cash-bal"
              onChange={(v) => {
                if (v != null && v < 0) { setNegBalanceErr("Enter $0 or more."); return; }
                setNegBalanceErr(null);
                onChange({ cashBal: v ?? 0 });
              }}
            />
          </div>
        </div>
        {basisCapNote && (
          <div className="field-hint" role="status" style={{ color: "var(--warn)", marginBottom: 6 }} data-testid="refine-basis-cap-note">
            {basisCapNote}
          </div>
        )}
        <CostBasisField
          idPrefix="refine-brok"
          balance={plan.brokerageBal}
          mode={plan.brokerageBasisMode ?? "estimate"}
          preset={plan.brokerageBasisPreset ?? "mixed"}
          exactBasis={plan.brokerageBasis}
          hideRefineHint
          onChange={({ mode, preset, basis }) => {
            setBasisCapNote(null);
            onChange({
              brokerageBasisMode: mode,
              brokerageBasisPreset: preset,
              brokerageBasis: basis,
            });
          }}
        />
        {Boolean(plan.hsa && (plan.hsa.balanceA > 0 || plan.hsa.balanceB > 0 || plan.hsa.annualContribA > 0 || plan.hsa.annualContribB > 0)) && (
          <div className="field-hint" style={{ marginTop: 6 }}>
            <button
              type="button"
              className="btn-link"
              onClick={() => document.getElementById("refine-hsa-section")?.scrollIntoView({ behavior: "smooth" })}
            >
              HSA balances are in the HSA section below
            </button>
          </div>
        )}

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Guardrails &amp; Assumptions</h3>
        <label className="check-row">
          <input
            type="checkbox"
            checked={plan.irmaaGuard}
            onChange={(e) => onChange({ irmaaGuard: e.target.checked })}
          />
          <span>Medicare surcharge guardrail — keep conversions $1 below next Medicare surcharge cliff</span>
        </label>
        <label className="check-row">
          <input
            type="checkbox"
            checked={plan.bracket24Guard}
            onChange={(e) => onChange({ bracket24Guard: e.target.checked })}
          />
          <span>24% Bracket Guardrail — cap conversions at top of 24% federal bracket</span>
        </label>
        {retiresBeforeMedicare(plan) &&
          plan.preMedicareHealth?.enabled &&
          (plan.preMedicareHealth.coverageType === "aca_marketplace" ||
            plan.preMedicareHealth.coverageType === "cobra") && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={!!plan.acaCliffGuard}
                onChange={(e) => onChange({ acaCliffGuard: e.target.checked })}
              />
              <span>Keep me under the ACA subsidy cliff</span>
            </label>
          )}
        <label className="check-row">
          <input
            type="checkbox"
            checked={plan.wa1mGuard}
            onChange={(e) => onChange({ wa1mGuard: e.target.checked })}
          />
          <span>WA $1M income guardrail — cap 2028+ Washington income under $1,000,000</span>
        </label>

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Conversion Tax Funding &amp; Prior Income</h3>
        <div className="field" style={{ marginBottom: 10 }}>
          <label htmlFor="refine-funding">Conversion Tax Funding Source</label>
          <select
            id="refine-funding"
            value={plan.conversionFunding}
            onChange={(e) =>
              onChange({ conversionFunding: e.target.value as ConversionFundingSource })
            }
          >
            <option value="cash_high_basis">Cash first, then Brokerage (Recommended)</option>
            <option value="brokerage_only">Brokerage first, then Cash</option>
            <option value="ira_withholding">Withhold tax from Traditional IRA (10% penalty if &lt;59½)</option>
          </select>
        </div>
        {plan.priorMagiReviewFromYear != null && (
          <div className="field-warn" role="status" style={{ marginBottom: 8 }}>
            These income amounts were carried over from {plan.priorMagiReviewFromYear - 2} and{" "}
            {plan.priorMagiReviewFromYear - 1}. Check or re-enter them for {startYear - 2} and {startYear - 1}.{" "}
            <button type="button" className="btn-link" onClick={() => onChange({ priorMagiReviewFromYear: undefined })}>
              These amounts are correct
            </button>
          </div>
        )}
        <div className="grid-2">
          <div className="field">
            <label htmlFor="refine-magi-24">{startYear - 2} income (sets {startYear} Medicare surcharge)</label>
            <CurrencyInput
              id="refine-magi-24"
              value={plan.priorMagiY2}
              ariaLabel={`${startYear - 2} income`}
              step={10000}
              allowEmpty={false}
              onChange={(v) => onChange({ priorMagiY2: v ?? 0 })}
            />
          </div>
          <div className="field">
            <label htmlFor="refine-magi-25">{startYear - 1} income (sets {startYear + 1} Medicare surcharge)</label>
            <CurrencyInput
              id="refine-magi-25"
              value={plan.priorMagiY1}
              ariaLabel={`${startYear - 1} income`}
              step={10000}
              allowEmpty={false}
              onChange={(v) => onChange({ priorMagiY1: v ?? 0 })}
            />
          </div>
        </div>
        <div className="grid-3" style={{ marginTop: 8 }}>
          <div className="field">
            <label htmlFor="refine-med-a">Your Medicare Age</label>
            <AgeInput id="refine-med-a" value={plan.medicareAgeA} min={60} max={75} onCommit={(n) => onChange({ medicareAgeA: n })} />
          </div>
          {isCouple && (
            <>
              <div className="field">
                <label htmlFor="refine-med-b">Spouse Medicare Age</label>
                <AgeInput id="refine-med-b" value={plan.medicareAgeB} min={60} max={75} onCommit={(n) => onChange({ medicareAgeB: n })} />
              </div>
              <div className="field">
                <label htmlFor="refine-roth-split">Your Roth Share (%)</label>
                <NumberInput id="refine-roth-split" value={plan.rothSplitA} min={0} max={100} onCommit={(n) => onChange({ rothSplitA: n })} />
              </div>
            </>
          )}
        </div>



        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Property &amp; Major Assets</h3>
        <PropertyList
          properties={props}
          homeState={plan.homeState}
          propertyRegime={plan.propertyRegime}
          filingStatus={plan.filingStatus}
          showAdvanced={true}
          onChange={(nextProps) =>
            onChange({ properties: nextProps, showHomeFields: nextProps.length > 0 })
          }
        />

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Relocation Scenario</h3>
        <RelocationStatePicker
          value={dests}
          moveYear={plan.moveYear}
          homeState={plan.homeState}
          topStates={topRelocationStates}
          selectedRows={selectedRelocationRows}
          variant="drawer"
          onChange={(patch) => onChange(patch)}
        />
        <label className="check-row" style={{ marginTop: 8 }}>
          <input
            type="checkbox"
            checked={plan.keepWaRealEstate}
            onChange={(e) => onChange({ keepWaRealEstate: e.target.checked })}
          />
          <span>Keep Washington property after moving (WA estate tax can still apply to property located in Washington)</span>
        </label>

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Heirs &amp; Estate Assumptions</h3>
        <div className="grid-3">
          <div className="field">
            <label htmlFor="refine-ben">Beneficiaries</label>
            <NumberInput id="refine-ben" value={plan.beneficiaryCount} min={1} max={10} onCommit={(n) => onChange({ beneficiaryCount: n })} />
          </div>
          <div className="field">
            <label htmlFor="refine-heir-fed">Heir Fed Rate (%)</label>
            <NumberInput id="refine-heir-fed" value={plan.heirFedRate} min={10} max={37} onCommit={(n) => onChange({ heirFedRate: n })} />
          </div>
          <div className="field">
            <label htmlFor="refine-heir-st">Heir State (%)</label>
            <input
              id="refine-heir-st"
              type="text"
              inputMode="decimal"
              value={plan.heirStateRate}
              onChange={(e) => {
                const n = parseFloat(e.target.value);
                if (Number.isFinite(n)) onChange({ heirStateRate: Math.max(0, Math.min(14, n)) });
              }}
            />
          </div>
        </div>
        <div className="grid-2" style={{ marginTop: 8 }}>
          <div className="field">
            <label htmlFor="refine-regime">Property Regime</label>
            <select
              id="refine-regime"
              value={plan.propertyRegime}
              onChange={(e) => onChange({ propertyRegime: e.target.value as PropertyRegime })}
            >
              <option value="community">Community Property (100% step-up)</option>
              <option value="common_law">Common Law (50% step-up)</option>
            </select>
          </div>

        </div>
        {isCouple && (
          <label className="check-row" style={{ marginTop: 8 }}>
            <input
              type="checkbox"
              checked={plan.creditShelter}
              onChange={(e) => onChange({ creditShelter: e.target.checked })}
            />
            <span>Credit-Shelter / Bypass Trust (uses both $3M WA exclusions)</span>
          </label>
        )}

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Accounts Add-Ons</h3>
        <div className="addon-chip-row" style={{ marginBottom: 8 }}>
          {!(plan.intakeAdded?.hsa || (plan.hsa && (plan.hsa.balanceA > 0 || plan.hsa.balanceB > 0 || plan.hsa.annualContribA > 0 || plan.hsa.annualContribB > 0))) && (
            <AddOnChip
              label="+ Add an HSA"
              onAdd={() =>
                onChange({
                  hsa: plan.hsa ?? {
                    balanceA: 0,
                    balanceB: 0,
                    annualContribA: 0,
                    annualContribB: 0,
                    coverageType: isCouple ? "family" : "self",
                    useForMedicalInRetirement: true,
                  },
                  intakeAdded: { ...(plan.intakeAdded || {}), hsa: true },
                })
              }
            />
          )}
          {!(plan.intakeAdded?.iraBasis || (plan.iraBasisA || 0) > 0 || (isCouple && (plan.iraBasisB || 0) > 0)) && (
            <AddOnChip
              label="+ Add after-tax IRA basis"
              onAdd={() => onChange({ intakeAdded: { ...(plan.intakeAdded || {}), iraBasis: true } })}
            />
          )}
          {(plan.retireAgeA > startYear - plan.birthYearA || (isCouple && plan.retireAgeB > startYear - plan.birthYearB)) &&
            !(plan.intakeAdded?.contributions || (plan.contribPreTaxA || 0) > 0 || (plan.employerMatchA || 0) > 0 || (plan.contribRothA || 0) > 0 || (plan.contribBrokerage || 0) > 0) && (
              <AddOnChip
                label="+ Add retirement contributions until you retire"
                onAdd={() => onChange({ intakeAdded: { ...(plan.intakeAdded || {}), contributions: true } })}
              />
            )}
        </div>
        {(plan.intakeAdded?.hsa || (plan.hsa && (plan.hsa.balanceA > 0 || plan.hsa.balanceB > 0 || plan.hsa.annualContribA > 0 || plan.hsa.annualContribB > 0))) && (
          <div id="refine-hsa-section">
        <HsaCard
            hsa={plan.hsa}
            household={plan.household}
            birthYearA={plan.birthYearA}
            birthYearB={plan.birthYearB}
            activeState={plan.homeState}
            context="refine"
            onChange={(hsa) => onChange({ hsa })}
            onRemove={() =>
              onChange({
                hsa: undefined,
                intakeAdded: { ...(plan.intakeAdded || {}), hsa: false },
              })
            }
          />
        </div>
        )}
        {(plan.intakeAdded?.iraBasis || (plan.iraBasisA || 0) > 0 || (isCouple && (plan.iraBasisB || 0) > 0)) && (
          <IraBasisCard
            household={plan.household}
            iraBasisA={plan.iraBasisA}
            iraBasisB={plan.iraBasisB}
            context="refine"
            onChange={(patch) => onChange(patch)}
            onRemove={() =>
              onChange({
                iraBasisA: 0,
                iraBasisB: 0,
                intakeAdded: { ...(plan.intakeAdded || {}), iraBasis: false },
              })
            }
          />
        )}
        {(plan.retireAgeA > startYear - plan.birthYearA || (isCouple && plan.retireAgeB > startYear - plan.birthYearB)) &&
          (plan.intakeAdded?.contributions || (plan.contribPreTaxA || 0) > 0 || (plan.employerMatchA || 0) > 0 || (plan.contribRothA || 0) > 0 || (plan.contribBrokerage || 0) > 0) && (
            <ContributionsCard
              plan={plan}
              context="refine"
              onChange={onChange}
              onRemove={() =>
                onChange({
                  contribPreTaxA: 0,
                  contribPreTaxB: 0,
                  employerMatchA: 0,
                  employerMatchB: 0,
                  contribRothA: 0,
                  contribRothB: 0,
                  contribBrokerage: 0,
                  intakeAdded: { ...(plan.intakeAdded || {}), contributions: false },
                })
              }
            />
          )}

        <h3 id="refine-ss-section" style={{ fontSize: 13, margin: "16px 0 8px" }}>Retirement Income</h3>
        <SocialSecurityBlock plan={plan} context="refine" onChange={onChange} />
        <div style={{ marginTop: 10 }}>
          <PensionList
            pensions={plan.pensions ?? []}
            plan={plan}
            context="refine"
            migrationNote={plan.migratedPensionNote}
            onDismissMigrationNote={() => onChange({ migratedPensionNote: null })}
            onChange={(pensions) => onChange({ pensions })}
          />
        </div>

        <div className="field" style={{ marginTop: 12 }}>
          <label htmlFor="refine-other-income">Other Yearly Income (ongoing every year)</label>
          <CurrencyInput
            id="refine-other-income"
            value={plan.otherIncome}
            ariaLabel="Other yearly income"
            step={5000}
            suffix="/yr"
            allowEmpty={false}
            onChange={(v) => onChange({ otherIncome: v ?? 0 })}
          />
          <div className="field-hint">
            Runs every year for life. For time-limited part-time or consulting income, use Part-time or bridge income below so it isn&apos;t entered twice.
          </div>
        </div>

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Health Insurance Before Medicare</h3>
        <PreMedicareCallout
          plan={plan}
          context="refine"
          usedEstimatedBenchmark={usedEstimatedBenchmark}
          onChange={onChange}
        />

        <div style={{ marginTop: 14 }}>
          <OptionalExtrasDrawer plan={plan} context="refine" onChange={onChange} />
        </div>

        <h3 style={{ fontSize: 13, margin: "16px 0 8px" }}>Family Gifting &amp; Longevity</h3>
        <div className="field">
          <label htmlFor="refine-gifts">Annual Gifts (family / estate gifting)</label>
          <CurrencyInput
            id="refine-gifts"
            value={plan.annualGifts}
            ariaLabel="Annual gifts"
            step={5000}
            suffix="/yr"
            allowEmpty={false}
            onChange={(v) => onChange({ annualGifts: v ?? 0 })}
          />
        </div>
        <div className="grid-2" style={{ marginTop: 8 }}>
          <div className="field">
            <label htmlFor="refine-death-a">Your Life Expectancy Age</label>
            <AgeInput id="refine-death-a" value={plan.deathAgeA} min={65} max={105} onCommit={(n) => onChange({ deathAgeA: n })} />
          </div>
          {isCouple && (
            <div className="field">
              <label htmlFor="refine-death-b">Your Spouse&apos;s Life Expectancy Age</label>
              <AgeInput id="refine-death-b" value={plan.deathAgeB} min={65} max={105} onCommit={(n) => onChange({ deathAgeB: n })} />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
