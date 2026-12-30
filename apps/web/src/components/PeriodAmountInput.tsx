import React, { useState } from "react";
import { CurrencyInput } from "./CurrencyInput";
import { fmtUsd } from "../utils/format";

export type AmountPeriod = "month" | "year";

export interface PeriodAmountInputProps {
  id: string;
  annualValue: number | null;
  onAnnualChange: (annual: number | null) => void;
  defaultPeriod?: AmountPeriod;
  ariaLabel: string;
  describedBy?: string;
  invalid?: boolean;
  testId?: string;
}

export const PeriodAmountInput: React.FC<PeriodAmountInputProps> = ({
  id,
  annualValue,
  onAnnualChange,
  defaultPeriod = "month",
  ariaLabel,
  describedBy,
  invalid = false,
  testId,
}) => {
  const [period, setPeriod] = useState<AmountPeriod>(defaultPeriod);
  const annual = annualValue && annualValue > 0 ? Math.round(annualValue) : null;
  const displayVal = annual === null ? null : period === "month" ? Math.round(annual / 12) : annual;

  const computedReadout =
    annual === null
      ? ""
      : period === "month"
      ? `= ${fmtUsd(annual)}/yr`
      : `= ${fmtUsd(Math.round(annual / 12))}/mo`;

  const handleInputChange = (val: number | null) => {
    if (val === null || val <= 0) {
      onAnnualChange(null);
      return;
    }
    if (period === "month") {
      onAnnualChange(Math.round(val) * 12);
    } else {
      onAnnualChange(Math.round(val));
    }
  };

  return (
    <div className="period-amount-wrap" data-testid={testId}>
      <div className="period-amount-row">
        <div className="period-amount-input">
          <CurrencyInput
            id={id}
            value={displayVal}
            onChange={handleInputChange}
            ariaLabel={ariaLabel}
            describedBy={describedBy}
            invalid={invalid}
            step={period === "month" ? 100 : 1000}
          />
        </div>
        <div
          className="period-toggle"
          role="radiogroup"
          aria-label={`${ariaLabel} period`}
        >
          <button
            type="button"
            role="radio"
            aria-checked={period === "month"}
            className={"period-toggle-btn" + (period === "month" ? " active" : "")}
            onClick={() => setPeriod("month")}
          >
            $/mo
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={period === "year"}
            className={"period-toggle-btn" + (period === "year" ? " active" : "")}
            onClick={() => setPeriod("year")}
          >
            $/yr
          </button>
        </div>
      </div>
      {computedReadout && (
        <div className="period-readout" aria-live="polite" aria-atomic="true">
          {computedReadout}
        </div>
      )}
    </div>
  );
};
