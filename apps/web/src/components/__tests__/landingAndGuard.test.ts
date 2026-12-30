import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  parseAppStartAction,
  requiresReplaceConfirmation,
  resolveAppRoute,
  shouldPersistPlan,
} from "../../utils/appRoutes";
import { DB_NAME } from "../../storage/db";

describe("Landing routes & data-loss guard (§7 & §8)", () => {
  it("parses known query actions and ignores unknown start values", () => {
    expect(parseAppStartAction("")).toBe("default");
    expect(parseAppStartAction("?start=new")).toBe("new");
    expect(parseAppStartAction("?start=sample")).toBe("sample");
    expect(parseAppStartAction("?restore=1")).toBe("restore");
    expect(parseAppStartAction("?start=unknown")).toBe("default");
    expect(parseAppStartAction("?foo=bar")).toBe("default");
  });

  it("handles /app/?start=new with and without a saved plan", () => {
    const withSaved = resolveAppRoute({
      action: "new",
      hasSavedPlan: true,
      locked: false,
      unreadable: false,
    });
    expect(withSaved).toEqual({ kind: "open_saved", promptReplaceNew: true, openRestore: false });

    const withoutSaved = resolveAppRoute({
      action: "new",
      hasSavedPlan: false,
      locked: false,
      unreadable: false,
    });
    expect(withoutSaved).toEqual({ kind: "start_blank", openRestore: false });
  });

  it("opens /app/?start=sample straight to sample without replacing saved plan", () => {
    const withSaved = resolveAppRoute({
      action: "sample",
      hasSavedPlan: true,
      locked: false,
      unreadable: false,
    });
    expect(withSaved).toEqual({ kind: "open_sample" });

    const withoutSaved = resolveAppRoute({
      action: "sample",
      hasSavedPlan: false,
      locked: false,
      unreadable: false,
    });
    expect(withoutSaved).toEqual({ kind: "open_sample" });
  });

  it("handles /app/?restore=1 with and without a saved plan", () => {
    expect(
      resolveAppRoute({ action: "restore", hasSavedPlan: true, locked: false, unreadable: false })
    ).toEqual({ kind: "open_saved", promptReplaceNew: false, openRestore: true });

    expect(
      resolveAppRoute({ action: "restore", hasSavedPlan: false, locked: false, unreadable: false })
    ).toEqual({ kind: "start_blank", openRestore: true });

    expect(requiresReplaceConfirmation("restore_backup", true, false)).toBe(true);
    expect(requiresReplaceConfirmation("restore_backup", false, false)).toBe(false);
    expect(requiresReplaceConfirmation("restore_backup", false, true)).toBe(true);
  });

  it("requires unlock first when vault is passphrase-locked, then confirms replacement after unlock", () => {
    const lockedNew = resolveAppRoute({
      action: "new",
      hasSavedPlan: true,
      locked: true,
      unreadable: false,
    });
    expect(lockedNew).toEqual({ kind: "unlock_first", pendingAction: "new" });

    // After unlock with saved plan, pendingAction="new" opens saved plan + confirmation dialog
    const afterUnlock = resolveAppRoute({
      action: lockedNew.kind === "unlock_first" ? lockedNew.pendingAction : "default",
      hasSavedPlan: true,
      locked: false,
      unreadable: false,
    });
    expect(afterUnlock).toEqual({ kind: "open_saved", promptReplaceNew: true, openRestore: false });
  });

  it("never treats an unreadable saved plan as no plan", () => {
    expect(
      resolveAppRoute({ action: "default", hasSavedPlan: true, locked: false, unreadable: true })
    ).toEqual({ kind: "show_unreadable", promptReplaceNew: false, openRestore: false });

    expect(
      resolveAppRoute({ action: "new", hasSavedPlan: true, locked: false, unreadable: true })
    ).toEqual({ kind: "show_unreadable", promptReplaceNew: true, openRestore: false });

    expect(
      resolveAppRoute({ action: "restore", hasSavedPlan: true, locked: false, unreadable: true })
    ).toEqual({ kind: "show_unreadable", promptReplaceNew: false, openRestore: true });

    expect(requiresReplaceConfirmation("new_plan", true, true)).toBe(true);
  });

  it("does not persist a blank plan before the first edit or Next step", () => {
    expect(
      shouldPersistPlan({
        planDirty: false,
        isSample: false,
        vaultSupported: true,
        vaultLocked: false,
        unreadable: false,
      })
    ).toBe(false);

    expect(
      shouldPersistPlan({
        planDirty: true,
        isSample: false,
        vaultSupported: true,
        vaultLocked: false,
        unreadable: false,
      })
    ).toBe(true);

    // Samples, locked vaults, and unreadable vaults are never auto-saved
    expect(
      shouldPersistPlan({
        planDirty: true,
        isSample: true,
        vaultSupported: true,
        vaultLocked: false,
        unreadable: false,
      })
    ).toBe(false);
    expect(
      shouldPersistPlan({
        planDirty: true,
        isSample: false,
        vaultSupported: true,
        vaultLocked: true,
        unreadable: false,
      })
    ).toBe(false);
    expect(
      shouldPersistPlan({
        planDirty: true,
        isSample: false,
        vaultSupported: true,
        vaultLocked: false,
        unreadable: true,
      })
    ).toBe(false);
  });
});

describe("PostFIRE branding, DB name, and hygiene", () => {
  it("preserves the IndexedDB database name firecrew-local-vault-v1", () => {
    expect(DB_NAME).toBe("firecrew-local-vault-v1");
  });

  it("has zero user-facing occurrences of FireCrew or mixed-case PostFire", () => {
    const webRoot = resolve(__dirname, "../../..");
    const filesToCheck = [
      join(webRoot, "index.html"),
      join(webRoot, "app/index.html"),
      join(webRoot, "src/App.tsx"),
      ...readdirSync(join(webRoot, "src/components"))
        .filter((f) => f.endsWith(".tsx"))
        .map((f) => join(webRoot, "src/components", f)),
    ];
    for (const file of filesToCheck) {
      const text = readFileSync(file, "utf8");
      // Exclude the IndexedDB name constant if present
      const cleaned = text.replace(/firecrew-local-vault-v1/g, "");
      expect(cleaned, `Unexpected FireCrew in ${file}`).not.toMatch(/firecrew/i);
      expect(cleaned, `Unexpected mixed-case PostFire in ${file}`).not.toContain("PostFire");
    }
  });
});

describe("Landing page free-to-use copy", () => {
  it("describes PostFIRE as free and answers the free-use FAQ on /learn/", () => {
    const html = readFileSync(resolve(__dirname, "../../../index.html"), "utf8");
    const learn = readFileSync(resolve(__dirname, "../../../learn/index.html"), "utf8");
    const start = html.indexOf('<section class="hero"');
    const end = html.indexOf('<section class="final-cta"');
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const content = html.slice(start, end);
    expect(content).toContain("A free, year-by-year plan for early retirees");
    expect(content).toContain("PostFIRE is a free planning tool, not a financial advisor.");
    expect(learn).toContain('<section aria-labelledby="faq-title" class="section" id="faq">');
    const faq = learn.slice(learn.indexOf('<section aria-labelledby="faq-title" class="section" id="faq">'));
    expect(faq).toMatch(/<summary>Is PostFIRE free\?<\/summary>\s*<div class="answer"><p>Yes\. PostFIRE is free to use, and you don't need an account\.<\/p><\/div>/);
  });
});
