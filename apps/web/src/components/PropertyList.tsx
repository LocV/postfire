import React, { useRef } from "react";
import {
  normalizeStateCode,
  type FilingStatus,
  type PropertyAsset,
  type PropertyRegime,
} from "@fire/engine";
import { PropertyCard } from "./PropertyCard";

interface PropertyListProps {
  properties: PropertyAsset[];
  homeState: string;
  propertyRegime: PropertyRegime;
  filingStatus: FilingStatus;
  showAdvanced?: boolean;
  onChange: (next: PropertyAsset[]) => void;
}

export const PropertyList: React.FC<PropertyListProps> = ({
  properties,
  homeState,
  propertyRegime,
  filingStatus,
  showAdvanced = false,
  onChange,
}) => {
  const addBtnRef = useRef<HTMLButtonElement | null>(null);

  const addProperty = () => {
    const hasPrimary = properties.some((p) => p.type === "primary_residence");
    const stateCode = normalizeStateCode(homeState) || "WA";
    const id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : "prop-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);
    const nextProp: PropertyAsset = {
      id,
      name: hasPrimary ? "" : "Primary Home",
      type: hasPrimary ? "vacation_home" : "primary_residence",
      currentValue: 0,
      costBasis: 0,
      basisIsEstimated: true,
      basisMode: "estimate",
      basisPreset: "mixed",
      appreciationRate: 0.03,
      state: stateCode,
      ownership: propertyRegime === "common_law" ? "joint_common_law" : "community",
      isRealEstate: true,
      mortgageBalance: 0,
      annualMortgagePayment: 0,
      mortgagePayoffYear: null,
      sellingCostPct: 0.06,
      localReetPct: stateCode === "WA" ? 0.005 : 0,
      plannedSaleYear: null,
      meets121OwnershipUseTest: !hasPrimary,
    };
    onChange([...properties, nextProp]);
  };

  const updateAt = (idx: number, updated: PropertyAsset) => {
    const next = [...properties];
    next[idx] = updated;
    onChange(next);
  };

  const removeAt = (idx: number) => {
    onChange(properties.filter((_, i) => i !== idx));
    requestAnimationFrame(() => addBtnRef.current?.focus());
  };

  const primaryCount = properties.filter((p) => p.type === "primary_residence").length;

  return (
    <div className="property-list" data-testid="property-list">
      {properties.map((prop, idx) => (
        <PropertyCard
          key={prop.id}
          property={prop}
          index={idx}
          canRemove={true}
          hasOtherPrimary={
            primaryCount > (prop.type === "primary_residence" ? 1 : 0)
          }
          filingStatus={filingStatus}
          showAdvanced={showAdvanced}
          onChange={(u) => updateAt(idx, u)}
          onRemove={() => removeAt(idx)}
        />
      ))}

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", marginTop: 8 }}>
        <button
          ref={addBtnRef}
          type="button"
          className="btn"
          data-testid="add-property-btn"
          onClick={addProperty}
        >
          {properties.length === 0
            ? "+ Add a property or major asset"
            : "+ Add another property or major asset"}
        </button>
        {properties.length === 0 && (
          <span className="field-hint">
            Skip if you rent or don&apos;t own real estate.
          </span>
        )}
      </div>
    </div>
  );
};
