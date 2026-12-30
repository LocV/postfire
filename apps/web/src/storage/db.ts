import { TAX_PARAMS_VERSION, type PlanInput, type PlanMetricsSnapshot, type SavedPlanEnvelope } from "@fire/engine";
import {
  decryptJson,
  deriveKeyFromPassphrase,
  encryptJson,
  fromBase64,
  generateAesKey,
  PBKDF2_ITERATIONS,
  randomBytes,
  toBase64,
  unwrapDek,
  wrapDek,
  type EncryptedEnvelope,
} from "./crypto";

export const DB_NAME = "firecrew-local-vault-v1";
const STORE_META = "meta";
const STORE_PLANS = "plans";

interface VaultMeta {
  id: "vault";
  passphraseProtected: boolean;
  deviceKek?: CryptoKey;
  passphraseKdf?: { salt: string; iterations: number };
  wrappedDek: { iv: string; wrapped: string };
  updatedAt: string;
}

interface StoredPlanRecord {
  id: "primary";
  envelope: EncryptedEnvelope;
  updatedAt: string;
  recoverySeq?: number;
}

export interface VaultStatus {
  supported: boolean;
  persisted: boolean;
  passphraseProtected: boolean;
  locked: boolean;
  hasSavedPlan: boolean;
  unreadable?: boolean;
  updatedAt: string | null;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(STORE_PLANS)) {
        db.createObjectStore(STORE_PLANS, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idbGet<T>(db: IDBDatabase, store: string, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readonly");
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function idbPut<T>(db: IDBDatabase, store: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, "readwrite");
    tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error("Saving the encrypted plan was aborted."));
  });
}

interface SaveJob {
  plan: PlanInput;
  metrics: PlanMetricsSnapshot | null;
  dismissed: string[];
  options?: { preserveTaxParamsVersion?: boolean };
  coalescible: boolean;
  metricOnly: boolean;
  recoverySeq: number;
  started: boolean;
  startedWrite?: boolean;
  cancelled: boolean;
  resolve: (value: string | null) => void;
  promise: Promise<string | null>;
}

export class LocalEncryptedVault {
  private dek: CryptoKey | null = null;
  private persisted = false;
  private saveConnection: Promise<IDBDatabase> | null = null;

  private writeConnection(): Promise<IDBDatabase> {
    if (!this.saveConnection) {
      const pending = openDb().then((connection) => {
        const drop = () => {
          connection.close();
          if (this.saveConnection === pending) this.saveConnection = null;
        };
        // Never block deletion of the database or an upgrade in another tab.
        connection.onversionchange = drop;
        connection.onclose = () => {
          if (this.saveConnection === pending) this.saveConnection = null;
        };
        return connection;
      });
      pending.catch(() => {
        if (this.saveConnection === pending) this.saveConnection = null;
      });
      this.saveConnection = pending;
    }
    return this.saveConnection;
  }

  private async closeSaveConnection(): Promise<void> {
    const pending = this.saveConnection;
    this.saveConnection = null;
    if (pending) {
      try { (await pending).close(); } catch { /* already closed */ }
    }
  }

  async requestPersistence(): Promise<boolean> {
    try {
      if (navigator.storage && navigator.storage.persist) {
        this.persisted = await navigator.storage.persist();
      }
    } catch {
      this.persisted = false;
    }
    return this.persisted;
  }

  async init(): Promise<{ status: VaultStatus; plan: SavedPlanEnvelope | PlanInput | null }> {
    const result = await this.loadVault();
    this.prepareSaveConnection();
    return result;
  }

  private prepareSaveConnection(): void {
    if (typeof indexedDB !== "undefined" && this.dek) {
      this.writeConnection().catch(() => undefined);
    }
  }

