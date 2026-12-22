import { cellString } from '../cellText.js';

/** The value a cell holds, by its type: 1 and "1" are two values, two Date objects at one moment are one. */
export const cellValueKey = (cell: unknown): string => `${typeof cell}:${cellString(cell)}`;

/** The one value under each label, or null for several. */
function owners(cells: readonly unknown[], text: (cell: unknown) => string) {
  const keys = new Map<string, string | null>();
  for (const cell of cells) {
    const label = text(cell);
    const key = cellValueKey(cell);
    keys.set(label, !keys.has(label) || keys.get(label) === key ? key : null);
  }
  return keys;
}

/**
 * The label each of these cells is drawn under, or undefined for a cell that has none.
 * A label stands for one value: where 1 and "1" would share it, neither has it, so nobody merges them.
 */
export function cellLabels(cells: readonly unknown[]): (cell: unknown) => string | undefined {
  let text: (cell: unknown) => string = String;
  let keys = owners(cells, text);
  // String(date) stops at the second, so where two cells print alike the dates are written in full
  if ([...keys.values()].includes(null)) {
    text = cell => cell instanceof Date ? cellString(cell) : String(cell);
    keys = owners(cells, text);
  }
  return cell => keys.get(text(cell)) === cellValueKey(cell) ? text(cell) : undefined;
}
