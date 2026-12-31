import React, { useEffect, useId, useRef, useState } from "react";
import type { ScenarioRun } from "@fire/engine";
import { evaluatePlanStatus } from "../utils/planStatus";
import { InfoPopover } from "./InfoPopover";

interface PlanStatusChipProps {
  run: ScenarioRun;
  onSeeYears?: () => void;
}

export const PlanStatusChip: React.FC<PlanStatusChipProps> = ({ run, onSeeYears }) => {
  const result = evaluatePlanStatus(run);
  const [open, setOpen] = useState(false);
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const kindClass =
    result.status === "off_track"
      ? "status-chip-off"
      : result.status === "watch"
      ? "status-chip-watch"
      : "status-chip-ok";

  return (
    <div ref={wrapRef} className="status-chip-wrap" data-testid="plan-status-chip">
      <div className="status-chip-row">
        <button
          ref={btnRef}
          type="button"
          className={"status-chip " + kindClass}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={() => setOpen((v) => !v)}
        >
          <span className="status-chip-dot" aria-hidden="true" />
          <span className="status-chip-label">{result.statusLabel}</span>
          <span aria-hidden="true"> · </span>
          <span className="status-chip-reason">{result.primary.text}</span>
          {result.extraCount > 0 && (
            <span className="status-chip-more"> +{result.extraCount} more</span>
          )}
        </button>
        <InfoPopover label="About this plan status signal">
          These signals use PostFIRE&apos;s own planning rules. They describe this projection only.
        </InfoPopover>
      </div>
      {open && (
        <div id={listId} className="status-chip-details" role="region" aria-label="Plan status details">
          <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 6 }}>
            {result.statusLabel} — {result.allReasons.length === 1 ? "Reason" : "All reasons"}
          </div>
          <ul style={{ margin: "0 0 8px", paddingLeft: 18, fontSize: 12, lineHeight: 1.5 }}>
            {result.allReasons.map((r) => (
              <li key={r.ruleId}>{r.text}</li>
            ))}
          </ul>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", fontSize: 11, color: "var(--text-secondary)" }}>
            <span>These signals use PostFIRE&apos;s own planning rules. They describe this projection only.</span>
            {onSeeYears && (
              <button
                type="button"
                className="btn-link"
                onClick={() => {
                  setOpen(false);
                  onSeeYears();
                }}
              >
                See the years
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
