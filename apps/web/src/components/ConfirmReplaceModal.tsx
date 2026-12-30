import React, { useEffect, useRef, useState } from "react";

export type ReplaceDialogMode = "new_plan" | "restore_backup";

interface ConfirmReplaceModalProps {
  open: boolean;
  mode: ReplaceDialogMode;
  unreadable?: boolean;
  onKeepSaved: () => void;
  onConfirmReplace: () => void;
  onBackupStoredPlan?: (passphrase: string) => Promise<void>;
}

export const ConfirmReplaceModal: React.FC<ConfirmReplaceModalProps> = ({
  open,
  mode,
  unreadable = false,
  onKeepSaved,
  onConfirmReplace,
  onBackupStoredPlan,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const keepBtnRef = useRef<HTMLButtonElement | null>(null);
  const [showBackupForm, setShowBackupForm] = useState(false);
  const [backupPass, setBackupPass] = useState("");
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowBackupForm(false);
      setBackupPass("");
      setBackupMsg(null);
      setBackupErr(null);
      return;
    }
    // Initial focus on the safe default: "Keep my saved plan"
    const id = window.requestAnimationFrame(() => {
      keepBtnRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onKeepSaved();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onKeepSaved]);

  if (!open) return null;

  const isRestore = mode === "restore_backup";
  const titleId = "confirm-replace-title";
  const descId = "confirm-replace-desc";

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onBackupStoredPlan) return;
    setBackupErr(null);
    setBackupMsg(null);
    setExporting(true);
    try {
      await onBackupStoredPlan(backupPass);
      setBackupPass("");
      setBackupMsg("Encrypted backup of your saved plan downloaded.");
    } catch (err) {
      setBackupErr(err instanceof Error ? err.message : String(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="modal-backdrop no-print"
      onClick={onKeepSaved}
      data-testid="confirm-replace-backdrop"
    >
      <div
        ref={panelRef}
        className="modal-panel"
        style={{ maxWidth: 520 }}
        onClick={(e) => e.stopPropagation()}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        data-testid="confirm-replace-dialog"
      >
        <h2 id={titleId} className="card-title" style={{ marginBottom: 8 }}>
          {isRestore ? "Replace your saved plan with this backup?" : "Replace your saved plan?"}
        </h2>
        <div id={descId}>
          {isRestore ? (
            <p className="card-sub" style={{ marginBottom: 10 }}>
              Restoring this backup will replace the plan saved in this browser. Download a backup of your current plan first if you might want it later.
            </p>
          ) : (
            <>
              <p className="card-sub" style={{ marginBottom: 8 }}>
                You have a plan saved in this browser. Starting a new plan will replace it, and this can&apos;t be undone unless you have a backup.
              </p>

            </>
          )}
          {unreadable && (
            <p className="alert alert-warn" style={{ marginBottom: 12 }}>
              The saved plan couldn&apos;t be read.
            </p>
          )}
        </div>

        {showBackupForm && !unreadable && onBackupStoredPlan && (
          <form onSubmit={handleExport} style={{ marginBottom: 14, padding: 12, borderRadius: 8, background: "var(--bg-subtle)", border: "1px solid var(--border-default)" }}>
            <label htmlFor="confirm-backup-pass" style={{ display: "block", fontSize: 16, fontWeight: 600, marginBottom: 6 }}>
              Passphrase to encrypt your saved plan backup (min 8 chars)
            </label>
            <div className="row" style={{ gap: 8 }}>
              <input
                id="confirm-backup-pass"
                type="password"
                value={backupPass}
                onChange={(e) => setBackupPass(e.target.value)}
                placeholder="Backup passphrase (min 8 chars)"
                style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--bg-elevated)", color: "var(--text-primary)" }}
              />
              <button type="submit" className="btn btn-sm btn-primary" disabled={exporting}>
                {exporting ? "Exporting…" : "Export backup"}
              </button>
            </div>
            {backupMsg && <div className="alert alert-ok" style={{ marginTop: 8 }}>{backupMsg}</div>}
            {backupErr && <div className="alert alert-warn" style={{ marginTop: 8 }}>{backupErr}</div>}
          </form>
        )}

        <div className="row confirm-replace-actions" style={{ justifyContent: "flex-end", gap: 8, flexWrap: "wrap", marginTop: 14 }}>
          {!unreadable && onBackupStoredPlan && (
            <button
              type="button"
              className="btn btn-sm"
              data-testid="confirm-download-backup"
              onClick={() => setShowBackupForm((v) => !v)}
            >
              Download a backup first
            </button>
          )}
          <button
            ref={keepBtnRef}
            type="button"
            className="btn btn-primary btn-sm"
            data-testid="confirm-keep-saved"
            onClick={onKeepSaved}
          >
            Keep my saved plan
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            data-testid="confirm-replace-yes"
            onClick={onConfirmReplace}
          >
            {isRestore ? "Restore and replace" : "Replace with a new plan"}
          </button>
        </div>
      </div>
    </div>
  );
};
