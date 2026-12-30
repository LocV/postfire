import React, { useState } from "react";
import type { PlanMetricsSnapshot, TaxLawChangelogEntry } from "@fire/engine";
import { fmtSignedCompact } from "../utils/format";

interface TaxLawUpdateBannerProps {
  entries: TaxLawChangelogEntry[];
  otherEntries?: TaxLawChangelogEntry[];
  beforeMetrics?: PlanMetricsSnapshot | null;
  afterMetrics?: PlanMetricsSnapshot | null;
  extraNote?: string | null;
  startYear?: number;
  onDismiss: () => void;
}

export const TaxLawUpdateBanner: React.FC<TaxLawUpdateBannerProps> = ({
  entries,
  otherEntries = [],
  beforeMetrics,
  afterMetrics,
  extraNote,
  startYear = 2026,
  onDismiss,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (entries.length === 0 && !extraNote) return null;

  const first = entries[0];
  const headline = first
    ? first.title + (entries.length > 1 ? ` and ${entries.length - 1} more change(s)` : "")
    : "Tax law rules updated";

  const hasDeltas = Boolean(beforeMetrics && afterMetrics);
  const heirsDelta = hasDeltas ? afterMetrics!.netHeirs - beforeMetrics!.netHeirs : 0;
  const taxDelta = hasDeltas ? afterMetrics!.pvTotalTax - beforeMetrics!.pvTotalTax : 0;
  const convDelta = hasDeltas
    ? afterMetrics!.conversion2026 - beforeMetrics!.conversion2026
    : 0;

  return (
    <div
      className="tax-law-banner alert alert-ok no-print"
      role="status"
      data-testid="tax-law-update-banner"
    >
      <div className="tax-law-banner-top">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div>
            <span aria-hidden="true">ⓘ</span>{" "}
            <strong>Tax laws changed since you saved this plan:</strong> {headline}.
          </div>
          {extraNote && <div style={{ marginTop: 4 }}>{extraNote}</div>}
          {hasDeltas ? (
            <div className="field-hint" style={{ marginTop: 4, color: "inherit" }}>
              Your plan: Net to heirs {fmtSignedCompact(heirsDelta)}, lifetime taxes{" "}
              {fmtSignedCompact(taxDelta)}, {startYear} Roth conversion {fmtSignedCompact(convDelta)}.
            </div>
          ) : (
            <div className="field-hint" style={{ marginTop: 4, color: "inherit" }}>
              Your plan was recalculated with the current enacted tax law.
            </div>
          )}
          {entries.length > 0 && (
            <button
              type="button"
              className="btn-link"
              aria-expanded={expanded}
              style={{ marginTop: 6 }}
              onClick={() => setExpanded((x) => !x)}
            >
              {expanded ? "Hide details ▴" : "What changed? ▾"}
            </button>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-sm"
            data-testid="dismiss-tax-law-banner"
            onClick={onDismiss}
          >
            Got it
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="Dismiss tax law update notice"
            onClick={onDismiss}
          >
            ✕
          </button>
        </div>
      </div>

      {expanded && entries.length > 0 && (
        <div className="tax-law-details">
          <ul>
            {entries.map((e) => (
              <li key={e.version + "-" + e.impactTag}>
                <strong>{e.title}</strong> (effective {e.effectiveDate}): {e.summary}{" "}
                <span className="field-hint">({e.sourceCitation})</span>
                {e.details.length > 0 && (
                  <ul style={{ marginTop: 4 }}>
                    {e.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {otherEntries.length > 0 && (
            <div className="field-hint" style={{ marginTop: 6 }}>
              Other updates: {otherEntries.map((e) => e.title).join("; ")}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
