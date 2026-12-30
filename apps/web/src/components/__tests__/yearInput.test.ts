import { describe, expect, it } from "vitest";
import { clampOptionalYear, clampYear, yearDraftFromInput } from "../yearInputLogic";

describe("year input drafts", () => {
  it("keeps partial years while typing instead of clamping each keystroke", () => {
    expect(yearDraftFromInput("2")).toBe("2");
    expect(yearDraftFromInput("20")).toBe("20");
    expect(yearDraftFromInput("203")).toBe("203");
    expect(yearDraftFromInput("2032")).toBe("2032");
  });

  it("clamps only when the year is committed", () => {
    expect(clampYear("2032", 2026, 2090, 2026)).toBe(2032);
    expect(clampYear("2036", 2026, 2090, 2026)).toBe(2036);
    expect(clampYear("2", 2026, 2090, 2026)).toBe(2026);
    expect(clampYear("2099", 2026, 2090, 2026)).toBe(2090);
    expect(clampOptionalYear("", 2026, 2090)).toBeNull();
    expect(clampOptionalYear("2036", 2026, 2090)).toBe(2036);
  });
});
