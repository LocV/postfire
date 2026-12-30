/** Parse and clamp a year. Used on blur/commit, never while the user is still typing. */
export function clampYear(
  raw: string,
  min: number,
  max: number,
  fallback: number
): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return fallback;
  const n = Number.parseInt(digits, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Optional year: empty stays empty; otherwise clamp into range. */
export function clampOptionalYear(
  raw: string,
  min: number,
  max: number
): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const n = Number.parseInt(digits, 10);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}

/** Keep only digits while typing so partial years like "203" stay visible. */
export function yearDraftFromInput(raw: string): string {
  return raw.replace(/[^\d]/g, "").slice(0, 4);
}
