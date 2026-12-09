/**
 * A COLUMN'S TITLE — the words a chart prints for a column on an axis or in a
 * caption: the label a person declared, and its unit in brackets.
 *
 * `"Mass (kg)"` for `{ field: 'mass_kg', label: 'Mass', unit: 'kg' }`, the way
 * Vega-Lite writes an axis `title` and the way a printed figure names an axis.
 * With nothing declared the title is the field's own name, exactly as the
 * charts always printed it.
 *
 * The label and the unit are a person's words, echoed verbatim and never
 * parsed. A word is used only when a reader can SEE it (`../name/visible.ts`,
 * the one owner of that rule): a label of only spaces or invisible characters
 * is no words, and the field's name stands in for it.
 */
import { visible } from '../name/visible.js';

/** What a title is made from: the column's name, and what was declared about it. */
export interface TitledColumn {
  readonly field: string;
  readonly label?: string;
  readonly unit?: string;
}

/** The title a chart prints for a column: "label (unit)", "label", "field (unit)" or the field. */
export function columnTitle(column: TitledColumn): string {
  const name = visible(column.label) ? column.label : column.field;
  return visible(column.unit) ? `${name} (${column.unit})` : name;
}

/** True when the title carries words a person declared, not only the field's own name. */
export function titleIsDeclared(column: TitledColumn): boolean {
  return visible(column.label) || visible(column.unit);
}
