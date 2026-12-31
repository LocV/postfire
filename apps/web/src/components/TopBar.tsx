import React, { useEffect, useRef, useState } from "react";
import type { VaultStatus } from "../storage/db";
import type { SaveIndicator } from "../utils/autosave";

export type AppView = "intake" | "dashboard" | "report";

interface TopBarProps {
  view: AppView;
  intakeCompleted: boolean;
  displayReal: boolean;
  theme: "light" | "dark";
  computing: boolean;
  elapsedMs?: number;
  saveIndicator?: SaveIndicator;
  onRetrySave?: () => void;
  vaultStatus: VaultStatus;
  onSetView: (v: AppView) => void;
  onToggleReal: (real: boolean) => void;
  onOpenRefine: () => void;
  onOpenVault: () => void;
  onToggleTheme: () => void;
  onBeforeLeaveHome?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  view,
  intakeCompleted,
  displayReal,
  theme,
  computing,
  saveIndicator = "idle",
  onRetrySave,
  vaultStatus,
  onSetView,
  onToggleReal,
  onOpenRefine,
  onOpenVault,
  onToggleTheme,
  onBeforeLeaveHome,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuWrapRef = useRef<HTMLDivElement | null>(null);
  const gearBtnRef = useRef<HTMLButtonElement | null>(null);
  const menuItemsRef = useRef<(HTMLElement | null)[]>([]);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        gearBtnRef.current?.focus();
      } else if (e.key === "Tab") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const focusMenuIndex = (idx: number) => {
    const items = menuItemsRef.current.filter((el): el is HTMLElement => Boolean(el));
    if (items.length === 0) return;
    const target = items[(idx + items.length) % items.length];
    target.focus();
  };

  const openMenuAndFocusFirst = () => {
    setMenuOpen(true);
    requestAnimationFrame(() => focusMenuIndex(0));
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent) => {
    const items = menuItemsRef.current.filter((el): el is HTMLElement => Boolean(el));
    const cur = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusMenuIndex(cur + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusMenuIndex(cur - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusMenuIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusMenuIndex(items.length - 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setMenuOpen(false);
      gearBtnRef.current?.focus();
    }
  };

  const setThemeTo = (target: "light" | "dark") => {
    if (theme !== target) onToggleTheme();
    setMenuOpen(false);
    gearBtnRef.current?.focus();
  };

  return (
    <header className="top-bar no-print" role="banner">
      <div className="topbar-brand-row">
        <div className="brand">
          <a
            href="/"
            className="brand-home-link"
            aria-label="PostFIRE home"
            data-testid="brand-home-link"
            onClick={() => onBeforeLeaveHome?.()}
          >
            <span className="brand-badge" aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect width="128" height="128" rx="26" fill="#2563EB" />
                <path fill="#FFFFFF" fillRule="evenodd" d="M64 44 C61 44 59 42.5 55 41 C49 39.5 29 39.5 21 41 C15 42 10 43 7.5 44 C6 44.6 5.5 45.8 5.5 47.5 L5.5 51 C5.5 53.5 8 54 8 56 C8 65 8.5 73 11 78.5 C14.5 85.5 22 89 34 89 C46 89 53.5 85.5 57 78 C59.5 72.5 60 66 61 63 C61.7 61 62.8 61 64 61 C65.2 61 66.3 61 67 63 C68 66 68.5 72.5 71 78 C74.5 85.5 82 89 94 89 C106 89 113.5 85.5 117 78.5 C119.5 73 120 65 120 56 C120 54 122.5 53.5 122.5 51 L122.5 47.5 C122.5 45.8 122 44.6 120.5 44 C118 43 113 42 107 41 C99 39.5 79 39.5 73 41 C69 42.5 67 44 64 44 Z M 35 48 C 44 48 50 48.5 52 51 C 53.5 53 53.3 57 52.7 62.5 C 52 72 49.5 77.5 45 79.5 C 42 80.5 28 80.5 24 79.5 C 18.5 77.5 16 71.5 16 61.5 C 16 55 16 52 18.5 50 C 21 48.3 27 48 35 48 Z M 93 48 C 84 48 78 48.5 76 51 C 74.5 53 74.7 57 75.3 62.5 C 76 72 78.5 77.5 83 79.5 C 86 80.5 100 80.5 104 79.5 C 109.5 77.5 112 71.5 112 61.5 C 112 55 112 52 109.5 50 C 107 48.3 101 48 93 48 Z" />
                <path fill="#0F172A" d="M 35 48 C 44 48 50 48.5 52 51 C 53.5 53 53.3 57 52.7 62.5 C 52 72 49.5 77.5 45 79.5 C 42 80.5 28 80.5 24 79.5 C 18.5 77.5 16 71.5 16 61.5 C 16 55 16 52 18.5 50 C 21 48.3 27 48 35 48 Z M 93 48 C 84 48 78 48.5 76 51 C 74.5 53 74.7 57 75.3 62.5 C 76 72 78.5 77.5 83 79.5 C 86 80.5 100 80.5 104 79.5 C 109.5 77.5 112 71.5 112 61.5 C 112 55 112 52 109.5 50 C 107 48.3 101 48 93 48 Z" />
              </svg>
            </span>
          </a>
          <div className="brand-copy">
            <div className="brand-title">
              <a
                href="/"
                className="brand-home-link"
                aria-label="PostFIRE home"
                onClick={() => onBeforeLeaveHome?.()}
              >
                PostFIRE
              </a>
              <span className="brand-tagline">
                Lifetime Tax &amp; Legacy Modeler
              </span>
            </div>
            <div className="brand-sub">
              Your plan stays encrypted in this browser
              {computing && <span style={{ marginLeft: 8, color: "var(--accent)" }}>· Recalculating…</span>}
            </div>
          </div>
        </div>

        <div className="topbar-controls">
          <div className="topbar-tabs-wrap">
            <div className="pill-group topbar-tabs" role="tablist" aria-label="App views">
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
                title={!intakeCompleted ? "Finish the 3 setup steps first" : "View dashboard"}
                onClick={() => onSetView("dashboard")}
              >
                2. Dashboard
              </button>
              <span
                className="tab-disabled-wrap"
                title={!intakeCompleted ? "Finish the 3 setup steps to open your Plan Report" : undefined}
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
          </div>

          <div className="topbar-plan-actions">
            <div className="pill-group" role="group" aria-label="Dollar basis">
              <button
                type="button"
                className={"pill" + (displayReal ? " active" : "")}
                aria-pressed={displayReal}
                onClick={() => onToggleReal(true)}
              >
                Today&apos;s $
              </button>
              <button
                type="button"
                className={"pill" + (!displayReal ? " active" : "")}
                aria-pressed={!displayReal}
                onClick={() => onToggleReal(false)}
              >
                Future $
              </button>
            </div>
            <button type="button" className="btn btn-sm" onClick={onOpenRefine}>
              Refine Plan
            </button>
            {saveIndicator === "saving" && (
              <span className="save-status" data-testid="save-status" role="status">Saving…</span>
            )}
            {saveIndicator === "saved" && (
              <span className="save-status" data-testid="save-status" role="status">Saved</span>
            )}
            {saveIndicator === "error" && (
              <span className="save-status save-status-err" data-testid="save-status" role="alert">
                Couldn&apos;t save
                {onRetrySave && (
                  <button type="button" className="btn-link" style={{ marginLeft: 4 }} onClick={onRetrySave}>
                    Retry
                  </button>
                )}
              </span>
            )}
          </div>

          <div ref={menuWrapRef} className="settings-menu-wrap">
            <button
              ref={gearBtnRef}
              type="button"
              className="btn btn-sm settings-gear-btn"
              aria-label="Settings and backup"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              data-testid="settings-menu-btn"
              onClick={() => {
                if (menuOpen) setMenuOpen(false);
                else openMenuAndFocusFirst();
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  openMenuAndFocusFirst();
                }
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
            {menuOpen && (
              <div
                className="settings-menu"
                role="menu"
                aria-label="Settings and backup"
                data-testid="settings-menu"
                onKeyDown={handleMenuKeyDown}
              >
                <button
                  ref={(el) => { menuItemsRef.current[0] = el; }}
                  type="button"
                  role="menuitem"
                  className="settings-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenVault();
                  }}
                >
                  {vaultStatus.passphraseProtected ? "🔒 Vault & Backup" : "Vault & Backup"}
                </button>
                <div className="settings-menu-sep" role="separator" />
                <div className="settings-menu-label" aria-hidden="true">Appearance</div>
                <button
                  ref={(el) => { menuItemsRef.current[1] = el; }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={theme === "light"}
                  className="settings-menu-item"
                  onClick={() => setThemeTo("light")}
                >
                  <span>Light</span>
                  <span aria-hidden="true">{theme === "light" ? "✓" : ""}</span>
                </button>
                <button
                  ref={(el) => { menuItemsRef.current[2] = el; }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={theme === "dark"}
                  className="settings-menu-item"
                  onClick={() => setThemeTo("dark")}
                >
                  <span>Dark</span>
                  <span aria-hidden="true">{theme === "dark" ? "✓" : ""}</span>
                </button>
                <div className="settings-menu-sep" role="separator" />
                <a
                  ref={(el) => { menuItemsRef.current[3] = el; }}
                  href="/#privacy"
                  role="menuitem"
                  className="settings-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onBeforeLeaveHome?.();
                  }}
                >
                  About PostFIRE &amp; privacy
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
