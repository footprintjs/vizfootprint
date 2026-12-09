/**
 * A BAR: one bar per category, counting the rows the selection keeps.
 *
 * The category is the cell on the slot channel (`category`, or `x` where the
 * view binds that instead: `../barSlot.ts` · `barSlotChannel`), named the way a
 * band names it (`slotName`, `String(cell)`), and the cell rides beside its
 * name (`BarDatum.cell`) so a click selects the column's own value. A bar
 * draws every cell it is handed a name for; only a missing value is no bar
 * (never a category called "null").
 */
import { rowFromEntries } from 'vizfootprint/data';
import type { BarDatum } from '../../charts/barProps.js';
import { boundField } from '../../charts/binding.js';
import { slotName } from '../../primitives/slotValues.js';
import { barSlotChannel } from '../barSlot.js';
import type { RenderEncodings, RenderRow } from '../types.js';
import type { MarksInput, PreparedMarks } from './types.js';
import { isNoValue, readerOf, tally, walkOf } from './walk.js';

export interface BarMarksInput extends MarksInput {
  /**
   * The bars, fixed, in order: one bar for each of these cells (named by
   * `slotName`), drawn even when no kept row falls in it, and a kept row whose
   * category is not among them counted `outside`. Pass the categories of all
   * the rows to keep the axis still while a filter narrows them. Absent: a bar
   * for each category a kept row holds, in the order the rows first hold it.
   */
  readonly categories?: readonly unknown[];
}

/** The bar chart's prepared marks: one `BarDatum` a category, with its count and the rows it counts. */
export function barMarks(input: BarMarksInput): PreparedMarks<BarDatum> {
  const field = boundField(input.encodings, barSlotChannel(input.encodings), 'category');
  const read = readerOf(field);
  const { keep, idOf } = walkOf(input);
  const count = tally();
  // `stand`: the value a bar stands for when no row is behind it (a fixed category's own); `cells`: the
  // distinct cells its rows hold, the only cells a press reads once a row is there
  const bars = new Map<string, { readonly stand: unknown; readonly cells: Set<unknown>; readonly rowIds: (string | undefined)[] }>();
  const fixed = input.categories !== undefined;
  for (const cell of input.categories ?? []) {
    const name = slotName(cell);
    if (!bars.has(name)) bars.set(name, { stand: cell, cells: new Set(), rowIds: [] });
  }
  for (const row of input.rows) {
    if (!keep(row)) {
      count.skip('filtered');
      continue;
    }
    const cell = read(row);
    if (isNoValue(cell)) {
      count.skip('noValue');
      continue;
    }
    const name = slotName(cell);
    let bar = bars.get(name);
    if (bar === undefined) {
      if (fixed) {
        count.skip('outside');
        continue;
      }
      bars.set(name, (bar = { stand: cell, cells: new Set(), rowIds: [] }));
    }
    // every distinct cell the bar's rows hold, so a press over `7` and `'7'` can refuse (the slot law)
    bar.cells.add(cell);
    bar.rowIds.push(idOf(row));
    count.draw();
  }
  const marks = [...bars].map(([category, bar]): BarDatum => {
    const held = [...bar.cells];
    return { category, cell: held.length > 0 ? held[0] : bar.stand, ...(held.length > 1 ? { cells: held } : {}), count: bar.rowIds.length, rowIds: bar.rowIds };
  });
  return { marks, drawn: count.drawn(), undrawn: count.undrawn() };
}

/**
 * The bars as the bar RENDERER takes its rows (`barRenderer`): one row a bar,
 * its cell under the slot field, its count under `count` and its rows under
 * `rowIds` (the renderer's default field names). Written through the cell
 * owner, so a slot field named `__proto__` is the row's own cell. A
 * `BarDatum` is what `VizBar` takes directly; this is the same bars for a
 * renderer that reads them by field.
 */
export function barRows(marks: readonly BarDatum[], encodings: RenderEncodings): RenderRow[] {
  const field = boundField(encodings, barSlotChannel(encodings), 'category');
  return marks.map((m) => rowFromEntries<unknown>([['count', m.count], ['rowIds', m.rowIds], [field, m.cell]]));
}
