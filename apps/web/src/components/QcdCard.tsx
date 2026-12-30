import React, { useState } from "react";
import { getQcdLimit, resolvePlanStartYear, type PlanInput } from "@fire/engine";
import { CurrencyInput } from "./CurrencyInput";
import { EffectCue } from "./EffectCue";
import { fmtUsd } from "../utils/format";

export interface QcdCardProps {
  plan: PlanInput;
  context: "intake" | "refine";
  onChange: (patch: Partial<PlanInput>) => void;
  onRemove: () => void;
}

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const QcdCard: React.FC<QcdCardProps> = ({
  plan,
  context,
  onChange,
  onRemove,
}) => {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const planYear = resolvePlanStartYear(plan);
  const qcdLimit = getQcdLimit(planYear);
  const isCouple = plan.household === "couple";
  const qcdA = plan.qcdAnnualA || 0;
  const qcdB = isCouple ? plan.qcdAnnualB || 0 : 0;
  const hasValues = qcdA > 0 || qcdB > 0;

  return (
    <div className="optional-card" data-testid="qcd-card">
      <div className="optional-card-head">
        <div className="optional-card-title">QCDs (gifts from your IRA)</div>
        {!confirmRemove ? (
          <button
            type="button"
            className="btn-link danger-link"
            onClick={() => {
              if (hasValues) setConfirmRemove(true);
              else onRemove();
            }}
          >
            Remove
          </button>
        ) : (
          <div className="inline-confirm" role="alert">
            <span>Remove QCDs?</span>
            <button type="button" className="btn btn-sm btn-danger" onClick={onRemove}>
              Remove
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setConfirmRemove(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>

      <div className={context === "refine" ? "form-grid-1" : "form-grid-2"}>
        <div className="field">
          <label htmlFor={`${context}-qcd-a`}>Your yearly QCD, starting at age 70½</label>
          <CurrencyInput
            id={`${context}-qcd-a`}
            value={qcdA || null}
            onChange={(v) => onChange({ qcdAnnualA: v ?? 0 })}
            ariaLabel="Your yearly QCD starting at age 70 and a half"
            suffix="/yr"
          />
          {qcdA > qcdLimit && (
            <div className="field-warn" role="status">
              That&apos;s above the {planYear} yearly limit of {fmtUsd(qcdLimit)} per person. We&apos;ll cap it at the limit.
            </div>
          )}
        </div>

        {isCouple && (
          <div className="field">
            <label htmlFor={`${context}-qcd-b`}>Your spouse&apos;s yearly QCD, starting at age 70½</label>
            <CurrencyInput
              id={`${context}-qcd-b`}
              value={qcdB || null}
              onChange={(v) => onChange({ qcdAnnualB: v ?? 0 })}
              ariaLabel="Your spouse's yearly QCD starting at age 70 and a half"
              suffix="/yr"
            />
            {qcdB > qcdLimit && (
              <div className="field-warn" role="status">
                That&apos;s above the {planYear} yearly limit of {fmtUsd(qcdLimit)} per person. We&apos;ll cap it at the limit.
              </div>
            )}
          </div>
        )}
      </div>

      {context === "refine" && (
        <div className="form-grid-2" style={{ marginTop: 8 }}>
          <div className="field">
            <label htmlFor="refine-bmonth-a">Your birth month (optional)</label>
            <select
              id="refine-bmonth-a"
              value={plan.birthMonthA ?? ""}
              onChange={(e) =>
                onChange({ birthMonthA: e.target.value ? Number(e.target.value) : undefined })
              }
            >
              <option value="">Not specified (June)</option>
              {MONTHS.map((m, i) => (
                <option key={m} value={i + 1}>{m}</option>
              ))}
            </select>
          </div>
          {isCouple && (
            <div className="field">
              <label htmlFor="refine-bmonth-b">Spouse&apos;s birth month (optional)</label>
              <select
                id="refine-bmonth-b"
                value={plan.birthMonthB ?? ""}
                onChange={(e) =>
                  onChange({ birthMonthB: e.target.value ? Number(e.target.value) : undefined })
                }
              >
                <option value="">Not specified (June)</option>
                {MONTHS.map((m, i) => (
                  <option key={m} value={i + 1}>{m}</option>
                ))}
              </select>
            </div>
          )}
          <div className="field-hint" style={{ gridColumn: "1 / -1" }}>
            Optional. Helps us time the year QCDs start (age 70½).
          </div>
        </div>
      )}

      <div className="field-hint" style={{ marginTop: 6 }}>
        A QCD (qualified charitable distribution) sends money straight from your IRA to charity. It counts from age 70½, can be more than your required withdrawal, and lowers the income used for taxes, Medicare surcharges, and Social Security taxes. {planYear} limit: {fmtUsd(qcdLimit)} per person.
      </div>
      <div className="field-hint" style={{ marginTop: 4 }}>
        QCDs must come from a Traditional IRA, not a workplace 401(k).
      </div>
      <EffectCue context={context} />
    </div>
  );
};
