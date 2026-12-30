import React from "react";

export interface AddOnChipProps {
  label: string;
  onAdd: () => void;
  ariaLabel?: string;
  testId?: string;
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
}

export const AddOnChip: React.FC<AddOnChipProps> = ({
  label,
  onAdd,
  ariaLabel,
  testId,
  buttonRef,
}) => (
  <button
    ref={buttonRef}
    type="button"
    className="addon-chip"
    aria-label={ariaLabel || label.replace(/^\+\s*/, "")}
    data-testid={testId}
    onClick={onAdd}
  >
    {label}
  </button>
);
