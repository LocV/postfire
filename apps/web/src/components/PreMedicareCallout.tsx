import React, { useState } from "react";
import { NumberInput } from "./NumberInput";
import type { PlanInput, PreMedicareCoverageType, PreMedicareHealthConfig } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { PillGroup } from "./PillGroup";
import { EffectCue } from "./EffectCue";

export interface PreMedicareCalloutProps {
  plan: PlanInput;
  context: "intake" | "refine";
  usedEstimatedBenchmark?: boolean;
  onChange: (patch: Partial<PlanInput>) => void;
}

export function retiresBeforeMedicare(plan: PlanInput): boolean {
  const medA = plan.medicareAgeA || 65;
  const medB = plan.medicareAgeB || 65;
  if (plan.retireAgeA < medA) return true;
  if (plan.household === "couple" && plan.retireAgeB < medB) return true;
  return false;
}

export const PreMedicareCallout: React.FC<PreMedicareCalloutProps> = ({
  plan,
  context,
  usedEstimatedBenchmark = false,
  onChange,
}) => {
  const [forceShow, setForceShow] = useState(false);
  const [dismissHiddenNote, setDismissHiddenNote] = useState(false);

  const isCouple = plan.household === "couple";
  const eligible = retiresBeforeMedicare(plan);
  const cfg = plan.preMedicareHealth;
  const hasSavedData = !!(
    cfg &&
    (cfg.enabled ||
      (cfg.annualPlanPremium || 0) > 0 ||
      (cfg.annualBenchmarkPremium || 0) > 0 ||
      (cfg.cobraAnnualPremium || 0) > 0)
  );

  if (!eligible && !forceShow) {
    if (!hasSavedData || dismissHiddenNote) return null;
    return (
      <div className="info-banner" role="status" data-testid="premed-hidden-note">
        <span>
          You changed your ages so nobody retires before Medicare. We kept your health insurance details in case you change them back.
        </span>
        <div style={{ display: "flex", gap: 10 }}>
          <button type="button" className="btn-link" onClick={() => setForceShow(true)}>
            Show anyway
          </button>
          <button type="button" className="btn-link muted-link" onClick={() => setDismissHiddenNote(true)}>
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  const medAgeLabel =
    (plan.medicareAgeA || 65) === 65 && (!isCouple || (plan.medicareAgeB || 65) === 65)
      ? "Medicare (65)"
      : `Medicare (${plan.medicareAgeA || 65})`;

  const enabled = !!cfg?.enabled;

  const ensureConfig = (patch: Partial<PreMedicareHealthConfig>): PreMedicareHealthConfig => ({
    enabled: true,
    coverageType: cfg?.coverageType || "aca_marketplace",
    annualBenchmarkPremium: cfg?.annualBenchmarkPremium || 0,
    annualPlanPremium: cfg?.annualPlanPremium,
    cobraMonths: cfg?.cobraMonths ?? 18,
    cobraAnnualPremium: cfg?.cobraAnnualPremium,
    acaHouseholdSize: cfg?.acaHouseholdSize ?? (isCouple ? 2 : 1),
    healthcareInflationRate: cfg?.healthcareInflationRate,
    ...patch,
  });

  if (!enabled) {
    return (
      <div className="premed-callout" data-testid="premed-callout">
        <span className="premed-callout-lead">Retiring before {medAgeLabel}?</span>{" "}
        <button
          type="button"
          className="addon-chip"
          data-testid="add-premed-btn"
          onClick={() => onChange({ preMedicareHealth: ensureConfig({ enabled: true }) })}
        >
          + Add pre-Medicare health insurance
        </button>{" "}
        <span className="premed-callout-tail">
          — helps you keep financial help with Marketplace health insurance when converting savings to a Roth account
        </span>
      </div>
    );
  }

  const coverageType = cfg?.coverageType || "aca_marketplace";
  const showSubsidyFields = coverageType === "aca_marketplace" || coverageType === "cobra";

  return (
    <div className="optional-card" data-testid="premed-card">
      <div className="optional-card-head">
        <div className="optional-card-title">Health insurance before {medAgeLabel}</div>
        <button
          type="button"
          className="btn-link danger-link"
          onClick={() =>
            onChange({
              preMedicareHealth: ensureConfig({ enabled: false }),
            })
          }
        >
          Remove
        </button>
      </div>

      <PillGroup<PreMedicareCoverageType>
        label="Coverage type"
        idPrefix={`${context}-premed-cov`}
        value={coverageType}
        options={[
          { value: "aca_marketplace", label: "Marketplace plan (ACA)" },
          { value: "cobra", label: "COBRA" },
          {
            value: "employer_or_spouse",
            label: isCouple ? "Employer or spouse's plan" : "Employer's plan",
          },
        ]}
        onChange={(nextCov) =>
          onChange({ preMedicareHealth: ensureConfig({ coverageType: nextCov }) })
        }
      />

      {coverageType === "cobra" && (
        <div className={context === "refine" ? "form-grid-1" : "form-grid-2"} style={{ marginTop: 10 }}>
          <div className="field">
            <label htmlFor={`${context}-cobra-prem`}>Yearly COBRA premium</label>
            <CurrencyInput
              id={`${context}-cobra-prem`}
              value={cfg?.cobraAnnualPremium || null}
              onChange={(v) =>
                onChange({ preMedicareHealth: ensureConfig({ cobraAnnualPremium: v ?? 0 }) })
              }
              ariaLabel="Yearly COBRA premium"
              suffix="/yr"
            />
            <div className="field-hint">
              We assume COBRA for {cfg?.cobraMonths ?? 18} months, then a Marketplace plan until Medicare.
            </div>
          </div>
          {context === "refine" && (
            <div className="field">
              <label htmlFor="refine-cobra-months">Months of COBRA (0–18)</label>
              <NumberInput id="refine-cobra-months" value={cfg?.cobraMonths ?? 18} min={0} max={18} onCommit={(m) => onChange({ preMedicareHealth: ensureConfig({ cobraMonths: m }) })} />
            </div>
          )}
        </div>
      )}

      {coverageType === "employer_or_spouse" ? (
        <div className="field" style={{ marginTop: 10 }}>
          <label htmlFor={`${context}-emp-prem`}>Yearly premium</label>
          <CurrencyInput
            id={`${context}-emp-prem`}
            value={cfg?.annualPlanPremium || null}
            onChange={(v) =>
              onChange({ preMedicareHealth: ensureConfig({ annualPlanPremium: v ?? 0 }) })
            }
            ariaLabel="Yearly health insurance premium"
            suffix="/yr"
          />
          <div className="field-hint">
            Employer plans don&apos;t get the government discount for Marketplace health insurance, so we just count the premium.
          </div>
        </div>
      ) : (
        <>
          <div className={context === "refine" ? "form-grid-1" : "form-grid-2"} style={{ marginTop: 10 }}>
            <div className="field">
              <label htmlFor={`${context}-aca-prem`}>Yearly premium before any subsidy</label>
              <CurrencyInput
                id={`${context}-aca-prem`}
                value={cfg?.annualPlanPremium || null}
                onChange={(v) =>
                  onChange({ preMedicareHealth: ensureConfig({ annualPlanPremium: v ?? 0 }) })
                }
                ariaLabel="Yearly premium before any subsidy"
                suffix="/yr"
              />
            </div>
            <div className="field">
              <label htmlFor={`${context}-aca-hh`}>Household size for the subsidy</label>
              <NumberInput id={`${context}-aca-hh`} value={cfg?.acaHouseholdSize ?? (isCouple ? 2 : 1)} min={1} max={10} onCommit={(sz) => onChange({ preMedicareHealth: ensureConfig({ acaHouseholdSize: sz }) })} />
              <div className="field-hint">Everyone on your tax return, including dependents.</div>
            </div>
          </div>

          {showSubsidyFields && (
            <>
              <div className="field" style={{ marginTop: 8 }}>
                <label htmlFor={`${context}-aca-bench`}>Benchmark Silver plan premium (optional)</label>
                <CurrencyInput
                  id={`${context}-aca-bench`}
                  value={cfg?.annualBenchmarkPremium || null}
                  onChange={(v) =>
                    onChange({ preMedicareHealth: ensureConfig({ annualBenchmarkPremium: v ?? 0 }) })
                  }
                  ariaLabel="Benchmark Silver plan premium"
                  suffix="/yr"
                />
                <div className="field-hint">
                  Optional. If blank, we estimate it from typical Silver plan prices for your age.
                </div>
                {usedEstimatedBenchmark && !(cfg?.annualBenchmarkPremium && cfg.annualBenchmarkPremium > 0) && (
                  <div className="field-hint" role="status">
                    Estimated — add your local Silver plan quote for exact numbers
                  </div>
                )}
              </div>

              <div style={{ marginTop: 10 }}>
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={!!plan.acaCliffGuard}
                    data-testid="aca-cliff-guard-checkbox"
                    onChange={(e) => onChange({ acaCliffGuard: e.target.checked })}
                  />
                  <span>Keep my discount on Marketplace health insurance</span>
                </label>
                <div className="field-hint">
                  Limits Roth conversions to keep your income below the cutoff where discounts under the Affordable Care Act (ACA) end, before Medicare.
                </div>
              </div>
            </>
          )}
        </>
      )}

      <div className="field-hint" style={{ marginTop: 6 }}>
        If your spending amount above already includes health insurance, lower it so it isn&apos;t counted twice.
      </div>
      <EffectCue context={context} />
    </div>
  );
};