  private async loadVault(): Promise<{ status: VaultStatus; plan: SavedPlanEnvelope | PlanInput | null }> {
    if (typeof indexedDB === "undefined") {
      return {
        status: {
          supported: false,
          persisted: false,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: false,
          unreadable: false,
          updatedAt: null,
        },
        plan: null,
      };
    }
    await this.requestPersistence();
    const db = await openDb();
    let meta = await idbGet<VaultMeta>(db, STORE_META, "vault");
    const rec = await idbGet<StoredPlanRecord>(db, STORE_PLANS, "primary");

    if (!meta) {
      if (rec) {
        // A plan record exists but its wrapping metadata is missing — never treat as "no plan"
        db.close();
        return {
          status: {
            supported: true,
            persisted: this.persisted,
            passphraseProtected: false,
            locked: false,
            hasSavedPlan: true,
            unreadable: true,
            updatedAt: rec.updatedAt ?? null,
          },
          plan: null,
        };
      }
      const deviceKek = await generateAesKey(false);
      const dek = await generateAesKey(true);
      const wrappedDek = await wrapDek(dek, deviceKek);
      meta = {
        id: "vault",
        passphraseProtected: false,
        deviceKek,
        wrappedDek,
        updatedAt: new Date().toISOString(),
      };
      await idbPut(db, STORE_META, meta);
      this.dek = dek;
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: false,
          unreadable: false,
          updatedAt: null,
        },
        plan: null,
      };
    }

    if (meta.passphraseProtected) {
      this.dek = null;
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: true,
          locked: true,
          hasSavedPlan: Boolean(rec),
          unreadable: false,
          updatedAt: rec?.updatedAt ?? null,
        },
        plan: null,
      };
    }

    if (!meta.deviceKek) {
      db.close();
      if (rec) {
        return {
          status: {
            supported: true,
            persisted: this.persisted,
            passphraseProtected: false,
            locked: false,
            hasSavedPlan: true,
            unreadable: true,
            updatedAt: rec.updatedAt ?? null,
          },
          plan: null,
        };
      }
      throw new Error("Local device key missing.");
    }

    try {
      this.dek = await unwrapDek(meta.wrappedDek, meta.deviceKek, true);
    } catch {
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: Boolean(rec),
          unreadable: Boolean(rec),
          updatedAt: rec?.updatedAt ?? null,
        },
        plan: null,
      };
    }

    if (!rec) {
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: false,
          unreadable: false,
          updatedAt: null,
        },
        plan: null,
      };
    }

    try {
      const plan = await decryptJson<SavedPlanEnvelope | PlanInput>(rec.envelope, this.dek);
      if (!plan || typeof plan !== "object") {
        throw new Error("Stored plan payload is not an object.");
      }
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: true,
          unreadable: false,
          updatedAt: rec.updatedAt ?? null,
        },
        plan,
      };
    } catch {
      db.close();
      return {
        status: {
          supported: true,
          persisted: this.persisted,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: true,
          unreadable: true,
          updatedAt: rec.updatedAt ?? null,
        },
        plan: null,
      };
    }
  }

  /** Reads and decrypts the currently stored "primary" plan record from IndexedDB without touching in-memory state. */
  async readStoredPlan(): Promise<SavedPlanEnvelope | PlanInput | null> {
    if (typeof indexedDB === "undefined" || !this.dek) return null;
    const db = await openDb();
    const rec = await idbGet<StoredPlanRecord>(db, STORE_PLANS, "primary");
    db.close();
    if (!rec) return null;
    return decryptJson<SavedPlanEnvelope | PlanInput>(rec.envelope, this.dek);
  }

  /** Ensures a device-key DEK is ready before overwriting an unreadable/corrupt vault after explicit user confirmation. */
  async ensureWritableKey(): Promise<void> {
    if (this.dek || typeof indexedDB === "undefined") return;
    const db = await openDb();
    const deviceKek = await generateAesKey(false);
    const dek = await generateAesKey(true);
    const wrappedDek = await wrapDek(dek, deviceKek);
    const meta: VaultMeta = {
      id: "vault",
      passphraseProtected: false,
      deviceKek,
      wrappedDek,
      updatedAt: new Date().toISOString(),
    };
    await idbPut(db, STORE_META, meta);
    this.dek = dek;
    db.close();
  }

  private recoverySeq = 0;
  private storedRecoverySeq = 0;
  private storedUpdatedAt: string | null = null;

  canUseJournal(): boolean {
    return Boolean(this.dek);
  }

  journalBaseline(): { recoverySeq: number; updatedAt: string | null } {
    return { recoverySeq: this.storedRecoverySeq, updatedAt: this.storedUpdatedAt };
  }

  noteRecoverySeq(seq: number): void {
    if (Number.isFinite(seq) && seq > this.recoverySeq) this.recoverySeq = seq;
  }

  nextRecoverySeq(): number {
    this.recoverySeq += 1;
    return this.recoverySeq;
  }

  async encryptJournal(payload: unknown): Promise<EncryptedEnvelope> {
    if (!this.dek) throw new Error("Vault key is not available.");
    return encryptJson(payload, this.dek);
  }

  async decryptJournal(envelope: EncryptedEnvelope): Promise<unknown> {
    if (!this.dek) throw new Error("Vault key is not available.");
    return decryptJson(envelope, this.dek);
  }

  async readStoredRecordInfo(): Promise<{ recoverySeq: number; updatedAt: string | null; hasRecord: boolean }> {
    if (typeof indexedDB === "undefined") return { recoverySeq: 0, updatedAt: null, hasRecord: false };
    const db = await openDb();
    const rec = await idbGet<StoredPlanRecord>(db, STORE_PLANS, "primary");
    db.close();
    if (!rec) return { recoverySeq: 0, updatedAt: null, hasRecord: false };
    this.storedRecoverySeq = typeof rec.recoverySeq === "number" ? rec.recoverySeq : 0;
    this.storedUpdatedAt = rec.updatedAt ?? null;
    this.noteRecoverySeq(this.storedRecoverySeq);
    return { recoverySeq: this.storedRecoverySeq, updatedAt: this.storedUpdatedAt, hasRecord: true };
  }

  private saveQueue: Promise<unknown> = Promise.resolve();
  private activeSaves = 0;
  private queuedAutosave: SaveJob | null = null;
  private activeJob: SaveJob | null = null;

  savePlan(
    plan: PlanInput,
    lastComputedMetrics: PlanMetricsSnapshot | null = null,
    dismissedNoticeVersions: string[] = [],
    options?: { preserveTaxParamsVersion?: boolean },
    recoverySeq?: number
  ): Promise<string | null> {
    return this.enqueueSave(plan, lastComputedMetrics, dismissedNoticeVersions, options, false, false, recoverySeq);
  }

  /** Starts immediately when idle; otherwise replaces the queued autosave with the newest plan. */
  saveLatestPlan(
    plan: PlanInput,
    lastComputedMetrics: PlanMetricsSnapshot | null = null,
    dismissedNoticeVersions: string[] = [],
    options?: { preserveTaxParamsVersion?: boolean },
    recoverySeq?: number
  ): Promise<string | null> {
    return this.enqueueSave(plan, lastComputedMetrics, dismissedNoticeVersions, options, true, false, recoverySeq);
  }

  /** Metric-only write. Never delays a queued user edit, and is dropped if a user edit is waiting. */
  saveMetrics(
    plan: PlanInput,
    lastComputedMetrics: PlanMetricsSnapshot | null = null,
    dismissedNoticeVersions: string[] = [],
    options?: { preserveTaxParamsVersion?: boolean }
  ): Promise<string | null> {
    return this.enqueueSave(plan, lastComputedMetrics, dismissedNoticeVersions, options, true, true);
  }

  /** Discards autosaves that have not yet reached IndexedDB, before wiping or restoring. */
  cancelPendingAutosaves(): void {
    if (this.queuedAutosave) {
      this.queuedAutosave.cancelled = true;
      this.queuedAutosave = null;
    }
  }

  private enqueueSave(
    plan: PlanInput,
    metrics: PlanMetricsSnapshot | null,
    dismissed: string[],
    options: { preserveTaxParamsVersion?: boolean } | undefined,
    coalescible: boolean,
    metricOnly: boolean,
    recoverySeqOverride?: number
  ): Promise<string | null> {
    if (metricOnly && (this.queuedAutosave || (this.activeJob && !this.activeJob.metricOnly))) {
      return Promise.resolve(null);
    }
    if (!metricOnly && this.queuedAutosave?.metricOnly) {
      this.queuedAutosave.cancelled = true;
      this.queuedAutosave.resolve(null);
      this.queuedAutosave = null;
    }
    if (!metricOnly && this.activeJob?.metricOnly && !this.activeJob.startedWrite) {
      this.activeJob.cancelled = true;
    }
    if (coalescible && this.queuedAutosave && this.queuedAutosave.metricOnly === metricOnly) {
      const recoverySeq = recoverySeqOverride ?? (metricOnly ? this.queuedAutosave.recoverySeq : this.nextRecoverySeq());
      this.noteRecoverySeq(recoverySeq);
      Object.assign(this.queuedAutosave, { plan, metrics, dismissed, options, recoverySeq });
      return this.queuedAutosave.promise;
    }
    // A direct write (such as restoring a backup) is an ordering barrier.
    this.queuedAutosave = null;

    let resolve!: (value: string | null) => void;
    let reject!: (reason: unknown) => void;
    const promise = new Promise<string | null>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const recoverySeq = recoverySeqOverride ?? (metricOnly ? this.recoverySeq : this.nextRecoverySeq());
    this.noteRecoverySeq(recoverySeq);
    const job: SaveJob = {
      plan, metrics, dismissed, options, coalescible, metricOnly, recoverySeq,
      started: false, cancelled: false, resolve, promise,
    };
    if (coalescible) this.queuedAutosave = job;

    const run = async () => {
      job.started = true;
      if (this.queuedAutosave === job) this.queuedAutosave = null;
      this.activeJob = job;
      try {
        const result = job.cancelled
          ? null
          : await this.writePlan(job.plan, job.metrics, job.dismissed, job.options, job);
        resolve(result);
      } catch (error) {
        reject(error);
      } finally {
        this.activeSaves--;
        if (this.activeJob === job) this.activeJob = null;
      }
    };

    const idle = this.activeSaves === 0;
    this.activeSaves++;
    // Start encryption in the same turn as the commit when nothing else is writing.
    const next = idle ? run() : this.saveQueue.catch(() => undefined).then(run);
    this.saveQueue = next;
    return promise;
  }

  private async writePlan(
    plan: PlanInput,
    lastComputedMetrics: PlanMetricsSnapshot | null = null,
    dismissedNoticeVersions: string[] = [],
    options?: { preserveTaxParamsVersion?: boolean },
    job?: SaveJob
  ): Promise<string | null> {
    if (typeof indexedDB === "undefined" || !this.dek) return null;
    const key = this.dek;
    const connection = this.writeConnection();
    // Avoid an unhandled rejection if encryption fails first.
    connection.catch(() => undefined);
    const updatedAt = new Date().toISOString();
    const stampedVersion =
      options?.preserveTaxParamsVersion && plan.taxParamsVersion
        ? plan.taxParamsVersion
        : TAX_PARAMS_VERSION;
    const payload: SavedPlanEnvelope = {
      schemaVersion: 2,
      taxParamsVersion: stampedVersion,
      savedAt: updatedAt,
      plan: { ...plan, taxParamsVersion: stampedVersion },
      lastComputedMetrics,
      dismissedNoticeVersions: Array.from(
        new Set([
          ...dismissedNoticeVersions,
          ...(plan.acknowledgedTaxParamsVersion ? [plan.acknowledgedTaxParamsVersion] : []),
        ])
      ),
    };
    const active = this.activeJob;
    const envelope = await encryptJson(payload, key);
    const db = await connection;
    if (job) job.startedWrite = true;
    if (active?.cancelled || job?.cancelled) return null;
    try {
      const recoverySeq = job?.recoverySeq ?? this.recoverySeq;
      await idbPut<StoredPlanRecord>(db, STORE_PLANS, { id: "primary", envelope, updatedAt, recoverySeq });
      this.storedRecoverySeq = recoverySeq;
      this.storedUpdatedAt = updatedAt;
    } catch (error) {
      // Reopen once if the browser closed the cached connection.
      if (error instanceof DOMException && error.name === "InvalidStateError") {
        await this.closeSaveConnection();
        const fresh = await this.writeConnection();
        const recoverySeq = job?.recoverySeq ?? this.recoverySeq;
        await idbPut<StoredPlanRecord>(fresh, STORE_PLANS, { id: "primary", envelope, updatedAt, recoverySeq });
        this.storedRecoverySeq = recoverySeq;
        this.storedUpdatedAt = updatedAt;
      } else {
        throw error;
      }
    }
    return updatedAt;
  }

  async enablePassphraseLock(passphrase: string): Promise<void> {
    if (!this.dek) throw new Error("Vault is locked.");
    const salt = randomBytes(16);
    const kek = await deriveKeyFromPassphrase(passphrase, salt, PBKDF2_ITERATIONS);
    const wrappedDek = await wrapDek(this.dek, kek);
    const db = await openDb();
    const meta: VaultMeta = {
      id: "vault",
      passphraseProtected: true,
      passphraseKdf: { salt: toBase64(salt), iterations: PBKDF2_ITERATIONS },
      wrappedDek,
      updatedAt: new Date().toISOString(),
    };
    await idbPut(db, STORE_META, meta);
    db.close();
  }

  async disablePassphraseLock(): Promise<void> {
    if (!this.dek) throw new Error("Unlock vault before disabling passphrase.");
    const deviceKek = await generateAesKey(false);
    const wrappedDek = await wrapDek(this.dek, deviceKek);
    const db = await openDb();
    const meta: VaultMeta = {
      id: "vault",
      passphraseProtected: false,
      deviceKek,
      wrappedDek,
      updatedAt: new Date().toISOString(),
    };
    await idbPut(db, STORE_META, meta);
    db.close();
  }

  async unlock(passphrase: string): Promise<{ plan: SavedPlanEnvelope | PlanInput | null; hasSavedPlan: boolean; unreadable: boolean }> {
    const db = await openDb();
    const meta = await idbGet<VaultMeta>(db, STORE_META, "vault");
    const rec = await idbGet<StoredPlanRecord>(db, STORE_PLANS, "primary");
    db.close();
    if (!meta || !meta.passphraseProtected || !meta.passphraseKdf) {
      throw new Error("Vault is not passphrase-locked.");
    }
    const kek = await deriveKeyFromPassphrase(
      passphrase,
      fromBase64(meta.passphraseKdf.salt),
      meta.passphraseKdf.iterations
    );
    // Throws on incorrect passphrase
    const dek = await unwrapDek(meta.wrappedDek, kek, true);
    this.dek = dek;
    this.prepareSaveConnection();
    if (!rec) {
      return { plan: null, hasSavedPlan: false, unreadable: false };
    }
    try {
      const plan = await decryptJson<SavedPlanEnvelope | PlanInput>(rec.envelope, dek);
      if (!plan || typeof plan !== "object") throw new Error("Corrupt plan record");
      return { plan, hasSavedPlan: true, unreadable: false };
    } catch {
      return { plan: null, hasSavedPlan: true, unreadable: true };
    }
  }

  async flushWrites(): Promise<void> {
    await this.saveQueue.catch(() => undefined);
  }

  lock(): void {
    this.dek = null;
  }

  async wipeAll(): Promise<void> {
    this.cancelPendingAutosaves();
    try { localStorage.removeItem("postfire-journal-v1"); } catch { /* ignore */ }
    if (this.activeJob?.coalescible) this.activeJob.cancelled = true;
    await this.saveQueue.catch(() => undefined);
    await this.closeSaveConnection();
    this.dek = null;
    if (typeof indexedDB === "undefined") return;
    await new Promise<void>((resolve, reject) => {
      const req = indexedDB.deleteDatabase(DB_NAME);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
      req.onblocked = () => resolve();
    });
  }
}
