import React from "react";
import type { VaultStatus } from "../storage/db";
import type { SaveIndicator } from "../utils/autosave";

export type AppView = "intake" | "dashboard" | "report";

interface TopBarProps {
  view: AppView;
  onSetView: (v: AppView) => void;
  intakeCompleted: boolean;
  displayReal: boolean;
  onToggleReal: (real: boolean) => void;
  onOpenRefine: () => void;
  onOpenVault: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  computing: boolean;
  elapsedMs?: number;
  vaultStatus: VaultStatus;
  onBeforeLeaveHome?: () => void;
  saveIndicator?: SaveIndicator;
  onRetrySave?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  view,
  onSetView,
  intakeCompleted,
  displayReal,
  onToggleReal,
  onOpenRefine,
  onOpenVault,
  theme,
  onToggleTheme,
  computing,
  vaultStatus,
  onBeforeLeaveHome,
  saveIndicator = "idle",
  onRetrySave,
}) => {
  return (
    <header className="top-bar no-print">
      <div className="brand">
        <div>
          <div className="brand-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <a
              href="/"
              onClick={() => onBeforeLeaveHome?.()}
              aria-label="PostFIRE home"
              style={{ color: "inherit", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 8 }}
            >
              <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
                <rect width="32" height="32" rx="8" fill="#2563eb" />
                <path d="M6 21c4 0 5-9 10-9s6 9 10 9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="16" cy="12" r="2.4" fill="#fff" />
              </svg>
              <span>PostFIRE</span>
            </a>
            <span style={{ fontWeight: 400, color: "var(--text-secondary)", fontSize: 13 }}>
              Retirement Tax &amp; Inheritance Planner
            </span>
          </div>
          <div className="brand-sub">
            Your plan stays encrypted in this browser
            {computing ? " · Recalculating…" : ""}
            {saveIndicator !== "idle" && (
              <span role="status" data-testid="save-indicator" className="save-indicator">
                {" · "}
                {saveIndicator === "saving" ? "Saving…" : saveIndicator === "saved" ? "Saved" : "Could not save your changes."}
              </span>
            )}
            {saveIndicator === "error" && onRetrySave && (
              <button type="button" className="btn btn-sm" onClick={onRetrySave}>Retry</button>
            )}
          </div>
        </div>
      </div>
      <div className="bar-actions">
        <div className="pill-group" role="tablist" aria-label="View">
          <button
            type="button"
            role="tab"
            aria-selected={view === "intake"}
            className={"pill" + (view === "intake" ? " active" : "")}
            data-testid="tab-intake"
            onClick={() => onSetView("intake")}
          >
            1. Intake
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "dashboard"}
            className={"pill" + (view === "dashboard" ? " active" : "")}
            data-testid="tab-dashboard"
            disabled={!intakeCompleted}
            aria-describedby={!intakeCompleted ? "plan-report-disabled-hint" : undefined}
            onClick={() => {
              if (intakeCompleted) onSetView("dashboard");
            }}
          >
            2. Dashboard
          </button>
          <span
            className="report-tab-wrap"
            title={!intakeCompleted ? "Finish the 3 setup steps to open your Plan Report" : "View printable Plan Report"}
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "report"}
              className={"pill" + (view === "report" ? " active" : "")}
              data-testid="tab-report"
              disabled={!intakeCompleted}
              aria-describedby={!intakeCompleted ? "plan-report-disabled-hint" : undefined}
              title={!intakeCompleted ? "Finish the 3 setup steps to open your Plan Report" : "View printable Plan Report"}
              onClick={() => onSetView("report")}
            >
              3. Plan Report
            </button>
          </span>
        </div>
        {!intakeCompleted && (
          <span id="plan-report-disabled-hint" className="report-tab-hint">
            Finish setup to see your report
          </span>
        )}
        <div className="pill-group" role="group" aria-label="Dollar basis">
          <button
            type="button"
            className={"pill" + (displayReal ? " active" : "")}
            onClick={() => onToggleReal(true)}
          >
            Today&apos;s $
          </button>
          <button
            type="button"
            className={"pill" + (!displayReal ? " active" : "")}
            onClick={() => onToggleReal(false)}
          >
            Future $
          </button>
        </div>
        <button type="button" className="btn btn-sm" onClick={onOpenRefine}>
          Refine Plan
        </button>
        <a
          href="/"
          className="btn btn-sm"
          onClick={() => onBeforeLeaveHome?.()}
          data-testid="topbar-home-link"
        >
          PostFIRE home
        </a>
        <button type="button" className="btn btn-sm" onClick={onOpenVault}>
          {vaultStatus.passphraseProtected ? "🔒 Vault" : "Vault & Backup"}
        </button>
        <button
          type="button"
          className="btn btn-sm"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
        >
          {theme === "dark" ? "☀️ Light" : "🌙 Dark"}
        </button>
      </div>
    </header>
  );
};
