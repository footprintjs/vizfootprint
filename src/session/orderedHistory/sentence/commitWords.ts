/**
 * THE WORDS OF ONE COMMIT — what a commit's value says, in plain words, below
 * every screen.
 *
 * The commit log's chip and the history reader's sentence both print these
 * words, so a person's log, an agent's read and a test can never say one
 * commit two ways. They were written inside the UI package first; they live
 * here now and the UI calls them (`ui/src/panels/format.ts`).
 *
 * A {@link Text} strategy says how text that came from outside — a column
 * name, a string value, an interval bound, a walk's seed — is printed. The
 * chip prints it as it is (React escapes it); a sentence a model will read
 * escapes and cuts it with the one owner of caller text (`../../../prose/quoted.ts`).
 */
import { isPairKind, neighbourhoodValueFromWire, readEnd, type NeighbourhoodValueBody, type ReadEnd } from '../../../data/index.js';
import { verbOf } from '../../../branches/features.js';
import { ANALYSIS_VIEW_PREFIX, LINK_VIEW_PREFIX } from '../../../branches/fold.js';
import type { CommitRecord } from '../../../log/index.js';

/** How a sentence prints text that came from outside. */
export type Text = (text: string) => string;

/** Text exactly as it came: the chip's strategy, which React escapes when it draws. */
export const asGiven: Text = (text) => text;

/** What the words of one commit read: its clause kind, the column it names, its value, and the pair of a two-column kind. */
export type CommitWordsInput = Pick<CommitRecord, 'viewId' | 'kind' | 'field' | 'value'> & { readonly fields?: readonly [string, string] };

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * The general words for a value that is there but that these words do not
 * recognise: a missing or malformed value of any kind. Never a raw dump of it,
 * and never "cleared" — "cleared" is said only for the record's clear shape, a
 * `null` value.
 */
const VALUE_NOT_SAID = 'a value these words cannot say';

/** The words for a column name that is not text. */
const COLUMN_NOT_NAMED = 'a column these words cannot name';

const CLEARED = '(cleared)';

/** The one-column clause kinds a `null` value clears (the two-column kinds clear their own way). */
const ONE_COLUMN_KINDS: ReadonlySet<unknown> = new Set(['point', 'interval', 'match']);

/**
 * Every exported function here takes any JSON value for every argument: an
 * input that is not an object reads as one with no fields, and a strategy that
 * is not a function prints text as given.
 */
const fieldsOf = (c: unknown): Readonly<Record<string, unknown>> => (c !== null && typeof c === 'object' && !Array.isArray(c) ? c as Record<string, unknown> : {});
const strategy = (text: unknown): Text => (typeof text === 'function' ? text as Text : asGiven);
const columnWords = (field: unknown, text: Text): string => (typeof field === 'string' ? text(field) : COLUMN_NOT_NAMED);

/**
 * Do this kind's plain words already NAME the columns they speak about?
 *
 * True for the two-column kinds: a cell reads "price 100 – 150 and category =
 * Formal" and a neighbourhood reads "Salmonellosis and its 12 neighbours", so
 * words that prefixed the joint label ("price × category", "source ↔ target")
 * would say everything twice, or imply the label is a column.
 */
export function isSelfDescribingKind(kind: string): boolean {
  return typeof kind === 'string' && isPairKind(kind); // the library's own list of the two-column kinds, never a second spelling of it
}

/** Text that came from outside, through the strategy; the empty text as `""`, so a value never reads as nothing. */
const textWords = (v: string, text: Text): string => (v === '' ? '""' : text(v));

/** A value a range end can be said by: a finite number or a string. */
const isSayable = (v: unknown): v is number | string => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/** One interval bound: a number rounds to 2dp, a string (an ISO date) as given. */
function boundWords(v: number | string, text: Text): string {
  return typeof v === 'number' ? String(round2(v)) : textWords(v, text);
}

/**
 * THE WORDS OF A RANGE — the one owner, for a commit's chip and sentence and
 * for a chart's range in force (`vizfootprint-ui/primitives/rangeInForce.ts`).
 * Each end is kept, left out (`{ exclusive: v }`) or absent (`null`); `say`
 * prints one end's value. A closed pair reads `20 – 30`; an end that leaves
 * its value out reads by its own comparison — numbers "more than" / "less
 * than", dates "after" / "before":
 *
 * | bounds | numbers | dates |
 * |---|---|---|
 * | `[a, b]` | `20 – 30` | `2026-01-01 – 2026-02-01` |
 * | `[a, {exclusive: b}]` | `at least 20, less than 30` | `from 2026-01-01, before 2026-02-01` |
 * | `[{exclusive: a}, b]` | `more than 20, up to 30` | `after 2026-01-01, up to 2026-02-01` |
 * | both left out | `more than 20, less than 30` | `after 2026-01-01, before 2026-02-01` |
 * | `[a, null]` | `at least 150` | `at least 2026-01-01` |
 * | `[{exclusive: a}, null]` | `more than 150` | `after 2026-01-01` |
 * | `[null, b]` | `up to 150` | `up to 2026-05-31` |
 * | `[null, {exclusive: b}]` | `less than 150` | `before 2026-05-31` |
 *
 * A pair is dated when an end's value is a string. `undefined` for anything
 * that is not a pair of such ends with at least one present — the caller says
 * that in its own words.
 */
