import React from "react";
import type { ScheduleRow } from "@fire/engine";
import { fmtUsd } from "../utils/format";

interface WhyAmountDrawerProps {
  row: ScheduleRow | null;
  onClose: () => void;
}

export const WhyAmountDrawer: React.FC<WhyAmountDrawerProps> = ({ row, onClose }) => {
  if (!row) return null;

  return (
    <div className="drawer-backdrop no-print" onClick={onClose}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()} aria-label="Why this conversion amount">
        <div className="drawer-head">
          <div>
            <h2 className="card-title">{row.convTotal === 0 && row.limiter.includes("Baseline") ? "Why no conversion in " + row.year + "? (Baseline)" : "Why " + fmtUsd(row.convTotal) + " in " + row.year + "?"}</h2>
            <p className="card-sub" style={{ marginBottom: 0 }}>
              Age {row.ageA} · {row.isMFJ ? "Married Filing Jointly" : "Single"} · {row.activeState}
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>

        <p className="takeaway-line" style={{ margin: "0 0 12px", fontSize: 13, fontWeight: 600 }}>
          In {row.year}, the plan converts {fmtUsd(row.convTotal)}. The main limit is {row.limiter}.
        </p>
        <div className="alert-ok" style={{ marginTop: 0, marginBottom: 14 }}>
          <strong>Binding constraint:</strong><br />
          {row.limiter}
        </div>

        <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>Marginal Cost Stack ({row.marginalRate}% total)</h3>
        <table>
          <tbody>
            <tr><td>Federal Ordinary Bracket</td><td><strong>{row.bracketRate}%</strong></td></tr>
            <tr><td>Social Security Tax Torpedo</td><td>{row.ssTorpedo}%</td></tr>
            <tr><td>OBBBA Senior Deduction Phase-Out</td><td>{row.seniorPhase}%</td></tr>
            <tr><td>NIIT (3.8% Investment Surtax)</td><td>{row.niitCost}%</td></tr>
            <tr><td>State Marginal Rate ({row.activeState})</td><td>{row.stateMarg}%</td></tr>
            <tr><td>Medicare income-surcharge impact (paid {row.irmaaPremYear})</td><td>{row.irmaaCost}%</td></tr>
          </tbody>
        </table>

        <h3 style={{ fontSize: 13, margin: "16px 0 6px" }}>Year Cash Flow &amp; Headroom</h3>
        <table>
          <tbody>
            <tr><td>Conversion (You / Your spouse)</td><td>{fmtUsd(row.convA)} / {fmtUsd(row.convB)}</td></tr>
            <tr><td>Incremental Conversion Tax</td><td>{fmtUsd(row.convTaxDelta)}</td></tr>
            <tr><td>RMD Distributed</td><td>{fmtUsd(row.rmd)}</td></tr>
            <tr><td>Realized brokerage long-term capital gains</td><td>{fmtUsd(row.ltcgRealized)}</td></tr>
            <tr><td>Income used for tax</td><td>{fmtUsd(row.agi)}</td></tr>
            <tr><td>Taxable Ordinary Income</td><td>{fmtUsd(row.taxableOrd)}</td></tr>
            <tr><td>Total tax (incl. Medicare surcharge)</td><td><strong>{fmtUsd(row.totalTax)}</strong></td></tr>
            <tr><td>Medicare surcharge caused ({row.irmaaEnrolled} enrolled in {row.irmaaPremYear})</td><td>{fmtUsd(row.irmaaCaused)}</td></tr>
            {row.priorIrmaaPaid > 0 && (
              <tr><td>Medicare surcharge from income two years earlier</td><td>{fmtUsd(row.priorIrmaaPaid)}</td></tr>
            )}
            {row.iraWithheld > 0 && (
              <tr><td>IRA Conversion Tax Withheld</td><td>{fmtUsd(row.iraWithheld)}</td></tr>
            )}
            {row.fromTradFallback > 0 && (
              <tr><td>Traditional Spending Fallback</td><td>{fmtUsd(row.fromTradFallback)}</td></tr>
            )}
            {row.propSaleExtraSitusTax && row.propSaleExtraSitusTax > 0 ? (
              <tr><td>Out-of-state property-sale state tax</td><td>{fmtUsd(row.propSaleExtraSitusTax)}</td></tr>
            ) : null}
            {row.earlyWithdrawalPenalty > 0 && (
              <tr><td>10% Early-Withdrawal Penalty</td><td>{fmtUsd(row.earlyWithdrawalPenalty)}</td></tr>
            )}
            <tr><td>Room before next Medicare surcharge tier</td><td>{row.irmaaHeadroom >= 999999 ? "N/A" : fmtUsd(row.irmaaHeadroom)}</td></tr>
            {row.waActiveThisYear && (
              <tr><td>Room before WA $1M income threshold</td><td>{fmtUsd(row.wa1mHeadroom)}</td></tr>
            )}
            <tr><td>Cash-Flow Conservation Gap</td><td>{fmtUsd(row.cashflowGap)}</td></tr>
          </tbody>
        </table>
      </aside>
    </div>
  );
};
