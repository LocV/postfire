import { describe, expect, it } from "vitest";
import { defaultState } from "@fire/engine";
import {
  decryptJson,
  deriveKeyFromPassphrase,
  encryptJson,
  exportEncryptedBackup,
  generateAesKey,
  importEncryptedBackup,
  randomBytes,
  unwrapDek,
  wrapDek,
} from "../crypto";

describe("Local-only AES-256-GCM Envelope Encryption & .fire-backup", () => {
  it("encrypts and decrypts PlanInput JSON via AES-256-GCM envelope with wrapped DEK", async () => {
    const plan = defaultState();
    const kek = await generateAesKey(false);
    const dek = await generateAesKey(true);
    const wrapped = await wrapDek(dek, kek);
    const env = await encryptJson(plan, dek);

    expect(env.alg).toBe("AES-256-GCM");
    expect(env.ct).not.toContain("Washington");
    expect(env.ct).not.toContain("1680000");

    const unwrappedDek = await unwrapDek(wrapped, kek, true);
    const restored = await decryptJson<typeof plan>(env, unwrappedDek);
    expect(restored).toEqual(plan);
  });

  it("exports and imports encrypted .fire-backup v1 with PBKDF2-SHA256", async () => {
    const plan = { ...defaultState(), preTaxA: 3450000, beneficiaryCount: 3 };
    const backupText = await exportEncryptedBackup(plan, "correct-horse-battery-staple", 10_000);
    expect(backupText).toContain("fire-backup");
    expect(backupText).not.toContain("3450000");

    const imported = await importEncryptedBackup<typeof plan>(backupText, "correct-horse-battery-staple");
    expect(imported).toEqual(plan);
  });

  it("rejects wrong passphrase and tampered ciphertext (GCM authentication)", async () => {
    const plan = defaultState();
    const backupText = await exportEncryptedBackup(plan, "my-strong-passphrase-1", 10_000);
    await expect(importEncryptedBackup(backupText, "wrong-passphrase-999")).rejects.toThrow();

    const parsed = JSON.parse(backupText);
    // Always change the ciphertext; the original first character can already be "A".
    parsed.envelope.ct = (parsed.envelope.ct[0] === "A" ? "B" : "A") + parsed.envelope.ct.slice(1);
    await expect(importEncryptedBackup(JSON.stringify(parsed), "my-strong-passphrase-1")).rejects.toThrow();
  });

  it("enforces minimum 8-character passphrase length", async () => {
    await expect(deriveKeyFromPassphrase("short", randomBytes(16), 10_000)).rejects.toThrow(/8 characters/);
  });
});
