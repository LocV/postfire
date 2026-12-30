import React, { useEffect, useRef, useState } from "react";
import { AgeInput } from "./NumberInput";
import type { HouseholdType } from "@fire/engine";

export interface LongevityLinkProps {
  household: HouseholdType;
  deathAgeA: number;
  deathAgeB: number;
  retireAgeA: number;
  retireAgeB: number;
  idPrefix?: string;
  onChange: (patch: { deathAgeA?: number; deathAgeB?: number }) => void;
}

export const LongevityLink: React.FC<LongevityLinkProps> = ({
  household,
  deathAgeA,
  deathAgeB,
  retireAgeA,
  retireAgeB,
  idPrefix = "longevity",
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const linkRef = useRef<HTMLButtonElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);

  const isCouple = household === "couple";
  const isCustom = deathAgeA !== 92 || (isCouple && deathAgeB !== 94);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => firstInputRef.current?.focus());
    }
  }, [open]);

  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => linkRef.current?.focus());
  };

  return (
    <div
      className="longevity-link-wrap"
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        ref={linkRef}
        type="button"
        className="longevity-toggle"
        aria-expanded={open}
        aria-controls={`${idPrefix}-panel`}
        data-testid="longevity-toggle"
        onClick={() => setOpen((o) => !o)}
      >
        {isCouple
          ? `Assumes longevity to ${deathAgeA} / ${deathAgeB} · Change`
          : `Assumes longevity to ${deathAgeA} · Change`}
        {open ? " ▴" : ""}
      </button>

      <div hidden={!open} id={`${idPrefix}-panel`} className="longevity-panel" data-testid="longevity-panel">
          <div className="longevity-panel-title">How long should the plan run?</div>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor={`${idPrefix}-a`}>Plan to age</label>
              <AgeInput key={resetKey} inputRef={firstInputRef} id={`${idPrefix}-a`} min={65} max={105} value={deathAgeA} onCommit={(n) => onChange({ deathAgeA: n })} />
              {deathAgeA < retireAgeA && (
                <div className="field-warn" role="status">
                  This is before your retirement age. Check the age.
                </div>
              )}
            </div>
            {isCouple && (
              <div className="field">
                <label htmlFor={`${idPrefix}-b`}>Plan to age (your spouse)</label>
                <AgeInput key={resetKey} id={`${idPrefix}-b`} min={65} max={105} value={deathAgeB} onCommit={(n) => onChange({ deathAgeB: n })} />
                {deathAgeB < retireAgeB && (
                  <div className="field-warn" role="status">
                    This is before your spouse&apos;s retirement age. Check the age.
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="field-hint">
            Used for how long savings must last and for inheritance timing.
          </div>
          <div className="longevity-panel-actions">
            {isCustom ? (
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setResetKey((k) => k + 1);
                  onChange(isCouple ? { deathAgeA: 92, deathAgeB: 94 } : { deathAgeA: 92 });
                }}
              >
                {isCouple ? "Use 92 / 94" : "Use 92"}
              </button>
            ) : (
              <span />
            )}
            <button type="button" className="btn btn-sm" onClick={close}>
              Done
            </button>
          </div>
      </div>
    </div>
  );
};