export function rangeWords(bounds: unknown, say: (value: number | string) => string): string | undefined {
  if (!Array.isArray(bounds) || bounds.length !== 2) return undefined;
  const lo = readEnd(bounds[0]);
  const hi = readEnd(bounds[1]);
  if ((lo === null && hi === null) || [lo, hi].some((end) => end !== null && !isSayable(end.value))) return undefined;
  const dated = typeof lo?.value === 'string' || typeof hi?.value === 'string';
  const said = (end: ReadEnd): string => say(end.value as number | string);
  if (lo !== null && hi !== null && !lo.exclusive && !hi.exclusive) return `${said(lo)} – ${said(hi)}`;
  const low = lo === null ? [] : [`${lo.exclusive ? (dated ? 'after' : 'more than') : dated && hi !== null ? 'from' : 'at least'} ${said(lo)}`];
  const high = hi === null ? [] : [`${hi.exclusive ? (dated ? 'before' : 'less than') : 'up to'} ${said(hi)}`];
  return [...low, ...high].join(', ');
}

/** An interval's plain words — {@link rangeWords} with each value said as a bound; `undefined` for anything else. */
function intervalWords(v: unknown, text: Text): string | undefined {
  return rangeWords(v, (bound) => boundWords(bound, text));
}

/** One scalar in plain words: `∅` for the blank value, 2dp for a fractional number, the value itself otherwise; `undefined` for anything that is not a scalar. */
function scalarWords(v: unknown, text: Text): string | undefined {
  if (v === null) return '∅';
  if (typeof v === 'number') return Number.isFinite(v) ? String(Number.isInteger(v) ? v : round2(v)) : undefined;
  if (typeof v === 'string') return textWords(v, text);
  if (typeof v === 'boolean') return String(v);
  return undefined;
}

/**
 * A neighbourhood's plain words: the SEED, how many nodes the walk found
 * beside it, and the question that found them — "Salmonellosis and its 12
 * neighbours (ego, 1 hop)".
 *
 * The count is counted, not read off `hops`: `hops` is the question and `ids`
 * the answer, and this line reports the answer, the seed left out. `hops: null`
 * is a path that found none, so it reads "no path". "Its N neighbours" is a
 * claim only an EGO walk earns; every other derivation reports "N more nodes".
 */
function neighbourhoodWords(body: NeighbourhoodValueBody, text: Text): string | undefined {
  const seed = scalarWords(body.seed, text);
  if (seed === undefined || (body.hops !== null && !Number.isFinite(body.hops))) return undefined;
  const others = body.ids.filter((id) => id !== body.seed).length;
  const far = body.hops === null ? 'no path' : `${body.hops} hop${body.hops === 1 ? '' : 's'}`;
  const found = body.derivation === 'ego' ? (others === 1 ? 'its 1 neighbour' : `its ${others} neighbours`) : others === 1 ? '1 more node' : `${others} more nodes`;
  return `${seed} and ${found} (${text(body.derivation)}, ${far})`;
}

/** One cell side in plain words: "price 100 – 150" (interval) / "category = Formal" (point). */
function cellSideWords(field: string, side: unknown, text: Text): string | undefined {
  // an array side is the interval side; its elements are the wire's bounds
  const words = Array.isArray(side) ? intervalWords(side, text) : scalarWords(side, text);
  if (words === undefined) return undefined;
  return Array.isArray(side) ? `${text(field)} ${words}` : `${text(field)} = ${words}`;
}

/** A cell's two columns, when they are two column names. */
function columnPair(fields: unknown): readonly [string, string] | undefined {
  return Array.isArray(fields) && fields.length === 2 && typeof fields[0] === 'string' && typeof fields[1] === 'string' ? [fields[0], fields[1]] : undefined;
}

/** A match body's plain words — "in {A, B}" / "not in {A, B}"; `undefined` unless it is a list of scalars with an optional boolean polarity. */
function matchWords(v: unknown, text: Text): string | undefined {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const { values, exclude } = v as { values?: unknown; exclude?: unknown };
  if (!Array.isArray(values) || (exclude !== undefined && typeof exclude !== 'boolean')) return undefined;
  const items = values.map((item) => scalarWords(item, text));
  if (items.some((item) => item === undefined)) return undefined;
  return `${exclude === true ? 'not in' : 'in'} {${items.join(', ')}}`;
}

/** A `link` commit's value: the edge as a LinkDecl (null = un-declared). */
function isLinkValue(v: unknown): v is { source: string; kind: string; target: string; response: string } {
  if (v === null || typeof v !== 'object') return false;
  const edge = v as Record<string, unknown>;
  return typeof edge.source === 'string' && typeof edge.kind === 'string' && typeof edge.target === 'string' && typeof edge.response === 'string';
}

