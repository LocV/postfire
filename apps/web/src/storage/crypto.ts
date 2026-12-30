export interface EncryptedEnvelope {
  v: 1;
  alg: "AES-256-GCM";
  iv: string;
  ct: string;
}

export interface FireBackupFile {
  format: "fire-backup";
  version: 1;
  createdAt: string;
  kdf: {
    alg: "PBKDF2-SHA256";
    iterations: number;
    salt: string;
  };
  envelope: EncryptedEnvelope;
}

export const PBKDF2_ITERATIONS = 310_000;

function getSubtle(): SubtleCrypto {
  const c = globalThis.crypto;
  if (!c || !c.subtle) throw new Error("Web Crypto API unavailable");
  return c.subtle;
}

export function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function randomBytes(len: number): Uint8Array<ArrayBuffer> {
  const buf = new Uint8Array(new ArrayBuffer(len));
  globalThis.crypto.getRandomValues(buf);
  return buf;
}

export async function generateAesKey(extractable = false): Promise<CryptoKey> {
  return getSubtle().generateKey({ name: "AES-GCM", length: 256 }, extractable, [
    "encrypt",
    "decrypt",
    "wrapKey",
    "unwrapKey",
  ]);
}

export async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
  iterations = PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!passphrase || passphrase.length < 8) {
    throw new Error("Passphrase must be at least 8 characters.");
  }
  const enc = new TextEncoder();
  const baseKey = await getSubtle().importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return getSubtle().deriveKey(
    { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt", "wrapKey", "unwrapKey"]
  );
}

export async function encryptJson<T>(data: T, key: CryptoKey): Promise<EncryptedEnvelope> {
  const iv = randomBytes(12);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ctBuf = await getSubtle().encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return {
    v: 1,
    alg: "AES-256-GCM",
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(ctBuf)),
  };
}

export async function decryptJson<T>(env: EncryptedEnvelope, key: CryptoKey): Promise<T> {
  if (env.v !== 1 || env.alg !== "AES-256-GCM") {
    throw new Error("Unsupported encrypted envelope format.");
  }
  const iv = fromBase64(env.iv);
  const ct = fromBase64(env.ct);
  const ptBuf = await getSubtle().decrypt({ name: "AES-GCM", iv }, key, ct);
  const text = new TextDecoder().decode(ptBuf);
  return JSON.parse(text) as T;
}

export async function wrapDek(dek: CryptoKey, kek: CryptoKey): Promise<{ iv: string; wrapped: string }> {
  const iv = randomBytes(12);
  const wrappedBuf = await getSubtle().wrapKey("raw", dek, kek, { name: "AES-GCM", iv });
  return { iv: toBase64(iv), wrapped: toBase64(new Uint8Array(wrappedBuf)) };
}

export async function unwrapDek(
  wrapped: { iv: string; wrapped: string },
  kek: CryptoKey,
  extractable = true
): Promise<CryptoKey> {
  return getSubtle().unwrapKey(
    "raw",
    fromBase64(wrapped.wrapped),
    kek,
    { name: "AES-GCM", iv: fromBase64(wrapped.iv) },
    { name: "AES-GCM", length: 256 },
    extractable,
    ["encrypt", "decrypt"]
  );
}

export async function exportEncryptedBackup<T>(
  data: T,
  passphrase: string,
  iterations = PBKDF2_ITERATIONS
): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKeyFromPassphrase(passphrase, salt, iterations);
  const envelope = await encryptJson(data, key);
  const payload: FireBackupFile = {
    format: "fire-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    kdf: {
      alg: "PBKDF2-SHA256",
      iterations,
      salt: toBase64(salt),
    },
    envelope,
  };
  return JSON.stringify(payload, null, 2);
}

export async function importEncryptedBackup<T>(rawJson: string, passphrase: string): Promise<T> {
  const parsed = JSON.parse(rawJson) as Partial<FireBackupFile>;
  if (parsed.format !== "fire-backup" || parsed.version !== 1 || !parsed.kdf || !parsed.envelope) {
    throw new Error("Invalid .fire-backup file format.");
  }
  const salt = fromBase64(parsed.kdf.salt);
  const key = await deriveKeyFromPassphrase(passphrase, salt, parsed.kdf.iterations);
  return decryptJson<T>(parsed.envelope, key);
}
