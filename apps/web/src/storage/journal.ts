import type { PlanInput, PlanMetricsSnapshot } from "@fire/engine";
import type { EncryptedEnvelope } from "./crypto";

export const JOURNAL_KEY = "postfire-journal-v1";

export interface JournalPayload {
  kind: "postfire-recovery-journal";
  v: 1;
  seq: number;
  savedAt: number;
  plan: PlanInput;
  metrics: PlanMetricsSnapshot | null;
  dismissed: string[];
  preserveTaxParamsVersion: boolean;
}

export interface JournalRecordInfo {
  recoverySeq?: number;
  updatedAt?: string | null;
}

export interface JournalCrypto {
  canUseJournal(): boolean;
  encryptJournal(payload: JournalPayload): Promise<EncryptedEnvelope>;
  decryptJournal(envelope: EncryptedEnvelope): Promise<unknown>;
}

function storage(): Storage | null {
  try {
    if (typeof localStorage === "undefined") return null;
    return localStorage;
  } catch {
    return null;
  }
}

export function isJournalEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== "object") return false;
  const env = value as Record<string, unknown>;
  return env.v === 1 && env.alg === "AES-256-GCM" && typeof env.iv === "string" && typeof env.ct === "string";
}

export function isJournalPayload(value: unknown): value is JournalPayload {
  if (!value || typeof value !== "object") return false;
  const p = value as Record<string, unknown>;
  return (
    p.kind === "postfire-recovery-journal" &&
    p.v === 1 &&
    typeof p.seq === "number" &&
    Number.isFinite(p.seq) &&
    typeof p.savedAt === "number" &&
    Number.isFinite(p.savedAt) &&
    !!p.plan &&
    typeof p.plan === "object"
  );
}

/** True when the journal is a valid, newer copy than the main record. */
export function journalIsNewer(journal: JournalPayload, record: JournalRecordInfo | null): boolean {
  if (!record) return true;
  const recordSeq = typeof record.recoverySeq === "number" && Number.isFinite(record.recoverySeq)
    ? record.recoverySeq
    : 0;
  if (journal.seq > recordSeq) {
    if (recordSeq === 0 && record.updatedAt) {
      const mainTime = Date.parse(record.updatedAt);
      if (Number.isFinite(mainTime) && journal.savedAt < mainTime) return false;
    }
    return true;
  }
  return false;
}

/**
 * Encrypted recovery journal. The latest plan is encrypted immediately, and the
 * ciphertext is written to localStorage as soon as encryption finishes.
 * Plaintext plan data is never written to localStorage.
 */
export class RecoveryJournal {
  private seqCounter = 0;
  private requestedSeq = 0;
  private readySeq = 0;
  private readyText: string | null = null;
  private durableSeq = 0;
  private writeFailed = false;
  private enabled = true;

  constructor(private crypto: JournalCrypto) {}

  observeSeq(seq: number): void {
    if (Number.isFinite(seq) && seq > this.seqCounter) this.seqCounter = seq;
  }

  currentSeq(): number {
    return this.seqCounter;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  record(input: Omit<JournalPayload, "kind" | "v" | "seq" | "savedAt">, seq: number): number | null {
    if (!this.enabled || !this.crypto.canUseJournal()) return null;
    this.observeSeq(seq);
    this.requestedSeq = seq;
    this.writeFailed = false;
    const payload: JournalPayload = {
      kind: "postfire-recovery-journal",
      v: 1,
      seq,
      savedAt: Date.now(),
      ...input,
    };
    void this.crypto.encryptJournal(payload).then(
      (envelope) => {
        if (seq < this.readySeq || seq < this.requestedSeq) return;
        const text = JSON.stringify({
          v: envelope.v,
          alg: envelope.alg,
          iv: envelope.iv,
          ct: envelope.ct,
        });
        this.readySeq = seq;
        this.readyText = text;
        this.writeReady();
      },
      () => {
        if (seq === this.requestedSeq) this.writeFailed = true;
      }
    );
    return seq;
  }

  /** Synchronously rewrite the latest ready ciphertext. */
  flushReady(): void {
    if (!this.enabled || !this.crypto.canUseJournal()) return;
    this.writeReady();
  }

  private writeReady(): void {
    if (!this.readyText) return;
    const store = storage();
    if (!store) {
      this.writeFailed = true;
      return;
    }
    try {
      store.setItem(JOURNAL_KEY, this.readyText);
      this.writeFailed = false;
    } catch {
      this.writeFailed = true;
    }
  }

  markDurable(seq: number): void {
    if (seq > this.durableSeq) this.durableSeq = seq;
    if (this.durableSeq >= this.requestedSeq && this.durableSeq >= this.readySeq) {
      this.clearStored();
    }
  }

  /** Latest requested edit is already stored as ciphertext. */
  holdsLatest(): boolean {
    if (this.requestedSeq === 0) return true;
    if (this.durableSeq >= this.requestedSeq) return true;
    return !this.writeFailed && this.readySeq >= this.requestedSeq && this.storedMatchesReady();
  }

  private storedMatchesReady(): boolean {
    if (!this.readyText) return false;
    const store = storage();
    if (!store) return false;
    try {
      return store.getItem(JOURNAL_KEY) === this.readyText;
    } catch {
      return false;
    }
  }

  hasPendingEdit(): boolean {
    return this.requestedSeq > this.durableSeq;
  }

  shouldWarnBeforeUnload(savePending: boolean): boolean {
    if (!savePending && !this.hasPendingEdit()) return false;
    return !this.holdsLatest();
  }

  clearStored(): void {
    const store = storage();
    if (!store) return;
    try {
      store.removeItem(JOURNAL_KEY);
    } catch {
      /* ignore */
    }
  }

  clear(): void {
    this.clearStored();
    this.requestedSeq = 0;
    this.readySeq = 0;
    this.readyText = null;
    this.durableSeq = 0;
    this.writeFailed = false;
  }

  readStored(): EncryptedEnvelope | null {
    const store = storage();
    if (!store) return null;
    try {
      const raw = store.getItem(JOURNAL_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as unknown;
      return isJournalEnvelope(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  async readValid(): Promise<JournalPayload | null> {
    if (!this.crypto.canUseJournal()) return null;
    const envelope = this.readStored();
    if (!envelope) {
      // Corrupt JSON or unexpected shape: ignore and remove it.
      const store = storage();
      try {
        if (store?.getItem(JOURNAL_KEY)) store.removeItem(JOURNAL_KEY);
      } catch {
        /* ignore */
      }
      return null;
    }
    try {
      const payload = await this.crypto.decryptJournal(envelope);
      if (!isJournalPayload(payload)) {
        this.clearStored();
        return null;
      }
      this.observeSeq(payload.seq);
      return payload;
    } catch {
      this.clearStored();
      return null;
    }
  }
}
