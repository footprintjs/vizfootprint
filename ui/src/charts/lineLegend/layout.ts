/** One legend row's height, and the width the tick font takes per character (a measure, not a rule — SVG cannot ask before it draws). */
export const LEGEND_ROW = 14;
const LEGEND_CHAR = 6.4;
const LEGEND_GAP = 14;

/** Lay the legend's names out in rows that fit `maxWidth`, left to right; one name alone on a row may exceed it (never dropped). */
export function layoutLegend(names: readonly string[], maxWidth: number): { readonly items: readonly { readonly x: number; readonly row: number; readonly width: number }[]; readonly height: number } {
  if (names.length === 0) return { items: [], height: 0 };
  const items: { x: number; row: number; width: number }[] = [];
  let x = 0;
  let row = 0;
  for (const name of names) {
    const w = 12 + name.length * LEGEND_CHAR;
    if (x > 0 && x + w > maxWidth) {
      x = 0;
      row++;
    }
    items.push({ x, row, width: w });
    x += w + LEGEND_GAP;
  }
  return { items, height: (row + 1) * LEGEND_ROW + 4 };
}
