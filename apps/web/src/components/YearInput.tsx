import React, { useEffect, useState } from "react";
import { useInputDraft } from "../utils/autosave";
import { clampOptionalYear, clampYear, yearDraftFromInput } from "./yearInputLogic";

export interface YearInputProps {
  id: string;
  value: number | null | undefined;
  onCommit: (value: number | null) => void;
  min: number;
  max: number;
  fallback?: number;
  allowEmpty?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean;
  describedBy?: string;
  className?: string;
  ariaRequired?: boolean;
  /** Keep an incomplete or out-of-range year instead of clamping it. */
  keepInvalidDraft?: boolean;
  /** Reports an incomplete or out-of-range year to a parent that renders the single error message. */
  onInvalidDraft?: (invalid: boolean) => void;
}

export const YearInput: React.FC<YearInputProps> = ({
  id,
  value,
  onCommit,
  min,
  max,
  fallback,
  allowEmpty = false,
  placeholder,
  ariaLabel,
  ariaInvalid,
  describedBy,
  className,
  ariaRequired,
  keepInvalidDraft = false,
  onInvalidDraft,
}) => {
  const committed = value == null ? "" : String(value);
  const [draft, setDraft] = useState(committed);
  const [focused, setFocused] = useState(false);
  const [invalidDraft, setInvalidDraft] = useState<string | null>(null);

  useEffect(() => {
    if (!focused) setDraft(committed);
  }, [committed, focused]);

  const commit = (raw: string) => {
    if (keepInvalidDraft) {
      const digits = raw.replace(/[^\d]/g, "");
      if (digits.length === 0) {
        onInvalidDraft?.(false);
        setInvalidDraft(null);
        onCommit(null);
        setDraft("");
        return;
      }
      const n = Number(digits);
      if (digits.length === 4 && n >= min && n <= max) {
        setInvalidDraft(null);
        onCommit(n);
        setDraft(String(n));
        return;
      }
      onInvalidDraft?.(true);
      setInvalidDraft(digits);
      setDraft(digits);
      return;
    }
    if (allowEmpty) {
      const next = clampOptionalYear(raw, min, max);
      onCommit(next);
      setDraft(next == null ? "" : String(next));
      return;
    }
    const fb = fallback ?? (typeof value === "number" ? value : min);
    const next = clampYear(raw, min, max, fb);
    onCommit(next);
    setDraft(String(next));
  };

  useInputDraft(() => {
    if (!focused || draft === committed) return;
    // Don't save a partial year or clamp it while the user is still typing.
    if (draft.length === 4 || (allowEmpty && draft.length === 0)) {
      const n = Number(draft);
      if (draft.length === 0 || (n >= min && n <= max)) commit(draft);
    }
  });

  return (
    <>
    <input
      id={id}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      className={className}
      placeholder={placeholder}
      aria-label={ariaLabel}
      aria-invalid={ariaInvalid || (invalidDraft !== null && !focused) || undefined}
      aria-required={ariaRequired || undefined}
      aria-describedby={describedBy}
      value={focused ? draft : invalidDraft ?? committed}
      onFocus={() => {
        setFocused(true);
        setDraft(invalidDraft ?? committed);
      }}
      onChange={(e) => {
        const raw = yearDraftFromInput(e.target.value);
        if (keepInvalidDraft && invalidDraft !== null) setInvalidDraft(raw);
        setDraft(raw);
        if (keepInvalidDraft && onInvalidDraft) {
          const n = Number(raw);
          onInvalidDraft(raw.length > 0 && !(raw.length === 4 && n >= min && n <= max));
        }
        // Persist complete, valid entries before the user leaves the field.
        // A reload can begin before an exit-triggered encrypted write finishes.
        if (raw === committed) return;
        if (raw.length === 4) {
          const n = Number(raw);
          if (n >= min && n <= max) onCommit(n);
        } else if (allowEmpty && raw.length === 0) {
          onCommit(null);
        }
      }}
      onBlur={(e) => {
        setFocused(false);
        commit(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit((e.target as HTMLInputElement).value);
          (e.target as HTMLInputElement).blur();
        }
      }}
    />
    {keepInvalidDraft && !onInvalidDraft && invalidDraft !== null && !focused && (
      <div className="field-error" role="alert">
        Enter a birth year between {min} and {max}.
      </div>
    )}
  </>
  );
};
