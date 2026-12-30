import { backupFilename } from "../utils/backupName";
import React, { useEffect, useRef, useState } from "react";
import type { PlanInput } from "@fire/engine";
import { exportEncryptedBackup, importEncryptedBackup } from "../storage/crypto";
import type { VaultStatus } from "../storage/db";

interface VaultModalProps {
  open: boolean;
  focusRestore?: boolean;
  plan: PlanInput;
  status: VaultStatus;
  onClose: () => void;
  onEnablePassphrase: (passphrase: string) => Promise<void>;
  onDisablePassphrase: () => Promise<void>;
  onLockNow: () => void;
  onImportPlan: (plan: PlanInput) => Promise<void>;
  onRequestReplaceImport?: (plan: PlanInput) => void;
  onWipeAll: () => Promise<void>;
}

export const VaultModal: React.FC<VaultModalProps> = ({
  open,
  focusRestore = false,
  plan,
  status,
  onClose,
  onEnablePassphrase,
  onDisablePassphrase,
  onLockNow,
  onImportPlan,
  onRequestReplaceImport,
  onWipeAll,
}) => {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);
  const [pass, setPass] = useState("");
  const [backupPass, setBackupPass] = useState("");
  const [importPass, setImportPass] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [confirmWipe, setConfirmWipe] = useState(false);

  useEffect(() => {
    if (!open || !focusRestore) return;
    const id = window.requestAnimationFrame(() => {
      restoreInputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open, focusRestore]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleEnableLock = async () => {
    setErr(null); setMsg(null);
    try {
      await onEnablePassphrase(pass);
      setPass("");
      setMsg("Passphrase lock enabled (AES-256-GCM + PBKDF2-SHA256 310k iterations).");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  const handleExport = async () => {
    setErr(null); setMsg(null);
    try {
      const payload = await exportEncryptedBackup(plan, backupPass);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = backupFilename();
      a.click();
      URL.revokeObjectURL(url);
      setBackupPass("");
      setMsg("Encrypted .fire-backup exported locally.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };

  const handleFileImport = async (file: File | null) => {
    if (!file) return;
    setErr(null); setMsg(null);
    try {
      const text = await file.text();
      const restored = await importEncryptedBackup<PlanInput>(text, importPass);
      if ((status.hasSavedPlan || status.unreadable) && onRequestReplaceImport) {
        setImportPass("");
        onClose();
        onRequestReplaceImport(restored);
        return;
      }
      await onImportPlan(restored);
      setImportPass("");
      setMsg("Encrypted .fire-backup decrypted and restored.");
      onClose();
    } catch {
      setErr("Decryption failed — check passphrase or file. Your current plan was left unchanged.");
    }
  };

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Local Encrypted Vault and Backup">
        <div className="row" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="card-title">Local Encrypted Vault &amp; Backup</h2>
            <p className="card-sub" style={{ marginBottom: 0 }}>
              Zero cloud database, zero server transmission (strict connect-src &apos;none&apos; CSP).
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="alert-ok" style={{ marginTop: 0, marginBottom: 12 }}>
          <strong>Storage Status:</strong> Your plan is encrypted (AES-256-GCM) in your browser's storage on this device{" · "}
          {status.persisted ? "Persistent storage granted" : "Best-effort browser storage (export .fire-backup regularly)"}{" · "}
          {status.passphraseProtected ? "Passphrase lock ON" : "Device-key unlocked (no passphrase set)"}
        </div>

        <div className="alert-warn" style={{ marginTop: 0, marginBottom: 14 }}>
          <strong>Honest Privacy &amp; Eviction Note:</strong> Without a passphrase, anyone with access to your unlocked browser profile can open this plan. Clearing site data or browser storage eviction will erase local plans—keep an encrypted <code>.fire-backup</code> copy.
        </div>

        {msg && <div className="alert-ok" style={{ marginBottom: 12 }}>{msg}</div>}
        {err && <div className="alert-warn" style={{ marginBottom: 12, color: "var(--danger)", borderColor: "var(--danger)" }}>{err}</div>}

        <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>Optional Passphrase Lock</h3>
        {status.passphraseProtected ? (
          <div className="row" style={{ marginBottom: 14 }}>
            <button type="button" className="btn btn-sm" onClick={() => { onLockNow(); onClose(); }}>Lock Vault Now</button>
            <button type="button" className="btn btn-sm" onClick={async () => { await onDisablePassphrase(); setMsg("Passphrase lock disabled."); }}>Remove Passphrase Lock</button>
          </div>
        ) : (
          <div className="row" style={{ marginBottom: 14 }}>
            <input
              type="password"
              placeholder="New passphrase (min 8 chars)"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--bg-elevated)", color: "var(--text-primary)" }}
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={handleEnableLock}>Enable Lock</button>
          </div>
        )}

        <h3 style={{ fontSize: 13, margin: "12px 0 6px" }}>Encrypted .fire-backup Export &amp; Restore</h3>
        <div className="row" style={{ marginBottom: 10 }}>
          <input
            type="password"
            placeholder="Backup passphrase (min 8 chars)"
            value={backupPass}
            onChange={(e) => setBackupPass(e.target.value)}
            style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--bg-elevated)", color: "var(--text-primary)" }}
          />
          <button type="button" className="btn btn-sm" onClick={handleExport}>Export .fire-backup</button>
        </div>
        <div className="row" style={{ marginBottom: 14 }}>
          <input
            ref={restoreInputRef}
            type="password"
            placeholder="Passphrase to decrypt backup"
            data-testid="vault-restore-passphrase"
            value={importPass}
            onChange={(e) => setImportPass(e.target.value)}
            style={{ flex: 1, padding: "7px 10px", borderRadius: 8, border: "1px solid var(--border-default)", background: "var(--bg-elevated)", color: "var(--text-primary)" }}
          />
          <label className="btn btn-sm">
            Import .fire-backup
            <input type="file" accept=".fire-backup,.json" style={{ display: "none" }} onChange={(e) => handleFileImport(e.target.files?.[0] ?? null)} />
          </label>
        </div>

        <div className="row" style={{ paddingTop: 12, borderTop: "1px solid var(--border-subtle)" }}>
          <button type="button" className="btn btn-sm" onClick={() => window.print()}>Print / Save as PDF</button>
          {!confirmWipe ? (
            <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirmWipe(true)}>Wipe All Local Data</button>
          ) : (
            <div style={{ display: "flex", gap: 6 }}>
              <button type="button" className="btn btn-danger btn-sm" onClick={async () => { await onWipeAll(); setConfirmWipe(false); setMsg("All local PostFIRE data wiped and reset to defaults."); }}>Confirm Wipe</button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmWipe(false)}>Cancel</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
