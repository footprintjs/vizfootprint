import { type MatchClause, type Row, type SortSpec, cellOf } from 'vizfootprint/data';
import { relationEdgeId } from 'vizfootprint/def';
import { sortedByWords } from '../arrangement.js';
import { numberText } from '../../primitives/amount.js';
import type { SheetWindow } from '../types.js';

/** The header's toggle: none → ascending → descending → none. One column at a time. */
export function nextSort(current: readonly SortSpec[] | undefined, field: string): readonly SortSpec[] | undefined {
  const now = current?.[0];
  if (now === undefined || now.field !== field) return [{ field, dir: 'asc' }];
  // the KEY is carried over, not rebuilt: the toggle turns the DIRECTION, and rebuilding it
  // would silently move where absent values land — a second change nothing in the words says
  if (now.dir === 'asc') return [{ ...now, dir: 'desc' }];
  return undefined;
}

/** What an engine that declares it cannot sort, and offers no sentence of its own, is saying. */
export const SHEET_ENGINE_CANNOT_SORT = 'this engine cannot sort';

/**
 * The sentence under a header with no sort toggle — or NOTHING, when there is
 * nothing to say.
 *
 * The ENGINE is the one reason a reader is owed words for: it refuses
 * something a person would reasonably try, and the refusal is a fact about the
 * data layer they cannot otherwise learn. A sheet whose host wired no sort
 * DOOR is a different case entirely — it claims nothing and hides nothing (no
 * toggle and no arrow to offer, and, when the host holds no order either,
 * nothing about one in the readout), so there is no lie to correct, and
 * printing "nobody wired this" over every column would be scolding a developer
 * in a reader's face while stealing a row of their table.
 * That fact belongs in `./README.md`. WHY it matters that this stays the
 * engine's alone: the header's second line is paid for out of the body's
 * height, so a sentence here costs a row of data.
 */
export function noSortWords(engineCanSort: boolean, engineSaid: string | null | undefined): string | undefined {
  return engineCanSort ? undefined : (engineSaid ?? SHEET_ENGINE_CANNOT_SORT);
}

/** A cell as text. An absent value is blank — never the word "null", never a zero. */
export function cellText(value: unknown): string {
  return value === null || value === undefined ? '' : String(value);
}

/**
 * The readout: which rows, of how many, at what version, in what order, and
 * how many columns are OFF the screen. Never a range past the count.
 *
 * WHY the hidden columns are counted here: a grid missing a column looks
 * exactly like a table that never had one, and a person who cannot see that
 * something is hidden cannot ask for it back. The count is the one fact that
 * makes the "show all" control beside it make sense.
 */
export function statusWords(win: SheetWindow | null, sort: readonly SortSpec[] | undefined, hiddenCount = 0): string {
  if (win === null) return 'reading the first window…';
  const last = win.rows.length === 0 ? 0 : Math.min(win.start + win.rows.length, win.count);
  const first = last === 0 ? 0 : Math.min(win.start + 1, last);
  const parts = [`rows ${numberText(first)}–${numberText(last)} of ${numberText(win.count)}`, win.version === null ? 'no data version' : `version ${win.version}`];
  if (sort !== undefined && sort.length > 0) parts.push(sortedByWords(sort)); // the rail's own words, so one arrangement never reads two ways
  if (hiddenCount > 0) parts.push(`${hiddenCount} hidden`);
  return parts.join(' · ');
}

/**
 * WHAT THE WINDOW SAYS ABOUT A CLAUSE THAT FILTERED NOTHING — one sentence per
 * narrowed clause, and nothing at all when none was.
 *
 * A selection somewhere else on the dashboard can REACH this sheet and name a
 * column this table does not have. The rows come back unfiltered and correct,
 * which is exactly the problem: a person who brushed another view is looking at
 * a sheet that ignored them, with nothing on screen saying so. The engine
 * already states the fact (`ReachingClause.narrowed`) — this is the one place
 * it is read out.
 *
 * The library's `reason` is QUOTED, never re-worded: it is the same sentence the
 * export receipt and `why()` carry, and a grid that paraphrased it would make
 * one fact read two ways. This adds only what the library could not know — WHICH
 * view's selection it was, which is a fact about the window, not about the table.
 *
 * And it names that view the way a PERSON knows it: `fromLabel` is the declared
 * label the session already resolved (`ReachingClause.fromLabel` — the answer
 * names the view, so the answer carries the name), and `from` — the raw address,
 * `spread~buckets` and all — is the fallback for a def that declared no label.
 * The sheet never resolves a label of its own: a second lookup here would drift
 * from the one the receipt and every other consumer read.
 *
 * WHY a sentence EACH and not one summary line (the `arrangementSaid`
 * precedent): two views can both reach a sheet and both be unjudgeable, on
 * different columns. Collapsing them would name one and hide the other, and the
 * hidden one is exactly the brush whose reader is already confused.
 */
export function narrowedSaid(win: SheetWindow | null): readonly string[] {
  return (win?.clauses ?? []).flatMap((c) => (c.narrowed === undefined ? [] : [`the selection from ${c.fromLabel ?? c.from} filtered nothing here \u00b7 ${c.narrowed.reason}`]));
}

/**
 * `narrowedSaid`'s twin for a clause that REACHED THIS SHEET THROUGH A
 * RELATION (`ReachingClause.via`): "the selection from X reached these rows
 * through <relation> · N <far> values" — the consumer's vantage, where the
 * thing to name is the source and the way it got here. The relation is named
 * by the def's own `label` when it declares one and otherwise spelled as the
 * def door spells an edge (`relationEdgeId`) — the chip's `travelledWords`
 * makes the same choice from the source's side, so one fact reads one way.
 * The source is named as `narrowedSaid` names it: the declared label, else
 * the address. One sentence per travelled clause, for `narrowedSaid`'s reason.
 * A WALK travelled by identity (`via.from` is the neighbourhood itself —
 * `src/session/session.ts` · `travelByIdentity`): nothing was joined, so no
 * relation is quoted — "the walk from X reached these rows as its walked set
 * · N <far> values" — the chip's `travelledWords` says the same from the
 * source's side.
 */
export function travelledSaid(win: SheetWindow | null): readonly string[] {
  return (win?.clauses ?? []).flatMap((c) => {
    if (c.via === undefined) return [];
    // `via` rides only a travelled `match` (`src/session/clausesReaching.ts` · `travelledTo`), so the values are the set the pick became
    const set = c.clause as MatchClause;
    const size = `\u00b7 ${numberText(set.values.length)} ${set.field} values`;
    if (c.via.from.kind === 'neighbourhood') return [`the walk from ${c.fromLabel ?? c.from} reached these rows as its walked set ${size}`];
    const through = c.via.label ?? c.via.path.map((hop) => relationEdgeId(hop.from, hop.to)).join(', ');
    return [`the selection from ${c.fromLabel ?? c.from} reached these rows through ${through} ${size}`];
  });
}

/** Format only values actually carried by this row, including columns named like object members. */
export function columnText(row: Row, name: string): string {
  return cellText(cellOf(row, name));
}
