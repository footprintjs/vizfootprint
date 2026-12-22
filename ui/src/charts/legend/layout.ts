/** One legend row's height, and the width the tick font takes per character (a measure, not a rule — SVG cannot ask before it draws). */
export const LEGEND_ROW = 14;
export const LEGEND_CHAR = 6.4;
/** The room before a name whose swatch is a stroke: long enough to show a dash-dot. */
export const LINE_SWATCH = 32;
const LEGEND_GAP = 14;

/**
 * Lay the legend's names out in rows that fit `maxWidth`, left to right; one name alone on a row may exceed it (never dropped).
 * `swatch` is the room before each name: a square's 12 by default, more for a key that draws a dashed line.
 * `columnsFor` says how many characters' room a name takes, for a legend that knows its text scale and wide letters.
 */
export function layoutLegend(names: readonly string[], maxWidth: number, swatch = 12, columnsFor = (name: string): number => name.length): { readonly items: readonly { readonly x: number; readonly row: number; readonly width: number }[]; readonly height: number } {
  if (names.length === 0) return { items: [], height: 0 };
  const items: { x: number; row: number; width: number }[] = [];
  let x = 0;
  let row = 0;
  for (const name of names) {
    const w = swatch + columnsFor(name) * LEGEND_CHAR;
    if (x > 0 && x + w > maxWidth) {
      x = 0;
      row++;
    }
    items.push({ x, row, width: w });
    x += w + LEGEND_GAP;
  }
  return { items, height: (row + 1) * LEGEND_ROW + 4 };
}

/** The pressable box of one laid-out entry, in the chart's SVG units: the hit area the band draws round its swatch and words. One owner, so the drawn box and the box a locate answer gives are the same numbers. */
export function entryBox(item: { readonly x: number; readonly row: number; readonly width: number }, left: number, top: number): { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number } {
  const x = left + item.x;
  const y = top + item.row * LEGEND_ROW;
  return { left: x - 2, top: y - 2, right: x + item.width + 2, bottom: y + 10 };
}
