import type { NetWorthPoint } from "@fire/engine";

export interface PlacedMilestone {
  i: number;
  x: number;
  text: string;
  row: number;
  /** Horizontal center used to draw the label (may be shifted to avoid overlap). Defaults to x. */
  labelX?: number;
}

export function normalizeMilestoneLabel(raw: string, isCouple: boolean): string {
  if (raw === "Retire (both)") return "Retire (both)";
  if (raw === "Retire (You)") return isCouple ? "Retire (You)" : "Retire";
  if (raw === "Retire (Spouse)") return "Retire (Spouse)";
  if (raw === "Retire") return "Retire";
  if (raw === "Med A") return isCouple ? "Medicare (You)" : "Medicare";
  if (raw === "Med B") return "Medicare (Spouse)";
  if (raw === "Medicare") return "Medicare";
  if (raw === "SS A") return isCouple ? "SS (You)" : "SS";
  if (raw === "SS B") return "SS (Spouse)";
  if (raw === "SS") return "SS";
  if (raw === "RMD A") return isCouple ? "RMD (You)" : "RMD";
  if (raw === "RMD B") return "RMD (Spouse)";
  if (raw === "RMD") return "RMD";
  return raw;
}

function milestonePriority(raw: string): number {
  if (raw === "Retire (both)" || raw === "Retire (You)" || raw === "Retire") return 1;
  if (raw === "Move") return 2;
  if (raw === "SS A" || raw === "SS") return 3;
  if (raw === "Med A" || raw === "Medicare") return 4;
  if (raw === "RMD A" || raw === "RMD") return 5;
  if (raw === "Retire (Spouse)") return 6;
  if (raw === "SS B") return 7;
  if (raw === "Med B") return 8;
  if (raw === "RMD B") return 9;
  if (raw === "1st death") return 10;
  if (raw === "2nd death" || raw === "End") return 11;
  return 12;
}

/**
 * Round 2 #5: Select at most 4 chart milestone callouts in priority order,
 * combining same-year selected milestones, with <= 2 rows and >= 8px horizontal gap.
 */
export function selectChartMilestones(
  nw: Pick<NetWorthPoint, "milestones">[],
  isCouple: boolean,
  padL: number,
  stepX: number,
  barW: number,
  plotW: number,
  maxCount = 4
): PlacedMilestone[] {
  const candidates: { i: number; raw: string; label: string; prio: number }[] = [];
  nw.forEach((p, i) => {
    for (const raw of p.milestones) {
      if (!isCouple && (raw === "Retire (Spouse)" || raw === "SS B" || raw === "Med B" || raw === "RMD B")) {
        continue;
      }
      candidates.push({
        i,
        raw,
        label: normalizeMilestoneLabel(raw, isCouple),
        prio: milestonePriority(raw),
      });
    }
  });

  candidates.sort((a, b) => a.prio - b.prio || a.i - b.i);

  // Combine same-year milestones among top candidates or pick distinct years up to maxCount
  const byYear = new Map<number, { labels: string[]; bestPrio: number }>();
  const orderedYears: number[] = [];

  for (const c of candidates) {
    const existing = byYear.get(c.i);
    if (existing) {
      if (!existing.labels.includes(c.label) && existing.labels.length < 2) {
        existing.labels.push(c.label);
      }
    } else {
      byYear.set(c.i, { labels: [c.label], bestPrio: c.prio });
      orderedYears.push(c.i);
    }
  }

  const rows: { left: number; right: number }[][] = [[], []];
  const out: PlacedMilestone[] = [];
  const minX = padL;
  const maxX = padL + plotW;

  for (const i of orderedYears) {
    if (out.length >= maxCount) break;
    const entry = byYear.get(i)!;
    const text = entry.labels.join(" + ");
    const estW = Math.max(40, text.length * 6.8);
    const rawX = padL + i * stepX + barW / 2;
    const clampedX = Math.max(minX + estW / 2, Math.min(maxX - estW / 2, rawX));
    const left = clampedX - estW / 2;
    const right = clampedX + estW / 2;

    const gap = 8;
    const fits = (row: { left: number; right: number }[], l: number, rr: number) =>
      !row.some((o) => l < o.right + gap && rr + gap > o.left);

    let chosenRow = -1;
    let chosenLeft = left;
    for (let r = 0; r < 2 && chosenRow === -1; r++) {
      if (fits(rows[r], left, right)) {
        chosenRow = r;
        chosenLeft = left;
      }
    }
    for (let r = 0; r < 2 && chosenRow === -1; r++) {
      // Try nudging the label sideways (keeping its leader line on the year) before giving up on this row.
      const candidatesX: number[] = [];
      for (const o of rows[r]) {
        candidatesX.push(o.right + gap, o.left - gap - estW);
      }
      candidatesX.sort((a, b) => Math.abs(a - left) - Math.abs(b - left));
      for (const l of candidatesX) {
        if (l < minX || l + estW > maxX) continue;
        if (fits(rows[r], l, l + estW)) {
          chosenRow = r;
          chosenLeft = l;
          break;
        }
      }
    }
    if (chosenRow === -1) continue; // skip if can't fit in 2 rows without overlapping higher-priority label
    rows[chosenRow].push({ left: chosenLeft, right: chosenLeft + estW });
    out.push({ i, x: rawX, text, row: chosenRow, labelX: chosenLeft + estW / 2 });
  }

  return out;
}

/** Legacy layout helper kept for backward compatibility with existing tests. */
export function layoutMilestones(
  nw: Pick<NetWorthPoint, "milestones">[],
  padL: number,
  stepX: number,
  barW: number
): PlacedMilestone[] {
  const rows: { left: number; right: number }[][] = [];
  const out: PlacedMilestone[] = [];
  nw.forEach((p, i) => {
    const x = padL + i * stepX + barW / 2;
    const usedRows = new Set<number>();
    p.milestones.forEach((text) => {
      const w = Math.max(38, text.length * 6.4);
      const left = x - w / 2;
      const right = x + w / 2;
      let row = 0;
      while (
        row < rows.length &&
        (usedRows.has(row) || rows[row].some((o) => left < o.right + 12 && right + 12 > o.left))
      ) {
        row++;
      }
      if (row === rows.length) rows.push([]);
      rows[row].push({ left, right });
      usedRows.add(row);
      out.push({ i, x, text, row });
    });
  });
  return out;
}
