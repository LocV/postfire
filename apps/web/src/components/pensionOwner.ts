import type { PensionStream, PersonOwner, PlanInput } from "@fire/engine";

/** Shared default for pension creation, owner switching, and retirement age changes. */
export function defaultPensionStartAge(retireAge: number): number {
  return Math.max(40, Math.min(80, retireAge || 65));
}

/** Change the pension owner, updating the start age only if it is still a default. */
export function changePensionOwner(
  pension: PensionStream,
  owner: PersonOwner,
  retireAgeA: number,
  retireAgeB: number
): PensionStream {
  if (owner === pension.owner) return pension;
  const previousDefault = pension.owner === "B" ? retireAgeB : retireAgeA;
  const clampedPreviousDefault = defaultPensionStartAge(previousDefault);
  const isDefault =
    pension.startAgeTouched === false ||
    (pension.startAgeTouched === undefined &&
      pension.id !== "pension-migrated-1" &&
      (pension.startAge === previousDefault || pension.startAge === clampedPreviousDefault));
  if (!isDefault) return { ...pension, owner, startAgeTouched: true };
  return {
    ...pension,
    owner,
    startAge: defaultPensionStartAge(owner === "B" ? retireAgeB : retireAgeA),
    startAgeTouched: false,
  };
}

/** Apply a plan update and move untouched pensions to their owner's new retirement default. */
export function applyPlanPatch(prev: PlanInput, patch: Partial<PlanInput>): PlanInput {
  const next: PlanInput = { ...prev, ...patch };
  const changedA = next.retireAgeA !== prev.retireAgeA;
  const changedB = next.retireAgeB !== prev.retireAgeB;
  if ((!changedA && !changedB) || !next.pensions || next.pensions.length === 0) return next;

  let changed = false;
  const pensions = next.pensions.map((pension) => {
    if (pension.startAgeTouched !== false) return pension;
    const ownerChanged = pension.owner === "B" ? changedB : changedA;
    if (!ownerChanged) return pension;
    const startAge = defaultPensionStartAge(pension.owner === "B" ? next.retireAgeB : next.retireAgeA);
    if (startAge === pension.startAge) return pension;
    changed = true;
    return { ...pension, startAge };
  });
  return changed ? { ...next, pensions } : next;
}
