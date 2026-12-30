import React, { useEffect, useRef, useState } from "react";

export interface CurrencyInputProps {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  ariaLabel: string;
  placeholder?: string;
  step?: number;
  showSteppers?: boolean;
  allowEmpty?: boolean;
  min?: number;
  max?: number;
  suffix?: string;
  disabled?: boolean;
  describedBy?: string;
  invalid?: boolean;
  testId?: string;
}

function formatWithCommas(n: number | null): string {
  if (n === null || !Number.isFinite(n) || n === 0) return "";
  return Math.round(n).toLocaleString("en-US");
}

function parseShorthandOrDigits(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const shortMatch = cleaned.match(/^(\d+(?:\.\d+)?)([km])$/i);
  if (shortMatch) {
    const num = parseFloat(shortMatch[1]);
    const mult = shortMatch[2].toLowerCase() === "m" ? 1_000_000 : 1_000;
    return Math.round(num * mult);
  }
  const intPart = cleaned.split(".")[0].replace(/[^\d]/g, "");
  if (!intPart) return null;
  const parsed = parseInt(intPart, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  id,
  value,
  onChange,
  ariaLabel,
  placeholder = "0",
  step = 1000,
  showSteppers = false,
  allowEmpty = true,
  min = 0,
  max,
  suffix,
  disabled = false,
  describedBy,
  invalid = false,
  testId,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [draft, setDraft] = useState<string>(() => formatWithCommas(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatWithCommas(value));
    }
  }, [value, focused]);

  const clamp = (n: number): number => {
    let v = Math.max(min, Math.round(n));
    if (max !== undefined) v = Math.min(max, v);
    return v;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.target;
    const raw = el.value;
    const caret = el.selectionStart ?? raw.length;
    const digitsBeforeCaret = raw.slice(0, caret).replace(/[^\d]/g, "").length;

    const digitsOnly = raw.replace(/[^\d]/g, "");
    if (!digitsOnly) {
      setDraft("");
      onChange(allowEmpty ? null : 0);
      return;
    }

    const num = clamp(parseInt(digitsOnly, 10));
    const formatted = num.toLocaleString("en-US");
    setDraft(formatted);
    onChange(num);

    // Preserve caret by counting digits to the left
    requestAnimationFrame(() => {
      if (!inputRef.current) return;
      let pos = 0;
      let seen = 0;
      while (pos < formatted.length && seen < digitsBeforeCaret) {
        if (/\d/.test(formatted[pos])) seen++;
        pos++;
      }
      inputRef.current.setSelectionRange(pos, pos);
    });
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData("text");
    const parsed = parseShorthandOrDigits(text);
    if (parsed !== null) {
      e.preventDefault();
      const clamped = clamp(parsed);
      setDraft(clamped === 0 ? "" : clamped.toLocaleString("en-US"));
      onChange(clamped);
    }
  };

  const handleBlur = () => {
    setFocused(false);
    const parsed = parseShorthandOrDigits(draft);
    if (parsed === null) {
      setDraft("");
      onChange(allowEmpty ? null : 0);
    } else {
      const clamped = clamp(parsed);
      setDraft(clamped === 0 ? "" : clamped.toLocaleString("en-US"));
      onChange(clamped);
    }
  };

  const adjustBy = (delta: number) => {
    const base = value ?? 0;
    const next = clamp(base + delta);
    setDraft(next === 0 ? "" : next.toLocaleString("en-US"));
    onChange(next);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowUp") {
      e.preventDefault();
      adjustBy(e.shiftKey ? step * 10 : step);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      adjustBy(-(e.shiftKey ? step * 10 : step));
    } else if (e.key === "Enter") {
      inputRef.current?.blur();
    }
  };

  const inputEl = (
    <div className={"currency-wrap" + (suffix ? " has-suffix" : "")}>
      <span className="currency-prefix" aria-hidden="true">$</span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        className="currency-input"
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        data-testid={testId}
        placeholder={placeholder}
        disabled={disabled}
        value={draft}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onChange={handleChange}
        onPaste={handlePaste}
        onKeyDown={handleKeyDown}
      />
      {suffix && <span className="currency-suffix" aria-hidden="true">{suffix}</span>}
    </div>
  );

  if (!showSteppers) return inputEl;

  const curNum = value ?? 0;
  return (
    <div className="money-step">
      <button
        type="button"
        className="step-btn"
        aria-label={"Decrease " + ariaLabel}
        disabled={disabled || curNum <= min}
        onClick={() => adjustBy(-step)}
      >
        −
      </button>
      {inputEl}
      <button
        type="button"
        className="step-btn"
        aria-label={"Increase " + ariaLabel}
        disabled={disabled || (max !== undefined && curNum >= max)}
        onClick={() => adjustBy(step)}
      >
        +
      </button>
    </div>
  );
};