/** A commit's value in words, or `undefined` when these words do not recognise it. */
function valueWords(c: Readonly<Record<string, unknown>>, text: Text): string | undefined {
  const { kind, value } = c;
  if (kind === 'cell') {
    if (value === null) return CLEARED;
    const pair = columnPair(c.fields);
    if (pair === undefined || !Array.isArray(value) || value.length !== 2) return undefined;
    const first = cellSideWords(pair[0], value[0], text);
    const second = cellSideWords(pair[1], value[1], text);
    return first === undefined || second === undefined ? undefined : `${first} and ${second}`;
  }
  if (kind === 'interval') return value === null ? CLEARED : intervalWords(value, text);
  if (kind === 'match') return value === null ? CLEARED : matchWords(value, text);
  if (kind === 'neighbourhood') {
    if (value === null) return CLEARED;
    // read through the library's own door: a body carrying no id list is not a walk to report
    const walk = neighbourhoodValueFromWire(value);
    return walk === null ? undefined : neighbourhoodWords(walk, text);
  }
  // layer 4: an edited edge
  if (isLinkValue(value)) return `${text(value.source)} ${text(value.kind)} → ${text(value.target)}: ${text(value.response)}`;
  return scalarWords(value, text);
}

/**
 * A compact, safe rendering of a commit's VALUE (never a raw dump). An interval
 * bound may itself be `null` (half-open: "at least 150" / "up to 2026-05-31"),
 * never a made-up opposite bound, or leave its value out ("less than 30") —
 * {@link rangeWords}. A CELL reads as its two sides joined with
 * "and" — "price 100 – 150 and category = Formal". A value missing or malformed
 * for its kind reads {@link VALUE_NOT_SAID}; "(cleared)" is said only for a
 * `null` value on a clause kind that a `null` clears.
 */
export function commitValueWords(c: Pick<CommitWordsInput, 'kind' | 'value' | 'fields'>, text: Text = asGiven): string {
  return valueWords(fieldsOf(c), strategy(text)) ?? VALUE_NOT_SAID;
}

/**
 * `analysis`/`test`, named by the analysis the viewId carries — bare when the
 * viewId is not one of ours (a foreign log). The two analysis lanes carry the
 * ACT in their value slot (`{ id, table, def? }`), a record to replay from and
 * not a value to read, so their words name WHICH analysis instead.
 */
export function analysisLaneWords(field: string, viewId: string, text: Text = asGiven): string | undefined {
  const lane = field === '__analysis__' ? 'analysis' : field === 'pValue' ? 'test' : undefined;
  if (lane === undefined) return undefined;
  return typeof viewId === 'string' && viewId.startsWith(ANALYSIS_VIEW_PREFIX) ? `${lane} ${strategy(text)(viewId.slice(ANALYSIS_VIEW_PREFIX.length))}` : lane;
}

/**
 * Was this commit a CLEAR of a one-column selection — a point, interval or
 * match select or filter whose value is `null`? The same rule the ordered
 * history uses to call an act `clear` (`../journal.ts`), so the two can never
 * disagree about which commits cleared something.
 */
export function clearsOneColumn(c: Pick<CommitWordsInput, 'viewId' | 'kind' | 'value'>): boolean {
  const { viewId, kind, value } = fieldsOf(c);
  if (value !== null || !ONE_COLUMN_KINDS.has(kind)) return false;
  const verb = verbOf({ viewId: typeof viewId === 'string' ? viewId : '', kind: kind as CommitRecord['kind'] });
  return verb === 'select' || verb === 'filter';
}

/**
 * THE WORDS OF ONE COMMIT, as its chip in the commit log reads them:
 *
 * - an analysis lane: which analysis ("analysis rate", "test lift");
 * - a two-column kind: its own words ("price 100 – 150 and category = Formal");
 * - a cleared one-column selection: "price (cleared)";
 * - a match: "category in {A, B}";
 * - an edited link: the edge ("bar select → table: filter");
 * - a value missing or malformed for its kind: "price (a value these words cannot say)";
 * - anything else: "price = 100".
 */
export function commitWords(c: CommitWordsInput, text: Text = asGiven): string {
  const say = strategy(text);
  const commit = fieldsOf(c);
  const viewId = typeof commit.viewId === 'string' ? commit.viewId : '';
  const lane = typeof commit.field === 'string' ? analysisLaneWords(commit.field, viewId, say) : undefined;
  if (lane !== undefined) return lane;
  const field = columnWords(commit.field, say);
  const value = valueWords(commit, say);
  if (value === undefined) return `${field} (${VALUE_NOT_SAID})`;
  if (isSelfDescribingKind(commit.kind as string)) return value;
  if (clearsOneColumn(commit as CommitWordsInput)) return `${field} (cleared)`;
  if (commit.kind === 'match') return `${field} ${value}`;
  if (viewId.startsWith(LINK_VIEW_PREFIX)) return value;
  return `${field} = ${value}`;
}
