import React, { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import { validateInteger } from "./numberInputLogic";
import { useInputDraft } from "../utils/autosave";

export const NumberValidationContext = createContext<((key: string, invalid: boolean) => void) | null>(null);

export interface NumberInputProps {
  id: string;
  value: number | null;
  onCommit: (value: number) => void;
  /** Parent-controlled required-field message. Enables clearing the committed value. */
  onClear?: () => void;
  requiredError?: string;
  placeholder?: string;
  onEdit?: () => void;
  min: number;
  max: number;
  kind?: "age" | "number";
  ariaLabel?: string;
  inputRef?: React.Ref<HTMLInputElement>;
  /** Keep an existing legacy value valid until the user edits this field. */
  preserveExisting?: boolean;
  ariaRequired?: boolean;
}

export const NumberInput: React.FC<NumberInputProps> = ({
  id,
  value,
  onCommit,
  onEdit,
  min,
  max,
  kind = "number",
  ariaLabel,
  inputRef,
  preserveExisting = false,
  ariaRequired,
  onClear,
  requiredError,
  placeholder,
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const previousValue = useRef(value);
  const report = useContext(NumberValidationContext);
  const key = useId();
  const errorId = id + "-error";

  const liveValue = useRef<{ pending: boolean; value: number | null }>({ pending: false, value: null });
  useEffect(() => {
    if (previousValue.current !== value) {
      previousValue.current = value;
      if (liveValue.current.pending && liveValue.current.value === value) {
        liveValue.current.pending = false;
        return;
      }
      setDraft(null);
      setShowError(false);
    }
  }, [value]);

  const current = draft ?? (value == null ? "" : String(value));
  const result = validateInteger(current, min, max, kind);
  const error = draft === null && preserveExisting ? null : result.error;
  const invalid = error !== null;

  useEffect(() => {
    report?.(key, invalid);
  }, [report, key, invalid]);

  useEffect(() => {
    return () => report?.(key, false);
  }, [report, key]);

  const commit = () => {
    if (draft === null) return;
    if (onClear && draft.trim() === "") {
      setShowError(false);
      setDraft(null);
      if (value != null) onClear();
      return;
    }
    const next = validateInteger(draft, min, max, kind);
    if (next.value === null) {
      setShowError(true);
      return;
    }
    setShowError(false);
    setDraft(null);
    if (next.value !== value) onCommit(next.value);
  };

  useInputDraft(commit);

  // Existing invalid saved values are shown immediately. While typing, wait until
  // blur or Enter, unless the entry is already above the allowed maximum.
  const aboveMax = draft !== null && /^\d+$/.test(draft.trim()) && Number(draft) > max;
  const untouchedEmpty = Boolean(onClear) && draft === null && value == null;
  const visibleError = invalid && !untouchedEmpty && (showError || draft === null || aboveMax);
  const parentError = Boolean(requiredError) && !visibleError;

  return (
    <>
      <input
        ref={inputRef}
        data-number-input="true"
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-required={ariaRequired || undefined}
        aria-invalid={(invalid && !(onClear && current.trim() === "" && !visibleError)) || parentError || undefined}
        aria-describedby={visibleError || parentError ? errorId : undefined}
        placeholder={placeholder}
        value={current}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          {
            // Save valid ages immediately so reloading a focused field keeps them.
            if (raw.trim() === "") {
              if (onClear && value != null) {
                liveValue.current = { pending: true, value: null };
                onClear();
              }
            } else {
              const next = validateInteger(raw, min, max, kind);
              if (next.value !== null && next.value !== value) {
                liveValue.current = { pending: true, value: next.value };
                onCommit(next.value);
              }
            }
          }
          onEdit?.();
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        }}
      />
      {(visibleError || parentError) && (
        <div id={errorId} className="field-error" role="alert">
          {visibleError ? error : requiredError}
        </div>
      )}
    </>
  );
};

export const AgeInput: React.FC<Omit<NumberInputProps, "kind">> = (props) => (
  <NumberInput {...props} kind="age" />
);
