import type { RenderSelection } from '../contract/types.js';
import { selfSelectedCell } from '../contract/selection.js';

type Category = string | number | boolean;

/**
 * Project an admitted two-category measurement. Each pair identifies one
 * finite value. Preserve typed coordinates and leave absent pairs empty.
 */
export function categoricalMatrix(
  data: readonly Readonly<Record<string, unknown>>[],
  x: string, y: string, measure: string, selection?: RenderSelection,
) {
  const across = new Set<Category>();
  const down = new Set<Category>();
  const values = new Map<string, number>();
  let peak = 0;
  for (const record of data) {
    const column = record[x] as Category, row = record[y] as Category;
    const value = record[measure] as number;
    across.add(column);
    down.add(row);
    values.set(JSON.stringify([column, row]), value);
    peak = Math.max(peak, Math.abs(value));
  }
  const own = selection && selfSelectedCell(selection);
  function cell(column: Category, row: Category) {
    const key = JSON.stringify([column, row]);
    const value = values.get(key);
    if (value === undefined) return { key };
    const selected = own?.fields[0] === x && own.fields[1] === y &&
      own.values[0] === column && own.values[1] === row;
    const strength = peak === 0 ? 0 : Math.abs(value) / peak;
    return { key, value, strength, selected };
  }
  const columns = [...across], rows = [...down];
  const domain = [peak === 0 ? 0 : -peak, peak];
  return { columns, rows, domain, marks: values.size, missingCells: rows.length * columns.length - values.size, cell };
}
