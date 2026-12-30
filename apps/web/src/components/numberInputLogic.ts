export const RETIREMENT_AGE_MIN = 18;
export const RETIREMENT_AGE_MAX = 100;

export function validateInteger(
  raw: string,
  min: number,
  max: number,
  kind: "age" | "number" = "number"
): { value: number | null; error: string | null } {
  const text = raw.trim();
  const n = /^\d+$/.test(text) ? Number(text) : NaN;
  if (Number.isSafeInteger(n) && n >= min && n <= max) {
    return { value: n, error: null };
  }
  return {
    value: null,
    error:
      kind === "age"
        ? "Enter an age from " + min + " to " + max + " as a whole number."
        : "Enter a whole number from " + min + " to " + max + ".",
  };
}

export function isValidRetirementAge(value: number): boolean {
  return Number.isInteger(value) && value >= RETIREMENT_AGE_MIN && value <= RETIREMENT_AGE_MAX;
}
