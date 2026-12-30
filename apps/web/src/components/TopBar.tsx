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
              <svg width="22" height="22" viewBox="0 0 128 128" aria-hidden="true">
                <rect width="128" height="128" rx="26" fill="#2563EB" />
                <path fill="#FFFFFF" fillRule="evenodd" d="M64 44 C61 44 59 42.5 55 41 C49 39.5 29 39.5 21 41 C15 42 10 43 7.5 44 C6 44.6 5.5 45.8 5.5 47.5 L5.5 51 C5.5 53.5 8 54 8 56 C8 65 8.5 73 11 78.5 C14.5 85.5 22 89 34 89 C46 89 53.5 85.5 57 78 C59.5 72.5 60 66 61 63 C61.7 61 62.8 61 64 61 C65.2 61 66.3 61 67 63 C68 66 68.5 72.5 71 78 C74.5 85.5 82 89 94 89 C106 89 113.5 85.5 117 78.5 C119.5 73 120 65 120 56 C120 54 122.5 53.5 122.5 51 L122.5 47.5 C122.5 45.8 122 44.6 120.5 44 C118 43 113 42 107 41 C99 39.5 79 39.5 73 41 C69 42.5 67 44 64 44 Z M 35 48 C 44 48 50 48.5 52 51 C 53.5 53 53.3 57 52.7 62.5 C 52 72 49.5 77.5 45 79.5 C 42 80.5 28 80.5 24 79.5 C 18.5 77.5 16 71.5 16 61.5 C 16 55 16 52 18.5 50 C 21 48.3 27 48 35 48 Z M 93 48 C 84 48 78 48.5 76 51 C 74.5 53 74.7 57 75.3 62.5 C 76 72 78.5 77.5 83 79.5 C 86 80.5 100 80.5 104 79.5 C 109.5 77.5 112 71.5 112 61.5 C 112 55 112 52 109.5 50 C 107 48.3 101 48 93 48 Z" />
                <path fill="#0F172A" d="M 35 48 C 44 48 50 48.5 52 51 C 53.5 53 53.3 57 52.7 62.5 C 52 72 49.5 77.5 45 79.5 C 42 80.5 28 80.5 24 79.5 C 18.5 77.5 16 71.5 16 61.5 C 16 55 16 52 18.5 50 C 21 48.3 27 48 35 48 Z M 93 48 C 84 48 78 48.5 76 51 C 74.5 53 74.7 57 75.3 62.5 C 76 72 78.5 77.5 83 79.5 C 86 80.5 100 80.5 104 79.5 C 109.5 77.5 112 71.5 112 61.5 C 112 55 112 52 109.5 50 C 107 48.3 101 48 93 48 Z" />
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
