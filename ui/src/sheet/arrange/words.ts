import type { SortSpec } from 'vizfootprint/data';
import { SHEET_SORT_PROP, type SheetArrangementValues, type SheetArrangementProp } from './schema.js';
import { frozenCount } from './codecs.js';

/** Which way a direction runs, as the ONE glyph pair this folder speaks — the rail, the readout and the header all spend it. */
export function sortArrow(dir: SortSpec['dir']): string {
  return dir === 'asc' ? '↑' : '↓';
}

/** One sort key in the words a person reads: the column, and which way it runs. */
export function sortPhraseOf(key: SortSpec): string {
  return `${key.field} ${sortArrow(key.dir)}`;
}

/**
 * The whole arrangement in words — EVERY key, in order. WHY not "and 2 more":
 * two different arrangements of the same length would then read identically, and
 * the words are the only account of the act a person scrolling the rail has.
 * `setLayout`'s `order` note names every member for the same reason.
 */
export function sortedByWords(sort: readonly SortSpec[]): string {
  return `sorted by ${sort.map(sortPhraseOf).join(', ')}`;
}

/** Do two name lists hold the same names in the same places? The one comparison the "moved X first" sentence rests on. */
function sameNames(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

/**
 * THE FOUR SENTENCES, one per prop — each WITHOUT the sheet's name, which
 * `arrangementWords` puts in front of all four so no prop can spell the
 * heading its own way.
 *
 * Mapped over the same value table as the codecs, so a fifth prop is a compile
 * error here too: an act that landed with no words would be a step on the
 * trace a reader could not account for.
 */
const SENTENCES: { readonly [P in SheetArrangementProp]: (before: SheetArrangementValues[P], after: SheetArrangementValues[P]) => string } = {
  // the sort names EVERY key (see `sortedByWords`) — the before is not needed: an
  // order is stated whole, never as a change to another one
  sort: (_before, after) => (after === undefined || after.length === 0 ? 'sort cleared' : sortedByWords(after)),
  hidden: (before, after) => {
    const was = before ?? [];
    const now = after ?? [];
    if (now.length === 0) return 'showed every column'; // the readout's "show all", said as what it did
    const gained = now.filter((name) => !was.includes(name));
    const lost = was.filter((name) => !now.includes(name));
    // ONE column at a time is what the header menu lands, so that is the sentence a
    // reader sees for a gesture: the name, not a tally
    if (gained.length === 1 && lost.length === 0) return `hid ${gained[0]!}`;
    if (lost.length === 1 && gained.length === 0) return `showed ${lost[0]!}`;
    // a WHOLE list landed at once (a host restoring one, never a menu gesture): the
    // count is the honest summary, and the commit's own value is the account of which
    return `hid ${now.length} ${now.length === 1 ? 'column' : 'columns'}`;
  },
  order: (before, after) => {
    const was = before ?? [];
    const now = after ?? [];
    if (now.length === 0) return 'order cleared';
    const first = now[0]!;
    // "move first" is one name pulled to the front with nothing else disturbed — the
    // sentence for the gesture; anything else states the leading order whole
    if (sameNames(now.slice(1), was.filter((name) => name !== first))) return `moved ${first} first`;
    return `order ${now.join(', ')}`;
  },
  // one frozen column is this grid's own law (the key stays put), so landing it is
  // UNFREEZING — never "froze 1 column", which would claim an act that changed nothing
  frozen: (_before, after) => {
    const count = frozenCount(after);
    return count <= 1 ? 'unfroze' : `froze ${count} columns`;
  },
};

/**
 * THE PLAIN WORDS the commit rail shows for one arrangement act — the cause's
 * intent, never the value.
 *
 * ONE owner of every sentence, for the same reason `sortArrow` owns the glyph
 * pair: the rail is the only account a person scrolling past an act has, and
 * two doors writing their own words would eventually disagree about what the
 * same gesture did.
 */
export function arrangementWords<P extends SheetArrangementProp>(viewId: string, prop: P, before: SheetArrangementValues[P], after: SheetArrangementValues[P]): string {
  // WHY the cast: `SENTENCES[prop]` is the union of the four writers until `prop` is a
  // single literal — the mapped type has already pinned each sentence to its own prop
  const say = SENTENCES[prop] as (before: SheetArrangementValues[P], after: SheetArrangementValues[P]) => string;
  return `${viewId}: ${say(before, after)}`;
}

/**
 * The words a SORT act lands with — kept as its own name because it is the one
 * arrangement whose sentence a caller with no BEFORE can still write, and
 * because `setSheetSort` was public before the other three existed.
 */
export function sortWords(viewId: string, sort: readonly SortSpec[] | undefined): string {
  return arrangementWords(viewId, SHEET_SORT_PROP, undefined, sort);
}

/**
 * WHAT THE STATUS LINE SAYS ABOUT THE ARRANGEMENT ITSELF — the facts a person
 * cannot otherwise learn, and NOTHING when there is nothing to say.
 *
 * All three are about the trace disagreeing with the table, never about a door
 * a host did not wire, which is why they are said whether or not this sheet can
 * arrange anything: a reader of a story page is owed them too.
 *
 * - The KEY cannot be hidden (R3). A trace may hold a list that names it — a
 *   host landing one by hand, an older wire — and the grid keeps drawing it and
 *   says why, rather than obeying and leaving a grid nobody can read.
 * - A name the table does not have is IGNORED (R6): a branch without the derived
 *   column, or a refreshed schema that dropped one. Said once; the trace is never
 *   rewritten to match, because that would forge the record of an act.
 * - An arrangement that hides EVERY column leaves nothing to read. The grid asks
 *   for no window at all rather than quietly showing the whole table back, and
 *   the "show all" control beside this sentence is the way out.
 */
export function arrangementSaid(said: { readonly key: string | undefined; readonly hidden: readonly string[] | undefined; readonly missing: readonly string[]; readonly empty: boolean }): readonly string[] {
  const words: string[] = [];
  if (said.key !== undefined && (said.hidden ?? []).includes(said.key)) words.push(`the key column ${said.key} is the row's identity — it cannot be hidden`);
  if (said.missing.length > 0) words.push(`the arrangement names ${said.missing.join(', ')}, which this table does not have`);
  if (said.empty) words.push('the arrangement hides every column — show one to read the rows');
  return words;
}
