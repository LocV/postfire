import React, { useEffect, useRef, useState } from "react";
import { STRATEGIES, type ModelResult, type PlanInput } from "@fire/engine";
import { fmtCompact } from "../utils/format";
import { PlanStatusChip } from "./PlanStatusChip";

interface HeroKpisProps {
  plan: PlanInput;
  model: ModelResult;
  onOpenReport: () => void;
  onScrollToComparison: () => void;
}

export const HeroKpis: React.FC<HeroKpisProps> = ({
  plan,
  model,
  onOpenReport,
  onScrollToComparison,
}) => {
  const [whyOpen, setWhyOpen] = useState(false);
  const whyLinkRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!whyOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setWhyOpen(false);
        whyLinkRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [whyOpen]);

  const active = model.activeRun.metrics;
  const base = model.runs.baseline.metrics;
  const taxSavings = base.pvTotalTax - active.pvTotalTax;
  const heirsDelta = active.netHeirs - base.netHeirs;
  const strat = STRATEGIES.find((s) => s.id === plan.strategy) ?? STRATEGIES[1];
  const preview = model.presetPreviews[plan.strategy];
  const basisLabel = plan.displayReal ? "today's dollars" : "future dollars";

  // Headline + supporting line per Round 1 #4
  let headlineNode: React.ReactNode;
  let supportingLine: string;

  if (plan.strategy === "tax_savings") {
    if (Math.abs(taxSavings) < 1000) {
      headlineNode = <>This plan is about the same as doing nothing for lifetime taxes.</>;
      supportingLine = `Your heirs would keep about ${fmtCompact(active.netHeirs)} after taxes.`;
    } else if (taxSavings < 0) {
      headlineNode = (
        <>
          This plan could add about <span className="hero-val-warn">{fmtCompact(-taxSavings)}</span> to lifetime taxes, including your heirs&apos;, compared with doing nothing.
        </>
      );
      supportingLine = `Your heirs would keep about ${fmtCompact(active.netHeirs)} after taxes.`;
    } else {
      headlineNode = (
        <>
          This plan could cut lifetime taxes, including your heirs&apos;, by about{" "}
          <span className="hero-val-pos">{fmtCompact(taxSavings)}</span>.
        </>
      );
      supportingLine = `That's compared with doing nothing (no Roth conversions). Your heirs would still keep about ${fmtCompact(active.netHeirs)} after taxes.`;
    }
  } else if (plan.strategy === "inheritance") {
    headlineNode = (
      <>
        This plan could leave your heirs <span className="hero-val-pos">{fmtCompact(active.netHeirs)}</span> after taxes.
      </>
    );
    supportingLine =
      Math.abs(heirsDelta) < 1000
        ? "That's about the same as doing nothing (no Roth conversions)."
        : heirsDelta > 0
        ? `That's ${fmtCompact(heirsDelta)} more than doing nothing.`
        : `That's ${fmtCompact(-heirsDelta)} less than doing nothing.`;
  } else {
    // Balanced Middle (recommended)
    if (Math.abs(heirsDelta) < 1000 && Math.abs(taxSavings) < 1000) {
      headlineNode = <>This plan is about the same as doing nothing for lifetime taxes.</>;
      supportingLine = `Your heirs would keep about ${fmtCompact(active.netHeirs)} after taxes.`;
    } else if (heirsDelta < 0) {
      headlineNode = (
        <>
          This plan could leave your heirs <span className="hero-val-warn">{fmtCompact(-heirsDelta)} less</span>.
        </>
      );
      supportingLine =
        taxSavings > 0
          ? `That's compared with doing nothing (no Roth conversions). It could still cut lifetime taxes, including your heirs', by about ${fmtCompact(taxSavings)}.`
          : `That's compared with doing nothing (no Roth conversions).`;
    } else {
      headlineNode = (
        <>
          This plan could leave your heirs <span className="hero-val-pos">{fmtCompact(heirsDelta)} more</span>.
        </>
      );
      supportingLine =
        taxSavings >= 1000
          ? `That's compared with doing nothing (no Roth conversions). It could also cut lifetime taxes, including your heirs', by about ${fmtCompact(taxSavings)}.`
          : `That's compared with doing nothing (no Roth conversions).`;
    }
  }

  const maxHeirs = Math.max(1, base.netHeirs, active.netHeirs);
  const basePct = Math.max(4, Math.min(100, (base.netHeirs / maxHeirs) * 100));
  const activePct = Math.max(4, Math.min(100, (active.netHeirs / maxHeirs) * 100));

  return (
    <>
      <section className="card result-hero" aria-label="Plan result" data-testid="result-hero">
        <div style={{ marginBottom: 12 }}>
          <PlanStatusChip run={model.activeRun} onSeeYears={onOpenReport} />
        </div>
        <div className="result-hero-grid">
          <div className="result-hero-main">
            <div className="result-eyebrow">
              <span className="badge badge-rec">
                {strat.name}{strat.recommended ? " · Recommended" : ""}
              </span>
              <span className="result-eyebrow-meta">
                {plan.isSample ? "Sample household · " : ""}{basisLabel}
              </span>
            </div>
            <h1 className="result-headline" data-testid="result-headline">{headlineNode}</h1>
            <p className="result-supporting">{supportingLine}</p>
            <div className="result-actions">
              <button
                type="button"
                className="btn btn-primary"
                data-testid="hero-open-report"
                onClick={onOpenReport}
              >
                See your year-by-year plan →
              </button>
              <button
                ref={whyLinkRef}
                type="button"
                className="btn-link"
                data-testid="why-this-plan-btn"
                onClick={() => setWhyOpen(true)}
              >
                Why this plan?
              </button>
            </div>
          </div>

          <div className="result-heirs-compare" aria-label="What your heirs keep after taxes">
            <div className="result-heirs-title">What your heirs keep after taxes</div>
            <div className="heirs-bar-row">
              <div className="heirs-bar-labels">
                <span>Doing nothing (no Roth conversions)</span>
                <strong>{fmtCompact(base.netHeirs)}</strong>
              </div>
              <div className="heirs-bar-track">
                <div className="heirs-bar-fill heirs-bar-base" style={{ width: `${basePct}%` }} />
              </div>
            </div>
            <div className="heirs-bar-row">
              <div className="heirs-bar-labels">
                <span>This plan ({strat.name})</span>
                <strong className={heirsDelta >= 0 ? "hero-val-pos" : "hero-val-warn"}>
                  {fmtCompact(active.netHeirs)}
                </strong>
              </div>
              <div className="heirs-bar-track">
                <div className="heirs-bar-fill heirs-bar-plan" style={{ width: `${activePct}%` }} />
              </div>
            </div>
            <div className="field-hint" style={{ marginTop: 6 }}>
              {Math.abs(heirsDelta) < 1000
                ? "About the same for your heirs as doing nothing."
                : heirsDelta > 0
                ? `About ${fmtCompact(heirsDelta)} more for your heirs than doing nothing.`
                : `About ${fmtCompact(-heirsDelta)} less for your heirs than doing nothing.`}{" "}
              {plan.displayReal ? "Today's dollars." : "Future dollars."}
            </div>
          </div>
        </div>
      </section>

      {whyOpen && (
        <div className="drawer-backdrop no-print" onClick={() => { setWhyOpen(false); whyLinkRef.current?.focus(); }}>
          <aside
            className="drawer-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Why this plan"
            data-testid="why-this-plan-panel"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <div>
                <h2 className="card-title">Why this plan?</h2>
                <p className="card-sub" style={{ marginBottom: 0 }}>{strat.name}</p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setWhyOpen(false);
                  whyLinkRef.current?.focus();
                }}
              >
                Close
              </button>
            </div>
            <p style={{ fontSize: 13, lineHeight: 1.6 }}>
              Lifetime taxes here means income tax, Medicare surcharges, estate tax, and the income tax your heirs pay
              on inherited IRAs, all in today&apos;s dollars (adjusted for 2.5% inflation).
            </p>
            <p style={{ fontSize: 13, lineHeight: 1.6 }}>
              Doing nothing means never moving money from a Traditional IRA to a Roth IRA.
            </p>
            <p style={{ fontSize: 13, lineHeight: 1.6 }}>
              {plan.strategy === "tax_savings"
                ? "This strategy picks the Roth conversion plan with the lowest lifetime tax, while keeping enough cash and investments to cover your spending."
                : plan.strategy === "inheritance"
                ? "This strategy picks the Roth conversion plan that maximizes what your heirs keep after estate tax and inherited-IRA taxes."
                : "This strategy balances lowering lifetime taxes with maximizing what your heirs keep after taxes."}
            </p>
            {preview?.copy?.tradeoff && (
              <p style={{ fontSize: 13, lineHeight: 1.6 }}>
                <strong>Tradeoff:</strong> {preview.copy.tradeoff}
              </p>
            )}
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setWhyOpen(false);
                  onScrollToComparison();
                }}
              >
                See the full comparison
              </button>
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
