import { useEffect, useRef } from "react";
import type { PlanInput, PlanMetricsSnapshot } from "@fire/engine";
import { RecoveryJournal } from "../storage/journal";
import { shouldPersistPlan } from "./appRoutes";

export interface AutosaveState {
  plan: PlanInput;
  planDirty: boolean;
  intakeComplete: boolean;
  intakeStep: 1 | 2 | 3;
  supported: boolean;
  locked: boolean;
  unreadable: boolean;
  metrics: PlanMetricsSnapshot | null;
  dismissed: string[];
  preserveTaxParamsVersion: boolean;
}

export interface AutosaveVault {
  saveLatestPlan(
    plan: PlanInput,
    metrics?: PlanMetricsSnapshot | null,
    dismissed?: string[],
    options?: { preserveTaxParamsVersion?: boolean },
    recoverySeq?: number
  ): Promise<string | null>;
  saveMetrics?(
    plan: PlanInput,
    metrics?: PlanMetricsSnapshot | null,
    dismissed?: string[],
    options?: { preserveTaxParamsVersion?: boolean }
  ): Promise<string | null>;
  nextRecoverySeq?(): number;
  noteRecoverySeq?(seq: number): void;
  journalBaseline?(): { recoverySeq: number; updatedAt: string | null };
  canUseJournal?(): boolean;
  encryptJournal?(payload: unknown): Promise<import("../storage/crypto").EncryptedEnvelope>;
  decryptJournal?(envelope: import("../storage/crypto").EncryptedEnvelope): Promise<unknown>;
  readStoredRecordInfo?(): Promise<{ recoverySeq: number; updatedAt: string | null; hasRecord: boolean }>;
}

export type SaveIndicator = "idle" | "saving" | "saved" | "error";

type DraftCommit = () => void;
const draftCommits = new Set<{ current: DraftCommit }>();

/** Registers an input whose typed value is committed on blur. */
export function registerDraftCommit(entry: { current: DraftCommit }): () => void {
  draftCommits.add(entry);
  return () => { draftCommits.delete(entry); };
}

export function commitInputDrafts(): void {
  for (const entry of Array.from(draftCommits)) entry.current();
}

/**
 * Starts encrypted saves immediately when a change is committed.
 * The latest snapshot stays available until the vault accepts it.
 */
export class AutosaveController {
  state: AutosaveState | null = null;
  private pending = false;
  private generation = 0;
  private revision = 0;
  private savedFingerprint: string | null = null;



  /** Update metadata without scheduling a write. */
  sync(patch: Partial<AutosaveState>): void {
    this.state = { ...(this.state as AutosaveState), ...patch };
  }

  /** Treat the current state as a baseline (loaded, sample, or untouched new plan). */
  reset(patch: Partial<AutosaveState> = {}): void {
    this.sync(patch);
    this.pending = false;
    this.generation++;
    this.userSaved = false;
    this.savedFingerprint = this.state ? this.fingerprint(this.state) : null;
    if (patch.planDirty === false) this.callbacks.onStatus?.("idle");
  }

  private fingerprint(s: AutosaveState): string {
    return JSON.stringify([s.plan, s.intakeComplete, s.intakeStep, s.dismissed, s.preserveTaxParamsVersion]);
  }

  private canSave(s: AutosaveState | null): s is AutosaveState {
    return Boolean(
      s &&
      shouldPersistPlan({
        planDirty: s.planDirty,
        isSample: Boolean(s.plan.isSample),
        vaultSupported: s.supported,
        vaultLocked: s.locked,
        unreadable: s.unreadable,
      })
    );
  }

  /** Record a change and save it now, unless an identical snapshot was already saved. */
  change(patch: Partial<AutosaveState>): void {
    this.sync(patch);
    const s = this.state;
    if (!this.canSave(s)) {
      // A locked vault must not lose track of an edit; init decides whether saving is allowed.
      const current = this.state;
      if (!current || current.plan.isSample || !current.planDirty || current.unreadable || !current.supported) this.pending = false;
      return;
    }
    if (!this.pending && this.fingerprint(s) === this.savedFingerprint) return;
    this.pending = true;
    this.recordJournal(s);
    this.flush();
  }

  private recordJournal(s: AutosaveState): void {
    const vault = this.getVault();
    if (!vault?.nextRecoverySeq || !this.canSave(s)) return;
    const seq = vault.nextRecoverySeq();
    this.lastJournalSeq = seq;
    vault.noteRecoverySeq?.(seq);
    this.journal.record({
      plan: { ...s.plan, intakeComplete: s.intakeComplete, intakeStep: s.intakeStep },
      metrics: s.metrics,
      dismissed: s.dismissed,
      preserveTaxParamsVersion: s.preserveTaxParamsVersion,
    }, seq);
  }

