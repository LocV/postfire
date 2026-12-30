import React, { useRef } from "react";

export interface PillOption<T extends string | number> {
  value: T;
  label: string;
  badge?: string;
  ariaLabel?: string;
}

export interface PillGroupProps<T extends string | number> {
  label: string;
  hideLabel?: boolean;
  options: PillOption<T>[];
  value: T | null;
  onChange: (v: T) => void;
  idPrefix: string;
  describedBy?: string;
}

export function PillGroup<T extends string | number>({
  label,
  hideLabel = false,
  options,
  value,
  onChange,
  idPrefix,
  describedBy,
}: PillGroupProps<T>) {
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "ArrowDown" && e.key !== "ArrowUp") {
      return;
    }
    e.preventDefault();
    const dir = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
    const nextIdx = (idx + dir + options.length) % options.length;
    onChange(options[nextIdx].value);
    btnRefs.current[nextIdx]?.focus();
  };

  return (
    <div className="v13-pill-group-wrap">
      {!hideLabel && (
        <div className="v13-pill-group-label" id={`${idPrefix}-label`}>
          {label}
        </div>
      )}
      <div
        className="v13-pill-group"
        role="radiogroup"
        aria-label={hideLabel ? label : undefined}
        aria-labelledby={!hideLabel ? `${idPrefix}-label` : undefined}
        aria-describedby={describedBy}
      >
        {options.map((opt, idx) => {
          const checked = value === opt.value;
          const isFocusable = checked || (value === null && idx === 0);
          return (
            <button
              key={String(opt.value)}
              ref={(el) => {
                btnRefs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={opt.ariaLabel}
              tabIndex={isFocusable ? 0 : -1}
              className={"v13-pill" + (checked ? " active" : "")}
              onClick={() => onChange(opt.value)}
              onKeyDown={(e) => handleKeyDown(e, idx)}
            >
              <span>{opt.label}</span>
              {opt.badge && <span className="v13-pill-badge">{opt.badge}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
