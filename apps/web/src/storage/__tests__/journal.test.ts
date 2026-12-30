import { afterEach, describe, expect, it } from "vitest";
import { generateAesKey, encryptJson, decryptJson } from "../../storage/crypto";
import {
  JOURNAL_KEY,
  RecoveryJournal,
  journalIsNewer,
  type JournalPayload,
} from "../../storage/journal";
import { migratePlan, newUserPlan, computeModel, sampleState } from "@fire/engine";

class MemoryStorage {
  data = new Map<string, string>();
  getItem(key: string) { return this.data.has(key) ? this.data.get(key)! : null; }
  setItem(key: string, value: string) { this.data.set(key, String(value)); }
  removeItem(key: string) { this.data.delete(key); }
}

const store = new MemoryStorage();
(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = store;

afterEach(() => store.data.clear());

async function journalWithKey() {
  const key = await generateAesKey(false);
  return new RecoveryJournal({
    canUseJournal: () => true,
    encryptJournal: (payload) => encryptJson(payload, key),
    decryptJournal: (envelope) => decryptJson(envelope, key),
  });
}

const plan = () => ({ ...sampleState(new Date(2026, 0, 1)), birthYearA: 1971, isSample: false });

describe("encrypted recovery journal", () => {
  it("restores a newer journal and ignores an older one", async () => {
    const journal = await journalWithKey();
    const newer: JournalPayload = {
      kind: "postfire-recovery-journal", v: 1, seq: 4, savedAt: Date.parse("2026-12-29T20:00:00Z"),
      plan: plan(), metrics: null, dismissed: [], preserveTaxParamsVersion: false,
    };
    expect(journalIsNewer(newer, { recoverySeq: 3, updatedAt: "2026-12-29T19:00:00.000Z" })).toBe(true);
    expect(journalIsNewer({ ...newer, seq: 2 }, { recoverySeq: 3, updatedAt: "2026-12-29T19:00:00.000Z" })).toBe(false);
    expect(journalIsNewer(newer, null)).toBe(true);
    journal.record({ plan: plan(), metrics: null, dismissed: [], preserveTaxParamsVersion: false }, 4);
    await new Promise((r) => setTimeout(r, 20));
    const loaded = await journal.readValid();
    expect(loaded?.seq).toBe(4);
    expect(loaded?.plan.birthYearA).toBe(1971);
  });

  it("ignores a tampered journal", async () => {
    const journal = await journalWithKey();
    journal.record({ plan: plan(), metrics: null, dismissed: [], preserveTaxParamsVersion: false }, 1);
    await new Promise((r) => setTimeout(r, 20));
    const raw = store.getItem(JOURNAL_KEY)!;
    const parsed = JSON.parse(raw);
    parsed.ct = (parsed.ct[0] === "A" ? "B" : "A") + parsed.ct.slice(1);
    store.setItem(JOURNAL_KEY, JSON.stringify(parsed));
    expect(await journal.readValid()).toBeNull();
    store.setItem(JOURNAL_KEY, "{not json");
    expect(await journal.readValid()).toBeNull();
  });

  it("stores only ciphertext in localStorage", async () => {
    const journal = await journalWithKey();
    const secret = plan();
    secret.birthYearA = 1971;
    secret.homeState = "Oregon";
    journal.record({ plan: secret, metrics: null, dismissed: [], preserveTaxParamsVersion: false }, 1);
    await new Promise((r) => setTimeout(r, 20));
    const raw = store.getItem(JOURNAL_KEY)!;
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("1971");
    expect(raw).not.toContain("Oregon");
    expect(raw).not.toContain("birthYearA");
    expect(raw).not.toContain("homeState");
    const parsed = JSON.parse(raw);
    expect(Object.keys(parsed).sort()).toEqual(["alg", "ct", "iv", "v"]);
  });
});

describe("filing status follows household on load", () => {
  it("changes an imported Single plan that says married filing jointly to Single", () => {
    const imported = {
      ...newUserPlan(new Date(2026, 0, 1)),
      household: "single" as const,
      filingStatus: "Married filing jointly" as const,
      birthYearA: 1965,
      retireAgeA: 62,
      ssEnabled: false,
      homeState: "Washington",
      personalSpending: 60000,
      preTaxA: 500000,
    };
    const loaded = migratePlan(imported).plan;
    expect(loaded.household).toBe("single");
    expect(loaded.filingStatus).toBe("Single");
    const model = computeModel(loaded);
    expect(model.activeRun.schedule.length).toBeGreaterThan(0);
  });

  it("keeps head of household", () => {
    for (const filingStatus of ["Head of household"] as const) {
      const loaded = migratePlan({
        ...sampleState(new Date(2026, 0, 1)),
        isSample: false,
        household: "single",
        filingStatus,
      }).plan;
      expect(loaded.filingStatus).toBe(filingStatus);
    }
  });
});
