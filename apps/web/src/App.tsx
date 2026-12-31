import { backupFilename } from "./utils/backupName";
import { QSS_UNSUPPORTED_NOTE, stateHohDisclosures } from "@fire/engine";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { AutosaveController, type SaveIndicator } from "./utils/autosave";
import { PlanYearContext } from "./utils/planYearContext";
import { applyPlanPatch } from "./components/pensionOwner";
import {
  newUserPlan,
  compareTaxParamsVersions,
  getChangelogEntriesBetween,
  getDefaultPlanStartYear,
  migratePlan,
  normalizeStateCode,
  resolveDestStates,
  resolvePlanStartYear,
  resolveProperties,
  sampleState,
  TAX_PARAMS_VERSION,
  type PlanInput,
  type PlanMetricsSnapshot,
  type ScheduleRow,
  type TaxLawChangelogEntry,
} from "@fire/engine";
import { AlignedCharts } from "./components/AlignedCharts";
import { CliffWarningStrip } from "./components/CliffWarningStrip";
import { ComplianceFooter } from "./components/ComplianceFooter";
import { ConfirmReplaceModal, type ReplaceDialogMode } from "./components/ConfirmReplaceModal";
import { HeroKpis } from "./components/HeroKpis";
import { InheritanceWaterfall } from "./components/InheritanceWaterfall";
import { IntakeWizard } from "./components/IntakeWizard";
import { PlanReport } from "./components/PlanReport";
import { RefineDrawer } from "./components/RefineDrawer";
import { SampleBanner } from "./components/SampleBanner";
import { ScenarioTable } from "./components/ScenarioTable";
import { StrategyPicker } from "./components/StrategyPicker";
import { resolveSsMode } from "./components/SocialSecurityBlock";
import { TaxLawUpdateBanner } from "./components/TaxLawUpdateBanner";
import { TopBar, type AppView } from "./components/TopBar";
import { VaultModal } from "./components/VaultModal";
import { WhyAmountDrawer } from "./components/WhyAmountDrawer";
import { exportEncryptedBackup } from "./storage/crypto";
import { LocalEncryptedVault, type VaultStatus } from "./storage/db";
import { journalIsNewer } from "./storage/journal";
import {
  parseAppStartAction,
  requiresReplaceConfirmation,
  resolveAppRoute,
  type StartAction,
} from "./utils/appRoutes";
import { canOpenView, resolveIntakeProgress } from "./utils/intakeProgress";
import { useEngineWorker } from "./worker/useEngineWorker";
import { fmtUsd } from "./utils/format";

interface PendingLawNotice {
  entries: TaxLawChangelogEntry[];
  otherEntries: TaxLawChangelogEntry[];
  beforeMetrics: PlanMetricsSnapshot | null;
  extraNote: string | null;
}

function planJurisdictions(p: PlanInput): string[] {
  const set = new Set<string>(["US"]);
  const home = normalizeStateCode(p.homeState);
  if (home) set.add(home);
  for (const d of resolveDestStates(p)) set.add(d);
  for (const prop of resolveProperties(p)) {
    if (prop.state) set.add(prop.state);
  }
  return Array.from(set);
}

