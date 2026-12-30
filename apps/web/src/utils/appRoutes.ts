export type StartAction = "default" | "new" | "sample" | "restore";

/** Parses /app/ query string once into a canonical StartAction. Unknown values are ignored ("default"). */
export function parseAppStartAction(search: string): StartAction {
  const params = new URLSearchParams(search);
  const start = params.get("start");
  if (start === "new") return "new";
  if (start === "sample") return "sample";
  if (params.get("restore") === "1") return "restore";
  return "default";
}

export interface RouteDecisionInput {
  action: StartAction;
  hasSavedPlan: boolean;
  locked: boolean;
  unreadable: boolean;
}

export type RouteDecision =
  | { kind: "unlock_first"; pendingAction: StartAction }
  | { kind: "show_unreadable"; promptReplaceNew: boolean; openRestore: boolean }
  | { kind: "open_saved"; promptReplaceNew: boolean; openRestore: boolean }
  | { kind: "open_sample" }
  | { kind: "start_blank"; openRestore: boolean };

/**
 * Pure decision table for §7 (App integration) and §8 (Data-loss guard).
 * Never treats an unreadable or locked saved plan as "no plan", and never
 * replaces a saved plan without explicit confirmation.
 */
export function resolveAppRoute(input: RouteDecisionInput): RouteDecision {
  const { action, hasSavedPlan, locked, unreadable } = input;

  if (locked) {
    return { kind: "unlock_first", pendingAction: action };
  }

  if (action === "sample") {
    return { kind: "open_sample" };
  }

  if (unreadable) {
    return {
      kind: "show_unreadable",
      promptReplaceNew: action === "new",
      openRestore: action === "restore",
    };
  }

  if (hasSavedPlan) {
    return {
      kind: "open_saved",
      promptReplaceNew: action === "new",
      openRestore: action === "restore",
    };
  }

  return {
    kind: "start_blank",
    openRestore: action === "restore",
  };
}

/** Returns true if a replace confirmation dialog is required before executing the action. */
export function requiresReplaceConfirmation(
  kind: "new_plan" | "restore_backup",
  hasSavedPlan: boolean,
  unreadable = false
): boolean {
  if (kind === "new_plan" || kind === "restore_backup") {
    return hasSavedPlan || unreadable;
  }
  return false;
}

/** Determines whether autosave / pagehide flush is allowed to write to IndexedDB. */
export function shouldPersistPlan(opts: {
  planDirty: boolean;
  isSample: boolean;
  vaultSupported: boolean;
  vaultLocked: boolean;
  unreadable: boolean;
}): boolean {
  return opts.planDirty && !opts.isSample && opts.vaultSupported && !opts.vaultLocked && !opts.unreadable;
}