  flush(metricWrite = false): Promise<string | null> {
    const s = this.state;
    if (!this.pending || !this.canSave(s)) return Promise.resolve(null);
    const vault = this.getVault();
    if (!vault) return Promise.resolve(null);
    this.pending = false;
    this.userSaved = true;
    const revision = ++this.revision;
    const generation = this.generation;
    const fingerprint = this.fingerprint(s);
    this.savedFingerprint = fingerprint;
    this.callbacks.onStatus?.("saving");

    let write: Promise<string | null>;
    try {
      const snapshot = { ...s.plan, intakeComplete: s.intakeComplete, intakeStep: s.intakeStep };
      const options = { preserveTaxParamsVersion: s.preserveTaxParamsVersion };
      if (metricWrite && vault.saveMetrics) {
        write = vault.saveMetrics(snapshot, s.metrics, s.dismissed, options);
      } else {
        write = vault.saveLatestPlan(snapshot, s.metrics, s.dismissed, options, this.lastJournalSeq || undefined);
      }
    } catch {
      write = Promise.reject(new Error("Could not save the plan."));
    }
    return write.then(
      (updatedAt) => {
        if (generation === this.generation) {
          if (updatedAt) {
            this.callbacks.onSaved?.(updatedAt);
            if (!metricWrite && this.lastJournalSeq) this.journal.markDurable(this.lastJournalSeq);
          }
          if (revision === this.revision) {
            if (updatedAt) this.callbacks.onStatus?.("saved");
            else {
              this.savedFingerprint = null;
              this.pending = true;
              this.callbacks.onStatus?.("error");
            }
          }
        }
        return updatedAt;
      },
      () => {
        if (generation === this.generation && revision === this.revision) {
          this.savedFingerprint = null;
          this.pending = true;
          this.callbacks.onStatus?.("error");
        }
        return null;
      }
    );
  }

  /** Store recalculated summary metrics for a plan this session has already saved. */
  private userSaved = false;
  readonly journal: RecoveryJournal;
  private lastJournalSeq = 0;

  constructor(
    private getVault: () => AutosaveVault | null,
    private callbacks: {
      onSaved?: (updatedAt: string) => void;
      onStatus?: (status: SaveIndicator) => void;
    } = {}
  ) {
    this.journal = new RecoveryJournal({
      canUseJournal: () => Boolean(this.getVault()?.canUseJournal?.()),
      encryptJournal: (payload) => {
        const vault = this.getVault();
        if (!vault?.encryptJournal) return Promise.reject(new Error("Journal unavailable"));
        return vault.encryptJournal(payload);
      },
      decryptJournal: (envelope) => {
        const vault = this.getVault();
        if (!vault?.decryptJournal) return Promise.reject(new Error("Journal unavailable"));
        return vault.decryptJournal(envelope);
      },
    });
  }

  updateMetrics(metrics: PlanMetricsSnapshot | null): void {
    this.sync({ metrics });
    if (!this.userSaved || !this.canSave(this.state)) return;
    if (this.pending) return;
    this.pending = true;
    this.flush(true);
  }

  /** Commit any still-focused draft and start writing the latest plan. */
  flushAll(): void {
    commitInputDrafts();
    void this.flush();
  }

  /** Blur saves the value committed by the input, without waiting for another render. */
  handleBlur(): void {
    void this.flush();
  }

  listen(win: Window, doc: Document): () => void {
    const onVisibility = () => {
      if (doc.visibilityState === "hidden") {
        this.flushAll();
        this.journal.flushReady();
      }
    };
    const onExit = () => {
      this.flushAll();
      this.journal.flushReady();
    };
    const onBeforeUnload = (event: Event) => {
      this.flushAll();
      this.journal.flushReady();
      const savePending = this.pending || this.journal.hasPendingEdit();
      if (this.journal.shouldWarnBeforeUnload(savePending)) {
        event.preventDefault();
        (event as BeforeUnloadEvent).returnValue = "";
      }
    };
    const onBlur = () => this.handleBlur();
    doc.addEventListener("visibilitychange", onVisibility);
    win.addEventListener("pagehide", onExit);
    win.addEventListener("beforeunload", onBeforeUnload);
    // Capture: runs before the input's own handler, so also listen during bubbling.
    // The bubbling phase sees state already committed by React's delegated blur handler.
    doc.addEventListener("focusout", onBlur);
    return () => {
      doc.removeEventListener("visibilitychange", onVisibility);
      win.removeEventListener("pagehide", onExit);
      win.removeEventListener("beforeunload", onBeforeUnload);
      doc.removeEventListener("focusout", onBlur);
    };
  }
}

export function useInputDraft(commit: () => void): void {
  const ref = useRef(commit);
  ref.current = commit;
  useEffect(() => registerDraftCommit(ref), []);
}
