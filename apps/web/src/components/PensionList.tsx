import React, { useRef } from "react";
import { defaultPensionStartAge } from "./pensionOwner";
import type { PensionStream, PlanInput } from "@fire/engine";
import { PensionCard } from "./PensionCard";
import { AddOnChip } from "./AddOnChip";

export interface PensionListProps {
  pensions: PensionStream[];
  plan: PlanInput;
  context: "intake" | "refine";
  migrationNote?: string | null;
  onDismissMigrationNote?: () => void;
  onChange: (next: PensionStream[]) => void;
}

export const PensionList: React.FC<PensionListProps> = ({
  pensions,
  plan,
  context,
  migrationNote,
  onDismissMigrationNote,
  onChange,
}) => {
  const addBtnRef = useRef<HTMLButtonElement | null>(null);

  const handleAdd = () => {
    const idx = pensions.length + 1;
    const next: PensionStream = {
      id: `pension-${Date.now()}-${idx}`,
      owner: "A",
      label: `Pension ${idx}`,
      annualAmount: 0,
      startAge: defaultPensionStartAge(plan.retireAgeA),
      startAgeTouched: false,
      colaType: "none",
      survivorPct: plan.household === "single" ? 0 : null,
      stateTaxExempt: false,
    };
    onChange([...pensions, next]);
  };

  const handleRemove = (idx: number) => {
    const next = pensions.filter((_, i) => i !== idx);
    onChange(next);
    requestAnimationFrame(() => addBtnRef.current?.focus());
  };

  return (
    <div className="pension-list" data-testid="pension-list">
      {migrationNote && (
        <div className="info-banner" role="status" style={{ marginBottom: 8 }}>
          <span>{migrationNote}</span>
          {onDismissMigrationNote && (
            <button type="button" className="btn-link" onClick={onDismissMigrationNote}>
              Dismiss
            </button>
          )}
        </div>
      )}

      {pensions.map((p, idx) => {
        const excluded = plan.household === "single" && (p.owner === "B" || (p.owner as string) === "spouseB");
        if (excluded) {
          return (
            <div key={p.id} className="info-note" data-testid="spouse-pension-excluded">
              <strong>Not included.</strong> {p.label || "Spouse pension"} belongs to your former spouse and is not counted while this plan is for just you.
            </div>
          );
        }
        return (
        <PensionCard
          key={p.id}
          pension={p}
          index={idx}
          household={plan.household}
          birthYearA={plan.birthYearA}
          birthYearB={plan.birthYearB}
          retireAgeA={plan.retireAgeA}
          retireAgeB={plan.retireAgeB}
          context={context}
          onChange={(updated) => onChange(pensions.map((item, i) => (i === idx ? updated : item)))}
          onRemove={() => handleRemove(idx)}
        />
        );
      })}

      <div style={{ marginTop: 8 }}>
        <AddOnChip
          buttonRef={addBtnRef}
          label={pensions.length === 0 ? "+ Add a pension" : "+ Add another pension"}
          testId="add-pension-btn"
          onAdd={handleAdd}
        />
      </div>
    </div>
  );
};
