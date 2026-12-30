import React, { useState } from "react";
import { YearInput } from "./YearInput";
import {
  buildMortgageSchedule,
  STATE_CATALOG,
  type FilingStatus,
  type PropertyAsset,
  type PropertyOwnership,
  type PropertyType,
} from "@fire/engine";
import { CostBasisField } from "./CostBasisField";
import { CurrencyInput } from "./CurrencyInput";
import { usePlanYear } from "../utils/planYearContext";

interface PropertyCardProps {
  property: PropertyAsset;
  planStartYear?: number;
  index: number;
  canRemove: boolean;
  hasOtherPrimary: boolean;
  filingStatus: FilingStatus;
  showAdvanced?: boolean;
  onChange: (updated: PropertyAsset) => void;
  onRemove: () => void;
}

const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  primary_residence: "Primary home",
  vacation_home: "Vacation home / cabin",
  rental_property: "Rental property",
  other_major_asset: "Other major asset",
};

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  planStartYear: explicitPlanYear,
  index,
  canRemove,
  hasOtherPrimary,
  filingStatus,
  showAdvanced = false,
  onChange,
  onRemove,
}) => {
  const contextYear = usePlanYear();
  const planStartYear = explicitPlanYear ?? contextYear;
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [primaryConflict, setPrimaryConflict] = useState(false);

  const patch = (p: Partial<PropertyAsset>) => onChange({ ...property, ...p });

  const mortSched = buildMortgageSchedule(
    property.mortgageBalance,
    property.annualMortgagePayment,
    property.mortgagePayoffYear,
    planStartYear
  );

  const hasValues = property.currentValue > 0 || property.mortgageBalance > 0;
  const [payoffTouched, setPayoffTouched] = useState(false);
  const [paymentTouched, setPaymentTouched] = useState(false);
  const title = property.name?.trim() || PROPERTY_TYPE_LABELS[property.type];
  const isMFJ = filingStatus === "Married filing jointly" || filingStatus === "Qualifying surviving spouse";
  const sec121Limit = isMFJ ? "$500,000 (married filing jointly)" : "$250,000 (single)";

  const handleTypeChange = (nextType: PropertyType) => {
    if (nextType === "primary_residence" && hasOtherPrimary && property.type !== "primary_residence") {
      setPrimaryConflict(true);
      return;
    }
    setPrimaryConflict(false);
    const isRe = nextType !== "other_major_asset";
    patch({
      type: nextType,
      isRealEstate: isRe,
      basisMode: nextType === "other_major_asset" ? "exact" : property.basisMode ?? "estimate",
      sellingCostPct: isRe ? 0.06 : 0.02,
      meets121OwnershipUseTest: nextType === "primary_residence" ? true : undefined,
    });
  };

  return (
    <div className="property-card" data-testid={"property-card-" + index}>
      <div className="property-card-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <strong>{title}</strong>
          {property.state === "WA" && property.isRealEstate && (
            <span className="badge badge-warn" title="Located in Washington — WA estate tax can still apply to this property even if you move out of state">WA property</span>
          )}
          {(property.basisIsEstimated || property.basisMode === "estimate") && property.currentValue > 0 && (
            <span className="badge">Basis estimated</span>
          )}
        </div>
        {canRemove && !confirmRemove && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => (hasValues ? setConfirmRemove(true) : onRemove())}
          >
            Remove
          </button>
        )}
        {confirmRemove && (
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}>
            <span>Remove this property?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className="grid-3">
        <div className="field">
          <label htmlFor={"prop-type-" + property.id}>Type</label>
          <select
            id={"prop-type-" + property.id}
            value={property.type}
            onChange={(e) => handleTypeChange(e.target.value as PropertyType)}
          >
            <option value="primary_residence">Primary home</option>
            <option value="vacation_home">Vacation home / cabin</option>
            <option value="rental_property">Rental property</option>
            <option value="other_major_asset">Other major asset</option>
          </select>
          {primaryConflict && (
            <div className="field-error">
              You already have a primary home. Change that one first.
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor={"prop-name-" + property.id}>Label (optional)</label>
          <input
            id={"prop-name-" + property.id}
            type="text"
            maxLength={40}
            placeholder="e.g. Seattle Home, Cle Elum Cabin"
            value={property.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </div>
        <div className="field">
          <label htmlFor={"prop-state-" + property.id}>State where it&apos;s located</label>
          <select
            id={"prop-state-" + property.id}
            value={property.state}
            onChange={(e) => {
              const st = e.target.value;
              patch({ state: st, localReetPct: st === "WA" ? 0.005 : 0 });
            }}
          >
            {STATE_CATALOG.map((s) => (
              <option key={s.code} value={s.code}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 8 }}>
        <div className="field">
          <label htmlFor={"prop-val-" + property.id}>Estimated market value</label>
          <CurrencyInput
            id={"prop-val-" + property.id}
            value={property.currentValue}
            ariaLabel={title + " estimated market value"}
            step={50000}
            allowEmpty={false}
            onChange={(v) => {
              const nextVal = v ?? 0;
              const nextPatch: Partial<PropertyAsset> = { currentValue: nextVal };
              if (property.basisMode === "estimate") {
                const ratio =
                  property.basisPreset === "mostly_gains"
                    ? 0.35
                    : property.basisPreset === "recent_deposits"
                    ? 0.85
                    : 0.65;
                nextPatch.costBasis = Math.round(nextVal * ratio);
              }
              patch(nextPatch);
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={"prop-mort-bal-" + property.id}>Mortgage balance</label>
          <CurrencyInput
            id={"prop-mort-bal-" + property.id}
            value={property.mortgageBalance}
            ariaLabel={title + " mortgage balance"}
            step={10000}
            allowEmpty={false}
            onChange={(v) => {
              const next = v ?? 0;
              if (next <= 0) {
                setPayoffTouched(false);
                setPaymentTouched(false);
                patch({ mortgageBalance: 0, annualMortgagePayment: 0, mortgagePayoffYear: null });
              } else {
                patch({ mortgageBalance: next });
              }
            }}
          />
          <div className="field-hint">Leave blank or 0 if paid off.</div>
        </div>
      </div>

      {property.currentValue > 0 && (
        <CostBasisField
          idPrefix={"prop-" + property.id}
          balance={property.currentValue}
          mode={property.basisMode ?? (property.basisIsEstimated ? "estimate" : "exact")}
          preset={property.basisPreset ?? "mixed"}
          exactBasis={property.costBasis}
          questionLabel="Original cost plus improvements (cost basis)"
          helperText="Original purchase price plus documented capital improvements."
          presetLabels={{
            recent_deposits: "Bought recently (~85% basis)",
            mixed: "Owned 5–15 yrs (~65% basis)",
            mostly_gains: "Owned 15+ yrs (~35% basis)",
          }}
          hideRefineHint={showAdvanced}
          onChange={({ mode, preset, basis, basisIsEstimated }) =>
            patch({
              basisMode: mode,
              basisPreset: preset,
              costBasis: basis,
              basisIsEstimated,
            })
          }
        />
      )}

      {property.type === "primary_residence" && (
        <div className="info-note" style={{ marginTop: 8 }}>
          Primary-residence exclusion: up to {sec121Limit} of gain may be tax-free if you sell (home-sale exclusion).
        </div>
      )}

      {property.type === "rental_property" && (
        <div className="field" style={{ marginTop: 8, maxWidth: 320 }}>
          <label htmlFor={"prop-rent-" + property.id}>Net annual rental income (optional)</label>
          <CurrencyInput
            id={"prop-rent-" + property.id}
            value={property.netAnnualRentalIncome ?? 0}
            ariaLabel={title + " net annual rental income"}
            step={2000}
            suffix="/yr"
            allowEmpty={true}
            onChange={(v) => patch({ netAnnualRentalIncome: v ?? 0 })}
          />
          <div className="field-hint">Added to yearly income while held; stops in the year sold.</div>
        </div>
      )}

      {property.mortgageBalance > 0 && (
        <div className="mortgage-subcard">
          <div className="grid-2">
            <div className="field" onBlur={() => setPaymentTouched(true)}>
              <label htmlFor={"prop-mort-pay-" + property.id}>Annual mortgage payment</label>
              <CurrencyInput
                id={"prop-mort-pay-" + property.id}
                value={property.annualMortgagePayment}
                ariaLabel={title + " annual mortgage payment"}
                step={1200}
                suffix="/yr"
                allowEmpty={false}
                invalid={mortSched.issues.some((i) => i.severity === "error")}
                onChange={(v) => patch({ annualMortgagePayment: v ?? 0 })}
              />
              <div className="field-hint">
                Principal and interest only. Put property tax and homeowners insurance in yearly spending.
              </div>
            </div>
            <div className="field">
              <label htmlFor={"prop-mort-yr-" + property.id}>Mortgage payoff year</label>
              <YearInput
                id={"prop-mort-yr-" + property.id}
                value={property.mortgagePayoffYear ?? null}
                min={planStartYear + 1}
                max={2070}
                allowEmpty
                placeholder={String(planStartYear + 10)}
                ariaLabel="Mortgage payoff year"
                onCommit={(year) => {
                  patch({ mortgagePayoffYear: year });
                  setPayoffTouched(true);
                }}
              />
              <div className="field-hint">
                {mortSched.isValid && mortSched.remainingYears > 0 && !mortSched.isStraightLineFallback
                  ? `Implied interest rate: ~${(mortSched.impliedRate * 100).toFixed(2)}% over ${mortSched.remainingYears} yrs`
                  : `Must be after ${planStartYear} (up to 2070).`}
              </div>
            </div>
          </div>

          {mortSched.issues
            .filter((iss) => {
              if (iss.code === "payoff_year_required" && !payoffTouched) return false;
              if (iss.code === "payment_required" && !paymentTouched) return false;
              return true;
            })
            .map((iss) => (
            <div
              key={iss.code}
              className={
                iss.severity === "error"
                  ? "field-error"
                  : iss.severity === "warning"
                  ? "field-warn"
                  : "field-hint"
              }
              style={{ marginTop: 6 }}
            >
              {iss.message}
            </div>
          ))}
        </div>
      )}

      {showAdvanced && (
        <div className="property-advanced">
          <div className="grid-3">
            <div className="field">
              <label htmlFor={"prop-appr-" + property.id}>Expected yearly appreciation (%)</label>
              <input
                id={"prop-appr-" + property.id}
                type="text"
                inputMode="decimal"
                value={Number(((property.appreciationRate ?? 0.03) * 100).toFixed(2))}
                onChange={(e) => {
                  const num = parseFloat(e.target.value);
                  if (Number.isFinite(num)) patch({ appreciationRate: Math.max(0, Math.min(0.15, num / 100)) });
                }}
              />
            </div>
            <div className="field">
              <label htmlFor={"prop-own-" + property.id}>How it&apos;s owned</label>
              <select
                id={"prop-own-" + property.id}
                value={property.ownership}
                onChange={(e) => patch({ ownership: e.target.value as PropertyOwnership })}
              >
                <option value="community">Community property</option>
                <option value="joint_common_law">Jointly owned (common law)</option>
                <option value="spouseA">Your name only</option>
                <option value="spouseB">Spouse&apos;s name only</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor={"prop-sell-yr-" + property.id}>Planned sale year (optional)</label>
              <YearInput
                id={"prop-sell-yr-" + property.id}
                value={property.plannedSaleYear ?? null}
                min={planStartYear}
                max={2090}
                allowEmpty
                placeholder="Auto-compare Hold vs Sell"
                ariaLabel="Planned sale year"
                onCommit={(year) => patch({ plannedSaleYear: year })}
              />
            </div>
          </div>
          <div className="grid-3" style={{ marginTop: 8 }}>
            <div className="field">
              <label htmlFor={"prop-sell-pct-" + property.id}>Selling costs (%)</label>
              <input
                id={"prop-sell-pct-" + property.id}
                type="text"
                inputMode="decimal"
                value={Number(((property.sellingCostPct ?? 0.06) * 100).toFixed(1))}
                onChange={(e) => {
                  const num = parseFloat(e.target.value);
                  if (Number.isFinite(num)) patch({ sellingCostPct: Math.max(0, Math.min(0.2, num / 100)) });
                }}
              />
            </div>
            {property.type === "rental_property" && (
              <div className="field">
                <label htmlFor={"prop-depr-" + property.id}>Accumulated depreciation</label>
                <CurrencyInput
                  id={"prop-depr-" + property.id}
                  value={property.accumulatedDepreciation ?? 0}
                  ariaLabel={title + " accumulated depreciation"}
                  step={10000}
                  allowEmpty={false}
                  onChange={(v) => patch({ accumulatedDepreciation: v ?? 0 })}
                />
              </div>
            )}
            {property.type === "other_major_asset" && (
              <label className="check-row" style={{ marginTop: 22 }}>
                <input
                  type="checkbox"
                  checked={Boolean(property.isCollectible)}
                  onChange={(e) => patch({ isCollectible: e.target.checked })}
                />
                Collectible (28% max federal tax rate on long-term capital gains)
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
