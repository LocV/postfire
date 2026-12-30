import type { NetWorthPoint } from "@fire/engine";

export interface MilestoneLabel {
  i: number;
  x: number;
  text: string;
  row: number;
}

export function friendlyMilestone(m: string): string {
  if (m === "Med A" || m === "SS A" || m === "RMD A") return m.slice(0, -2) + " (You)";
  if (m === "Med B" || m === "SS B" || m === "RMD B") return m.slice(0, -2) + " (Spouse)";
  return m;
}

// Estimate rendered width conservatively for the 12px semibold chart font.
function estimateWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if ("il.,:;'!| ".includes(ch)) width += 3.8;
    else if ("mwMW%".includes(ch)) width += 11;
    else if (ch >= "A" && ch <= "Z") width += 8.8;
    else width += 7.3;
  }
  return width;
}

// Each milestone goes on the first row where it does not overlap another label.
// Additional rows are created when needed, so labels never collide.
export function layoutMilestones(nw: NetWorthPoint[], padL: number, stepX: number, barW: number): MilestoneLabel[] {
  const rows: { left: number; right: number }[][] = [[], [], []];
  const out: MilestoneLabel[] = [];
  nw.forEach((p, i) => {
    if (!p.milestones.length) return;
    const center = padL + i * stepX + 1.5 + barW / 2;
    const usedRows = new Set<number>();
    p.milestones.map(friendlyMilestone).forEach((text) => {
      const half = estimateWidth(text) / 2;
      const x = Math.max(half + 2, Math.min(1120 - half - 2, center));
      const left = x - half;
      const right = x + half;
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
