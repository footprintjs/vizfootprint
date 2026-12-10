/**
 * THE WORDS OF A CLEAR OF SEVERAL SELECTIONS IN ONE COMMIT — "cleared 3
 * selections: price, region, date".
 *
 * The commit names what it cleared (`CommitRecord.clears`, `../../../log/clears.ts`);
 * these words say how many, then each selection by its field (a pair kind by
 * its joint label, as its own clear says it), in the order it was cleared. A
 * long list is cut by the one list rule (`../../../prose/listed.ts`, `listed` in
 * the options). With `chartOf` (the caller's `labels`, through the one owner of
 * a chart's words, `./commitWords.ts` · `chartWords`), each selection is
 * followed by the chart the host labelled for its view, so two views on one
 * column read apart: "cleared 2 selections: category on "Sales", category on
 * "Stock"". A list whose entries these words cannot read is said by its count
 * alone; anything that is not a list is no clear of several selections.
 */
import { listed } from '../../../prose/listed.js';
import type { Text } from './commitWords.js';

/** How many selections a clear of several cleared, or `undefined` when `clears` is not a non-empty list. */
export function clearedCount(clears: unknown): number | undefined {
  return Array.isArray(clears) && clears.length > 0 ? clears.length : undefined;
}

/** "cleared 3 selections: price, region, date", or `undefined` when `clears` is not a non-empty list. `chartOf` gives ` on "<label>"` for a view the host labelled, `''` otherwise. */
export function clearAllWords(clears: unknown, say: Text, shown?: unknown, chartOf?: (viewId: string) => string): string | undefined {
  const n = clearedCount(clears);
  if (n === undefined) return undefined;
  const fields = (clears as readonly unknown[]).map((entry) => {
    const { field, viewId } = (entry !== null && typeof entry === 'object' ? entry : {}) as { readonly field?: unknown; readonly viewId?: unknown };
    if (typeof field !== 'string') return undefined;
    return `${say(field)}${chartOf !== undefined && typeof viewId === 'string' ? chartOf(viewId) : ''}`;
  });
  const count = `cleared ${n} selection${n === 1 ? '' : 's'}`;
  return fields.every((f): f is string => f !== undefined) ? `${count}: ${listed(fields, ', ', shown)}` : count;
}