export const App: React.FC = () => {
  const [plan, setPlan] = useState<PlanInput>(() => newUserPlan());
  const [view, setView] = useState<"loading" | "unreadable" | AppView>("loading");
  const [intakeStep, setIntakeStep] = useState<1 | 2 | 3>(1);
  const [intakeCompleted, setIntakeCompleted] = useState(false);
  /** True only once the plan has been loaded from the vault, restored, edited by the user, or moved past Step 1. */
  const [planDirty, setPlanDirty] = useState(false);
  const [sampleBannerDismissed, setSampleBannerDismissed] = useState(false);
  const [refineOpen, setRefineOpen] = useState(false);
  const [refineFocusSection, setRefineFocusSection] = useState<"social-security" | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  const [vaultFocusRestore, setVaultFocusRestore] = useState(false);
  const [inspectedYear, setInspectedYear] = useState<ScheduleRow | null>(null);
  const [lawNotice, setLawNotice] = useState<PendingLawNotice | null>(null);
  const [dismissedVersions, setDismissedVersions] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [rollForwardDismissed, setRollForwardDismissed] = useState(false);
  const [saveIndicator, setSaveIndicator] = useState<SaveIndicator>("idle");
  const [replacementPending, setReplacementPending] = useState(false);
  const [pendingActionAfterUnlock, setPendingActionAfterUnlock] = useState<StartAction>("default");
  const [replaceDialog, setReplaceDialog] = useState<{
    mode: ReplaceDialogMode;
    pendingRestorePlan?: PlanInput;
  } | null>(null);

  const [theme, setTheme] = useState<"light" | "dark">(() =>
    typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light"
  );
  const [vaultStatus, setVaultStatus] = useState<VaultStatus>({
    supported: true,
    persisted: false,
    passphraseProtected: false,
    locked: false,
    hasSavedPlan: false,
    unreadable: false,
    updatedAt: null,
  });
  useEffect(() => {
    if (view === "loading") return;
    const marked = window.history.state?.postfireSample === true;
    const sample = Boolean(plan.isSample);
    if (marked !== sample) {
      const previous = window.history.state && typeof window.history.state === "object" ? window.history.state : {};
      try {
        window.history.replaceState(
          { ...previous, postfireSample: sample },
          "",
          window.location.pathname + window.location.search + window.location.hash
        );
      } catch {
        // History state is only a convenience for restoring the sample view.
      }
    }
  }, [plan.isSample, view]);

  useEffect(() => {
    if (planDirty || plan.isSample) setReplacementPending(false);
  }, [planDirty, plan.isSample]);

  const [unlockPass, setUnlockPass] = useState("");
  const [unlockErr, setUnlockErr] = useState<string | null>(null);

  const vaultRef = useRef<LocalEncryptedVault | null>(null);
  const autosaveRef = useRef<AutosaveController | null>(null);
  if (!autosaveRef.current) {
    autosaveRef.current = new AutosaveController(() => vaultRef.current, {
      onStatus: (status) => setSaveIndicator(status),
      onSaved: (updatedAt) => {
        setVaultStatus((st) => ({ ...st, hasSavedPlan: true, unreadable: false, updatedAt }));
      },
    });
  }
  const autosave = autosaveRef.current;
  const wipingRef = useRef(false);
  const initialActionRef = useRef<StartAction | null>(null);
  const queryConsumedRef = useRef(false);
  const { model, computing } = useEngineWorker(plan);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);


  const recoverJournal = async (
    vault: LocalEncryptedVault,
    status: VaultStatus,
    saved: unknown
  ): Promise<{ status: VaultStatus; saved: unknown }> => {
    if (status.locked || !vault.canUseJournal()) return { status, saved };
    try {
      const info = await vault.readStoredRecordInfo();
      const journal = await autosaveRef.current!.journal.readValid();
      if (!journal) return { status, saved };
      const baseline = info.hasRecord
        ? { recoverySeq: info.recoverySeq, updatedAt: info.updatedAt }
        : null;
      const newer = journalIsNewer(journal, baseline);
      if (!newer && !status.unreadable) {
        autosaveRef.current!.journal.clearStored();
        return { status, saved };
      }
      if (!newer && status.unreadable) {
        // A journal that is not newer must not replace an unreadable record.
        return { status, saved };
      }
      const updatedAt = await vault.savePlan(
        journal.plan,
        journal.metrics,
        journal.dismissed,
        { preserveTaxParamsVersion: journal.preserveTaxParamsVersion },
        journal.seq
      );
      if (updatedAt) autosaveRef.current!.journal.markDurable(journal.seq);
      return {
        status: {
          ...status,
          hasSavedPlan: true,
          unreadable: false,
          updatedAt: updatedAt ?? status.updatedAt,
        },
        saved: {
          schemaVersion: 2,
          taxParamsVersion: journal.plan.taxParamsVersion,
          savedAt: updatedAt ?? new Date().toISOString(),
          plan: journal.plan,
          lastComputedMetrics: journal.metrics,
          dismissedNoticeVersions: journal.dismissed,
        },
      };
    } catch {
      return { status, saved };
    }
  };

  const applyLoadedRaw = useCallback((raw: unknown) => {
    const mig = migratePlan(raw);
    const progress = resolveIntakeProgress(mig.plan);
    setPlan(mig.plan);
    setPlanDirty(true);
    setIntakeCompleted(progress.intakeComplete);
    setIntakeStep(progress.intakeStep);
    setRefineOpen(false);
    setInspectedYear(null);
    setRollForwardDismissed(false);
    setView(progress.intakeComplete ? "dashboard" : "intake");

    const dismissed = new Set<string>(mig.envelope?.dismissedNoticeVersions ?? []);
    if (mig.plan.acknowledgedTaxParamsVersion) {
      dismissed.add(mig.plan.acknowledgedTaxParamsVersion);
    }
    setDismissedVersions(Array.from(dismissed));

    const needsNotice =
      !mig.plan.isSample &&
      compareTaxParamsVersions(mig.savedTaxParamsVersion, TAX_PARAMS_VERSION) < 0 &&
      !dismissed.has(TAX_PARAMS_VERSION);

    autosaveRef.current!.reset({
      plan: mig.plan,
      planDirty: true,
      intakeComplete: progress.intakeComplete,
      intakeStep: progress.intakeStep,
      dismissed: Array.from(dismissed),
      preserveTaxParamsVersion: needsNotice,
      metrics: null,
    });
    setSaveIndicator("idle");

    if (needsNotice) {
      const { relevant, other } = getChangelogEntriesBetween(
        mig.savedTaxParamsVersion,
        TAX_PARAMS_VERSION,
        planJurisdictions(mig.plan)
      );
      if (relevant.length > 0 || Boolean(mig.plan.migratedWaLawNote)) {
        setLawNotice({
          entries: relevant,
          otherEntries: other,
          beforeMetrics: mig.envelope?.lastComputedMetrics ?? null,
          extraNote: mig.plan.migratedWaLawNote ?? null,
        });
      }
    }
  }, []);

  const openSampleDashboard = useCallback(() => {
    const sample = sampleState();
    autosaveRef.current!.reset({
      plan: sample, planDirty: false, intakeComplete: true, intakeStep: 1,
      preserveTaxParamsVersion: false, metrics: null,
    });
    setPlan(sample);
    setPlanDirty(false);
    setSampleBannerDismissed(false);
    setLawNotice(null);
    setIntakeStep(1);
    setIntakeCompleted(true);
    setRefineOpen(false);
    setInspectedYear(null);
    setView("dashboard");
  }, []);

  const enterBlankPlanUncommitted = useCallback((announceReady = false) => {
    const blank = newUserPlan();
    autosaveRef.current!.reset({
      plan: blank, planDirty: false, intakeComplete: false, intakeStep: 1,
      preserveTaxParamsVersion: false, metrics: null,
    });
    setSaveIndicator("idle");
    setPlan(blank);
    setPlanDirty(false);
    setSampleBannerDismissed(false);
    setLawNotice(null);
    setIntakeStep(1);
    setIntakeCompleted(false);
    setRefineOpen(false);
    setInspectedYear(null);
    setRollForwardDismissed(false);
    setView("intake");
    if (announceReady) {
      setStatusMessage("Your new plan is ready.");
    }
  }, []);

  const syncVaultStatus = useCallback((status: VaultStatus) => {
    autosaveRef.current!.sync({
      supported: status.supported,
      locked: status.locked,
      unreadable: Boolean(status.unreadable),
    });
    setVaultStatus(status);
  }, []);

  const applyRouteDecision = useCallback(
    (action: StartAction, status: VaultStatus, saved: unknown) => {
      const decision = resolveAppRoute({
        action,
        hasSavedPlan: status.hasSavedPlan,
        locked: status.locked,
        unreadable: Boolean(status.unreadable),
      });

      if (decision.kind === "unlock_first") {
        setPendingActionAfterUnlock(decision.pendingAction);
        return;
      }

      if (decision.kind === "open_sample") {
        openSampleDashboard();
        return;
      }

      if (decision.kind === "show_unreadable") {
        setPlanDirty(false);
        setView("unreadable");
        autosaveRef.current!.reset({ planDirty: false, unreadable: true });
        if (decision.promptReplaceNew) {
          setReplaceDialog({ mode: "new_plan" });
        } else if (decision.openRestore) {
          setVaultFocusRestore(true);
          setVaultOpen(true);
        }
        return;
      }

      if (decision.kind === "open_saved") {
        if (saved) applyLoadedRaw(saved);
        if (decision.promptReplaceNew) {
          setReplaceDialog({ mode: "new_plan" });
        } else if (decision.openRestore) {
          setVaultFocusRestore(true);
          setVaultOpen(true);
        }
        return;
      }

      // start_blank
      enterBlankPlanUncommitted(false);
      if (decision.openRestore) {
        setVaultFocusRestore(true);
        setVaultOpen(true);
      }
    },
    [applyLoadedRaw, enterBlankPlanUncommitted, openSampleDashboard]
  );

  const initVault = useCallback(
    (actionOverride?: StartAction) => {
      const action = actionOverride ?? initialActionRef.current ?? "default";
      const vault = vaultRef.current ?? new LocalEncryptedVault();
      vaultRef.current = vault;
      setView("loading");
      return vault
        .init()
        .then(async ({ status, plan: saved }) => {
          const recovered = await recoverJournal(vault, status, saved);
          syncVaultStatus(recovered.status);
          applyRouteDecision(action, recovered.status, recovered.saved);
        })
        .catch(() => {
          // Never silently treat an init/storage error as "no plan" if a record may exist
          const fallbackStatus: VaultStatus = {
            supported: true,
            persisted: false,
            passphraseProtected: false,
            locked: false,
            hasSavedPlan: true,
            unreadable: true,
            updatedAt: null,
          };
          syncVaultStatus(fallbackStatus);
          applyRouteDecision(action, fallbackStatus, null);
        });
    },
    [applyRouteDecision]
  );

  useEffect(() => {
    // Guard against React StrictMode double effect: read query string once, then replaceState to /app/
    if (!queryConsumedRef.current) {
      queryConsumedRef.current = true;
      initialActionRef.current = parseAppStartAction(window.location.search);
      if (!window.location.search && window.history.state?.postfireSample === true) {
        initialActionRef.current = "sample";
      }
      if (window.location.search) {
        const cleanPath = window.location.pathname.endsWith("/")
          ? window.location.pathname
          : "/app/";
        window.history.replaceState(
          initialActionRef.current === "sample" ? { postfireSample: true } : null,
          "",
          cleanPath
        );
      }
    }
    let mounted = true;
    const vault = new LocalEncryptedVault();
    vaultRef.current = vault;
    vault
      .init()
      .then(async ({ status, plan: saved }) => {
        if (!mounted) return;
        const recovered = await recoverJournal(vault, status, saved);
        if (!mounted) return;
        syncVaultStatus(recovered.status);
        applyRouteDecision(initialActionRef.current ?? "default", recovered.status, recovered.saved);
      })
      .catch(() => {
        if (!mounted) return;
        const fallbackStatus: VaultStatus = {
          supported: true,
          persisted: false,
          passphraseProtected: false,
          locked: false,
          hasSavedPlan: true,
          unreadable: true,
          updatedAt: null,
        };
        syncVaultStatus(fallbackStatus);
        applyRouteDecision(initialActionRef.current ?? "default", fallbackStatus, null);
      });
    return () => {
      mounted = false;
    };
  }, [applyRouteDecision]);

  const flushPendingSave = useCallback(() => {
    autosaveRef.current!.flushAll();
  }, []);

  useEffect(() => autosaveRef.current!.listen(window, document), []);

  // Record the latest computed summary after the immediate encrypted save.
  // User edits themselves are written synchronously from their event handlers.
  const modelMetricsRef = useRef<PlanMetricsSnapshot | null>(null);
  useEffect(() => {
    if (!model || computing) return;
    const current = autosaveRef.current!.state?.plan ?? plan;
    const snapshot: PlanMetricsSnapshot = {
      netHeirs: model.activeRun.metrics.netHeirs,
      pvTotalTax: model.activeRun.metrics.pvTotalTax,
      conversion2026: model.activeRun.schedule[0]?.convTotal ?? 0,
      strategy: current.strategy,
      scenario: current.scenario,
    };
    const previous = modelMetricsRef.current;
    modelMetricsRef.current = snapshot;
    if (wipingRef.current) return;
    if (previous && JSON.stringify(previous) === JSON.stringify(snapshot)) {
      autosaveRef.current!.sync({ metrics: snapshot });
      return;
    }
    autosaveRef.current!.updateMetrics(snapshot);
    // The model is the trigger; plan identity only supplies labels.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, computing]);

  const commitAutosave = (patch: Parameters<AutosaveController["change"]>[0]) => {
    if (wipingRef.current) return;
    autosave.change(patch);
  };

  const updatePlan = (patch: Partial<PlanInput>) => {
    const keys = Object.keys(patch);
    const isDisplayOnly = keys.length === 1 && keys[0] === "displayReal";
    const prev = autosave.state?.plan ?? plan;
    const next = applyPlanPatch(prev, patch);
    const dirty = !prev.isSample && !isDisplayOnly ? true : Boolean(autosave.state?.planDirty);
    setPlan(next);
    if (dirty !== planDirty) setPlanDirty(dirty);
    commitAutosave({ plan: next, planDirty: dirty });
  };

  const requestStartNewPlan = () => {
    if (requiresReplaceConfirmation("new_plan", vaultStatus.hasSavedPlan, Boolean(vaultStatus.unreadable))) {
      setReplaceDialog({ mode: "new_plan" });
      return;
    }
    enterBlankPlanUncommitted(true);
  };

  const handleBackToSavedPlan = async () => {
    try {
      const stored = await vaultRef.current?.readStoredPlan();
      if (stored) {
        applyLoadedRaw(stored);
      } else {
        await initVault("default");
      }
    } catch {
      setVaultStatus((s) => ({ ...s, hasSavedPlan: true, unreadable: true }));
      setView("unreadable");
    }
  };

  const commitRestorePlan = async (restored: PlanInput) => {
    await vaultRef.current?.ensureWritableKey();
    autosave.reset();
    vaultRef.current?.cancelPendingAutosaves();
    autosave.journal.clear();
    applyLoadedRaw(restored);
    const mig = migratePlan(restored);
    const dismissed = new Set<string>(mig.envelope?.dismissedNoticeVersions ?? []);
    if (mig.plan.acknowledgedTaxParamsVersion) dismissed.add(mig.plan.acknowledgedTaxParamsVersion);
    const noticePending =
      !mig.plan.isSample &&
      compareTaxParamsVersions(mig.savedTaxParamsVersion, TAX_PARAMS_VERSION) < 0 &&
      !dismissed.has(TAX_PARAMS_VERSION);
    const importedProgress = resolveIntakeProgress(mig.plan);
    const updatedAt = await vaultRef.current?.savePlan(
      { ...mig.plan, ...importedProgress },
      null,
      dismissedVersions,
      { preserveTaxParamsVersion: noticePending }
    );
    if (updatedAt) autosave.sync({ unreadable: false });
    setVaultStatus((s) => ({
      ...s,
      hasSavedPlan: true,
      unreadable: false,
      updatedAt: updatedAt ?? s.updatedAt,
    }));
    setStatusMessage("Backup restored.");
  };

  const handleBackupStoredPlan = async (passphrase: string) => {
    const stored = await vaultRef.current?.readStoredPlan();
    if (!stored) {
      throw new Error("No readable saved plan found in browser storage.");
    }
    const payload = await exportEncryptedBackup(stored, passphrase);
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = backupFilename();
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleConfirmReplace = async () => {
    if (!replaceDialog) return;
    const dlg = replaceDialog;
    setReplaceDialog(null);
    if (dlg.mode === "restore_backup" && dlg.pendingRestorePlan) {
      await commitRestorePlan(dlg.pendingRestorePlan);
      return;
    }
    // Replace with a new plan: if vault was unreadable, ensure a fresh writable key is ready once user edits
    if (vaultStatus.unreadable) {
      await vaultRef.current?.ensureWritableKey();
      autosave.sync({ unreadable: false });
      setVaultStatus((s) => ({ ...s, unreadable: false }));
    }
    // Keep the old saved record in IndexedDB until the user makes their first edit or clicks Next!
    autosave.journal.clear();
    enterBlankPlanUncommitted(true);
    if (!vaultStatus.unreadable && vaultStatus.hasSavedPlan) {
      setStatusMessage(null);
      setReplacementPending(true);
    }
  };

  const handleKeepSavedPlan = () => {
    setReplaceDialog(null);
    if (vaultStatus.unreadable) {
      setView("unreadable");
    }
  };

  const handleDismissLawNotice = () => {
    const nextDismissed = Array.from(new Set([...dismissedVersions, TAX_PARAMS_VERSION]));
    const next: PlanInput = {
      ...(autosave.state?.plan ?? plan),
      taxParamsVersion: TAX_PARAMS_VERSION,
      acknowledgedTaxParamsVersion: TAX_PARAMS_VERSION,
      migratedWaLawNote: null,
    };
    setDismissedVersions(nextDismissed);
    setLawNotice(null);
    setPlan(next);
    setPlanDirty(true);
    commitAutosave({
      plan: next,
      planDirty: true,
      dismissed: nextDismissed,
      preserveTaxParamsVersion: false,
    });
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setUnlockErr(null);
    try {
      const unlocked = await vaultRef.current?.unlock(unlockPass);
      setUnlockPass("");
      const nextStatus: VaultStatus = {
        ...vaultStatus,
        locked: false,
        hasSavedPlan: unlocked?.hasSavedPlan ?? false,
        unreadable: unlocked?.unreadable ?? false,
      };
      syncVaultStatus(nextStatus);
      const pending = pendingActionAfterUnlock;
      setPendingActionAfterUnlock("default");
      const recovered = await recoverJournal(vaultRef.current!, nextStatus, unlocked?.plan ?? null);
      syncVaultStatus(recovered.status);
      applyRouteDecision(pending, recovered.status, recovered.saved);
    } catch {
      setUnlockErr("Incorrect passphrase. Please try again.");
    }
  };

  if (vaultStatus.locked) {
    return (
      <main className="app-shell">
        <section className="card" style={{ maxWidth: 440, margin: "64px auto" }}>
          <h1 className="card-title">🔒 PostFIRE Local Vault Locked</h1>
          <p className="card-sub">
            Enter your passphrase to decrypt your financial plan locally in this browser.
          </p>
          <form onSubmit={handleUnlock}>
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="unlock-pass">Passphrase</label>
              <input
                id="unlock-pass"
                type="password"
                autoFocus
                value={unlockPass}
                onChange={(e) => setUnlockPass(e.target.value)}
              />
            </div>
            {unlockErr && (
              <div className="alert alert-warn" style={{ marginBottom: 12 }}>
                {unlockErr}
              </div>
            )}
            <button type="submit" className="btn btn-primary" style={{ width: "100%" }}>
              Unlock Local Vault
            </button>
          </form>
        </section>
      </main>
    );
  }

  const startYear = resolvePlanStartYear(plan);
  const currentCalendarYear = getDefaultPlanStartYear();
  const showRollForwardBanner =
    view !== "loading" &&
    view !== "unreadable" &&
    !plan.isSample &&
    !rollForwardDismissed &&
    startYear < currentCalendarYear;

  const hasExistingPlan = planDirty && intakeCompleted;
  const activeView =
    (view === "dashboard" || view === "report") && !intakeCompleted ? "intake" : view;
  const navigate = (next: AppView) => {
    if (canOpenView(next, intakeCompleted)) setView(next);
  };

  const afterSnapshot: PlanMetricsSnapshot | null = model
    ? {
        netHeirs: model.activeRun.metrics.netHeirs,
        pvTotalTax: model.activeRun.metrics.pvTotalTax,
        conversion2026: model.activeRun.schedule[0]?.convTotal ?? 0,
        strategy: plan.strategy,
        scenario: plan.scenario,
      }
    : null;

  return (
    <main className="app-shell">
      <PlanYearContext.Provider value={startYear}>
      {view !== "loading" && view !== "unreadable" && (
        <TopBar
          view={activeView === "loading" || activeView === "unreadable" ? "intake" : activeView}
          onSetView={navigate}
          intakeCompleted={intakeCompleted}
          displayReal={plan.displayReal}
          onToggleReal={(real) => updatePlan({ displayReal: real })}
          onOpenRefine={() => setRefineOpen(true)}
          onOpenVault={() => {
            setVaultFocusRestore(false);
            setVaultOpen(true);
          }}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
          computing={computing}
          vaultStatus={vaultStatus}
          onBeforeLeaveHome={flushPendingSave}
          saveIndicator={!plan.isSample && planDirty ? saveIndicator : "idle"}
          onRetrySave={flushPendingSave}
        />
      )}

      {statusMessage && view !== "loading" && (
        <div
          className="alert alert-ok no-print"
          role="status"
          data-testid="app-status-message"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}
        >
          <span>{statusMessage}</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setStatusMessage(null)}
            aria-label="Dismiss status message"
          >
            Dismiss
          </button>
        </div>
      )}

      {view !== "loading" && view !== "unreadable" && (plan.qssNormalizedToSingle || plan.filingStatus === "Qualifying surviving spouse") && (plan.filingStatus === "Single" || plan.filingStatus === "Qualifying surviving spouse") && (
        <div className="info-note" role="status" data-testid="qss-unsupported-note" style={{ marginBottom: 12 }}>
          {QSS_UNSUPPORTED_NOTE}
        </div>
      )}

      {replacementPending && !planDirty && !plan.isSample && activeView === "intake" && vaultStatus.hasSavedPlan && (
        <div
          className="alert alert-ok no-print"
          role="status"
          data-testid="replacement-pending"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}
        >
          <span>Your previous plan is still saved. It will be replaced when you edit this new plan or continue to the next step.</span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setReplacementPending(false);
              void handleBackToSavedPlan();
            }}
          >
            Go back to my saved plan
          </button>
        </div>
      )}

      {showRollForwardBanner && (
        <div
          className="alert alert-ok no-print"
          role="status"
          data-testid="roll-forward-banner"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}
        >
          <span>
            This plan starts in <strong>{startYear}</strong>. Before moving it to{" "}
            <strong>{currentCalendarYear}</strong>, review your account balances, wages, and spending.
            The Medicare income amounts you entered for {startYear - 2} and {startYear - 1} will need
            to be checked or re-entered for {currentCalendarYear - 2} and {currentCalendarYear - 1}.
            Medicare premiums depend on this income from two years earlier.
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              data-testid="roll-forward-confirm"
              onClick={() => {
                updatePlan({
                  planStartYear: currentCalendarYear,
                  priorMagiReviewFromYear: plan.priorMagiReviewFromYear ?? startYear,
                });
                setRollForwardDismissed(true);
                setStatusMessage(`Plan start year updated to ${currentCalendarYear}.`);
              }}
            >
              Update to {currentCalendarYear}
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setRollForwardDismissed(true)}
            >
              Keep {startYear}
            </button>
          </div>
        </div>
      )}

      {view !== "loading" && view !== "unreadable" && !plan.isSample && plan.priorMagiReviewFromYear != null && (
        <div
          className="alert alert-warn no-print"
          role="alert"
          data-testid="prior-magi-review"
          style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10, marginBottom: 12 }}
        >
          <span>
            <strong>Review your prior income for Medicare.</strong>{" "}
            The amounts currently shown for {startYear - 2} ({fmtUsd(plan.priorMagiY2)}) and{" "}
            {startYear - 1} ({fmtUsd(plan.priorMagiY1)}) were carried over from the plan that started in{" "}
            {plan.priorMagiReviewFromYear}, when they represented{" "}
            {plan.priorMagiReviewFromYear - 2} and {plan.priorMagiReviewFromYear - 1}.
            Enter the correct income for {startYear - 2} and {startYear - 1}, and check your wages and spending.
          </span>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setRefineOpen(true);
                window.setTimeout(() => {
                  const el = document.getElementById("refine-magi-24");
                  el?.scrollIntoView({ block: "center" });
                  el?.focus();
                }, 0);
              }}
            >
              Review Medicare income
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => updatePlan({ priorMagiReviewFromYear: undefined })}
            >
              I've checked these amounts
            </button>
          </div>
        </div>
      )}

      {view !== "loading" && view !== "unreadable" && lawNotice && (
        <TaxLawUpdateBanner
          entries={lawNotice.entries}
          otherEntries={lawNotice.otherEntries}
          beforeMetrics={lawNotice.beforeMetrics}
          afterMetrics={afterSnapshot}
          extraNote={lawNotice.extraNote}
          startYear={startYear}
          onDismiss={handleDismissLawNotice}
        />
      )}

      {view !== "loading" && view !== "unreadable" && plan.isSample && !sampleBannerDismissed && (
        <SampleBanner
          hasSavedPlan={vaultStatus.hasSavedPlan}
          onBackToSavedPlan={handleBackToSavedPlan}
          onStartOwnPlan={requestStartNewPlan}
          onKeepExploring={() => setSampleBannerDismissed(true)}
        />
      )}

      {view === "loading" && (
        <section className="card" style={{ textAlign: "center", padding: 48 }}>
          <div className="card-title">Opening encrypted local vault…</div>
        </section>
      )}

      {view === "unreadable" && (
        <section
          className="card"
          style={{ maxWidth: 560, margin: "64px auto" }}
          data-testid="unreadable-plan-screen"
        >
          <h1 className="card-title">Saved plan could not be opened</h1>
          <p className="card-sub" style={{ marginBottom: 16 }}>
            We couldn&apos;t open the plan saved in this browser. It hasn&apos;t been changed. You
            can try again, or restore a backup.
          </p>
          <div className="row" style={{ gap: 8, flexWrap: "wrap", justifyContent: "flex-start" }}>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="unreadable-try-again"
              onClick={() => {
                void initVault("default");
              }}
            >
              Try again
            </button>
            <button
              type="button"
              className="btn"
              data-testid="unreadable-restore-backup"
              onClick={() => {
                setVaultFocusRestore(true);
                setVaultOpen(true);
              }}
            >
              Restore a backup
            </button>
            <button
              type="button"
              className="btn btn-danger"
              data-testid="unreadable-start-new"
              onClick={requestStartNewPlan}
            >
              Start a new plan
            </button>
            <a href="/" className="btn">
              Back to PostFIRE home
            </a>
          </div>
        </section>
      )}

      {activeView === "intake" && (
        <IntakeWizard
          plan={plan}
          step={intakeStep}
          hasExistingPlan={hasExistingPlan}
          onStepChange={(nextStep) => {
            const current = autosave.state;
            const dirty = current && !current.plan.isSample && nextStep > current.intakeStep
              ? true
              : Boolean(current?.planDirty);
            setPlanDirty(dirty);
            setIntakeStep(nextStep);
            commitAutosave({ intakeStep: nextStep, planDirty: dirty });
          }}
          onChange={updatePlan}
          onComplete={() => {
            const current = autosave.state;
            const dirty = current && !current.plan.isSample ? true : Boolean(current?.planDirty);
            setPlanDirty(dirty);
            setIntakeCompleted(true);
            setView("dashboard");
            commitAutosave({ intakeComplete: true, planDirty: dirty });
          }}
          onBackToDashboard={() => navigate("dashboard")}
          onTrySample={openSampleDashboard}
          usedEstimatedBenchmark={model?.acaCliff?.usedEstimatedBenchmark}
        />
      )}

      {activeView === "dashboard" && model && (() => {
        const isCouple = plan.household === "couple";
        const ssMode = resolveSsMode(plan);
        const showSsBanner =
          !plan.isSample &&
          (ssMode === "unknown" ||
            (ssMode === "estimate" && (plan.ssBenefitA || 0) <= 0 && (!isCouple || (plan.ssBenefitB || 0) <= 0)));
        const showSpendingBanner = !plan.isSample && plan.spendingSource === "default";
        const showBanner = !bannerDismissed && (showSsBanner || showSpendingBanner);
        const scrollToRelocPicker = () => {
          const el = document.getElementById("scenario-comparison-picker");
          el?.scrollIntoView({ behavior: "smooth", block: "start" });
          const firstBtn = el?.querySelector<HTMLElement>("button, select, input");
          firstBtn?.focus();
        };

        return (
          <>
            {showBanner && (
              <div className="dashboard-flag-banner no-print" role="region" aria-label="Plan completeness notice" data-testid="dashboard-flag-banner">
                <div className="dashboard-flag-rows">
                  {showSsBanner && (
                    <div className="dashboard-flag-row" data-testid="banner-ss-row">
                      <span>
                        <strong>Social Security</strong> isn&apos;t counted yet, so your later-year taxes and the value of Roth conversions may be understated.
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        data-testid="banner-add-ss-btn"
                        onClick={() => {
                          updatePlan({ ssEnabled: true, ssMode: "estimate" });
                          setRefineFocusSection("social-security");
                          setRefineOpen(true);
                        }}
                      >
                        Add my estimate
                      </button>
                    </div>
                  )}
                  {showSpendingBanner && (
                    <div className="dashboard-flag-row" data-testid="banner-spending-row">
                      <span>
                        <strong>Spending is an estimate. Change it to yours.</strong>
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        data-testid="banner-change-spending-btn"
                        onClick={() => {
                          setIntakeStep(3);
                          setView("intake");
                          setTimeout(() => document.getElementById("personal-spending-input")?.focus(), 80);
                        }}
                      >
                        Change spending
                      </button>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  className="btn-link dashboard-flag-dismiss"
                  data-testid="banner-dismiss-btn"
                  onClick={() => setBannerDismissed(true)}
                >
                  Dismiss
                </button>
              </div>
            )}
            <CliffWarningStrip plan={plan} run={model.activeRun} acaCliff={model.acaCliff} onChange={updatePlan} />
            {stateHohDisclosures(plan).length > 0 && (
              <div className="info-note" data-testid="results-state-hoh" style={{ marginBottom: 12 }}>
                {stateHohDisclosures(plan).map((note) => <div key={note}>{note}</div>)}
              </div>
            )}
            <HeroKpis
              plan={plan}
              model={model}
              onOpenReport={() => navigate("report")}
              onScrollToComparison={() => {
                document.getElementById("scenario-comparison")?.scrollIntoView({ behavior: "smooth" });
              }}
            />
            <AlignedCharts
              plan={plan}
              run={model.activeRun}
              baselineRun={model.runs.baseline}
              onSelectScenario={(id) => updatePlan({ scenario: id })}
              onChooseRelocation={scrollToRelocPicker}
              onInspectYear={(row) => setInspectedYear(row)}
            />
            <StrategyPicker
              active={plan.strategy}
              previews={model.presetPreviews}
              baselineMetrics={model.runs.baseline.metrics}
              startYear={startYear}
              onSelect={(id) => updatePlan({ strategy: id })}
            />
            <InheritanceWaterfall plan={plan} run={model.activeRun} />
            <ScenarioTable
              plan={plan}
              model={model}
              onSelectScenario={(id) => updatePlan({ scenario: id })}
              onChangePlan={updatePlan}
              onChooseRelocation={scrollToRelocPicker}
            />
            <ComplianceFooter plan={plan} model={model} />
          </>
        );
      })()}

      {activeView === "report" && model && (
        <PlanReport
          plan={plan}
          model={model}
          onChangePlan={updatePlan}
          onOpenIntakeStep={(s) => {
            setIntakeStep(s);
            setView("intake");
            commitAutosave({ intakeStep: s });
          }}
          onInspectYear={(year) => {
            const row = model.activeRun.schedule.find((r) => r.year === year) ?? null;
            setInspectedYear(row);
          }}
        />
      )}

      <RefineDrawer
        open={refineOpen}
        plan={plan}
        topRelocationStates={model?.topRelocationStates ?? []}
        selectedRelocationRows={model?.report.relocation.selected}
        onChange={updatePlan}
        onClose={() => setRefineOpen(false)}
        usedEstimatedBenchmark={model?.acaCliff?.usedEstimatedBenchmark}
        focusSection={refineFocusSection}
        onClearFocusSection={() => setRefineFocusSection(null)}
      />

      <WhyAmountDrawer
        row={inspectedYear}
        onClose={() => {
          const year = inspectedYear?.year;
          setInspectedYear(null);
          if (year != null) {
            // Return keyboard users to the year bar they opened.
            requestAnimationFrame(() => {
              document.querySelector<SVGElement>(`[data-chart-year="${year}"]`)?.focus();
            });
          }
        }}
      />

      <VaultModal
        open={vaultOpen}
        focusRestore={vaultFocusRestore}
        plan={{ ...plan, intakeComplete: intakeCompleted, intakeStep }}
        status={vaultStatus}
        onClose={() => {
          setVaultOpen(false);
          setVaultFocusRestore(false);
        }}
        onEnablePassphrase={async (passphrase) => {
          await vaultRef.current?.enablePassphraseLock(passphrase);
          setVaultStatus((s) => ({ ...s, passphraseProtected: true }));
        }}
        onDisablePassphrase={async () => {
          await vaultRef.current?.disablePassphraseLock();
          setVaultStatus((s) => ({ ...s, passphraseProtected: false }));
        }}
        onLockNow={() => {
          autosave.sync({ locked: true });
          vaultRef.current?.lock();
          setVaultStatus((s) => ({ ...s, locked: true }));
        }}
        onImportPlan={commitRestorePlan}
        onRequestReplaceImport={(restored) => {
          setReplaceDialog({ mode: "restore_backup", pendingRestorePlan: restored });
        }}
        onWipeAll={async () => {
          wipingRef.current = true;
          autosave.reset({ planDirty: false });
          autosave.journal.clear();
          try {
            await vaultRef.current?.wipeAll();
          } finally {
            wipingRef.current = false;
          }
          enterBlankPlanUncommitted(false);
          setVaultOpen(false);
          const res = await vaultRef.current?.init();
          if (res) syncVaultStatus(res.status);
        }}
      />

      <ConfirmReplaceModal
        open={replaceDialog !== null}
        mode={replaceDialog?.mode ?? "new_plan"}
        unreadable={Boolean(vaultStatus.unreadable)}
        onKeepSaved={handleKeepSavedPlan}
        onConfirmReplace={() => {
          void handleConfirmReplace();
        }}
        onBackupStoredPlan={vaultStatus.unreadable ? undefined : handleBackupStoredPlan}
      />
      </PlanYearContext.Provider>
    </main>
  );
};
