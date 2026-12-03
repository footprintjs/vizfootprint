/**
 * WHAT A SELECTION'S LINKS REACH, AND HOW MANY ROWS A LINKED CHART KEEPS —
 * carried from the wire into the screen's state, never worked out here.
 *
 * The session derives three keys at the cursor (`src/session/types.ts`):
 * `SelectionInfo.reaches` (the charts a selection's links send it to, with
 * the response and how it arrived), `ClearedSelectionInfo.released` (the
 * charts a clear let go) and `ViewInfo.rowCount` (the rows a chart keeps
 * under the filters that reach it). Both hosts pass their rows through
 * `sessionView.ts` · `mapSelections` and `mapViews`, so both come through
 * here.
 *
 * Read the way the adapter reads every served shape (`narrowedForOf`'s
 * rules): an entry it cannot read is DROPPED, never padded or guessed; an
 * optional half that is malformed degrades to absent alone; a key with
 * nothing left is absent, never `[]`. Every field is read as an OWN data
 * property, so a `__proto__` key on the wire or an inherited field is never
 * read as data.
 *
 * No component reads these yet: the screen draws what it drew before.
 */
import type { ReachedViewView } from './types.js';

const RESPONSES: ReadonlySet<unknown> = new Set(['filter', 'highlight', 'navigate', 'mirror']);
const HOWS: ReadonlySet<unknown> = new Set(['direct', 'travelled', 'narrowed']);
const HELD: ReadonlySet<unknown> = new Set(['leave', 'excludeAll']);

/** The object's own value under `key`, or undefined — an inherited value is not on the wire. */
function own(raw: unknown, key: string): unknown {
  return typeof raw === 'object' && raw !== null && Object.prototype.hasOwnProperty.call(raw, key) ? (raw as Record<string, unknown>)[key] : undefined;
}

/** One `reaches` entry, whole, or nothing: a chart, a response and a way it arrived are its required half. */
function reachedOf(raw: unknown): ReachedViewView | undefined {
  const [view, response, how, held, label] = ['view', 'response', 'how', 'held', 'label'].map((key) => own(raw, key));
  if (typeof view !== 'string' || !RESPONSES.has(response) || !HOWS.has(how)) return undefined;
  return {
    view,
    response: response as ReachedViewView['response'],
    how: how as ReachedViewView['how'],
    ...(HELD.has(held) ? { held: held as NonNullable<ReachedViewView['held']> } : {}),
    ...(typeof label === 'string' ? { label } : {}),
  };
}

/** A selection row's `reaches`, entry by entry; absent when none survives. */
export function reachesOf(row: unknown): { readonly reaches?: readonly ReachedViewView[] } {
  const raw = own(row, 'reaches');
  if (!Array.isArray(raw)) return {};
  const reaches = raw.map(reachedOf).filter((entry): entry is ReachedViewView => entry !== undefined);
  return reaches.length > 0 ? { reaches } : {};
}

/** A cleared row's `released`: the chart ids that are strings; absent when none is. */
export function releasedOf(row: unknown): { readonly released?: readonly string[] } {
  const raw = own(row, 'released');
  if (!Array.isArray(raw)) return {};
  const released = raw.filter((view): view is string => typeof view === 'string');
  return released.length > 0 ? { released } : {};
}

/** A view row's `rowCount`: a whole number at or above zero, or absent. */
export function rowCountOf(row: unknown): { readonly rowCount?: number } {
  const raw = own(row, 'rowCount');
  return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 ? { rowCount: raw } : {};
}
