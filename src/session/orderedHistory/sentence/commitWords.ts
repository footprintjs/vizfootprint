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
 * Either way each piece passes the strategy exactly once (`./text.ts`); a
 * view's label and an added column's words are also cut by the one bound on
 * both doors, because they are text the chip never said before.
 */
import { isPairKind, neighbourhoodValueFromWire, readEnd, type NeighbourhoodValueBody, type ReadEnd } from '../../../data/index.js';
import { DAY_START, lowAboveHigh, readStoredRange, saysItsMoment, type StoredRange } from '../../../data/rangeEnd.js';
import { verbOf } from '../../../branches/features.js';
import { ANALYSIS_VIEW_PREFIX, LINK_VIEW_PREFIX, isClearAll } from '../../../branches/fold.js';
import type { CommitRecord } from '../../../log/index.js';
import { sortSentence } from './sortWords.js';
import { windowSentence } from './windowWords.js';
import { listed } from '../../../prose/listed.js';
import { addedColumnWords, declaredNamesWords } from './addedColumn.js';
import { clearAllWords } from './clearAllWords.js';
import { ANNOTATION_VIEW_PREFIX, storedFinding } from '../../../log/chartFinding.js';
import { readOptions, type ReadOptions, type WordsOptions } from './options.js';
import { round2, scalarWords, textWords } from './scalar.js';
import { wordsFor, type Words } from './text.js';

/** How a sentence prints text that came from outside. */
export type Text = (text: string) => string;

/** Text exactly as it came: the chip's strategy, which React escapes when it draws. */
export const asGiven: Text = (text) => text;

/**
 * What the words of one commit read: its clause kind, the column it names, its
 * value, the pair of a two-column kind, and what a clear of several selections
 * cleared (`clears`, on that one commit only).
 */
export type CommitWordsInput = Pick<CommitRecord, 'viewId' | 'kind' | 'field' | 'value'> & { readonly fields?: readonly [string, string]; readonly clears?: CommitRecord['clears'] };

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

/** The field an analysis act lands under (`../../namespaces.ts` · `ANALYSIS_FIELD`, spelled here so this folder reads no session module). */
const ANALYSIS_FIELD = '__analysis__';

/** The one-column clause kinds a `null` value clears (the two-column kinds clear their own way). */
const ONE_COLUMN_KINDS: ReadonlySet<unknown> = new Set(['point', 'interval', 'match']);

/**
 * Every exported function here takes any JSON value for every argument: an
 * input that is not an object reads as one with no fields, and a strategy that
 * is not a function prints text as given.
 */
const fieldsOf = (c: unknown): Readonly<Record<string, unknown>> => (c !== null && typeof c === 'object' && !Array.isArray(c) ? c as Record<string, unknown> : {});
/** The caller's strategy as the words use it (`./text.ts`): every piece of outside text through it exactly once. */
const strategy = (text: unknown): Words => wordsFor(typeof text === 'function' ? text as Text : asGiven);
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

/** A value a range end can be said by: a finite number or a string. */
const isSayable = (v: unknown): v is number | string => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/** One interval bound: a number rounds to 2dp, a string (an ISO date) as given. */
function boundWords(v: number | string, text: Text): string {
  return typeof v === 'number' ? String(round2(v)) : textWords(v, text);
}

/** The words of `[null, null]`, which only a record written before the rule for two ends holds: every row. */
const NO_BOUND = 'any value (no bound on either side)';
const AS_TEXT = 'compared as text';
const LOW_ABOVE_HIGH = 'keeps no row: the low end is above the high end';
const TWO_KINDS = 'keeps no row: the ends are of two kinds';

/**
 * WHAT A STORED RANGE'S WORDS ADD WHEN IT IS NOT READ AS ITS TWO ENDS SAY
 * (`../../../data/rangeEnd.ts` · `readStoredRange`, the reading both engines
 * ask): text ends are compared as text, never as dates; a low end above the
 * high end, or a number beside text, keeps no row. `undefined` for the
 * documented reading, which is every range an act door admits. Asked only of
 * ends the words can say (a string or a finite number), so a range that reads
 * as `nothing` here is a number beside a string.
 */
function readingWords(stored: StoredRange): string | undefined {
  const reversed = lowAboveHigh(stored) ? LOW_ABOVE_HIGH : undefined;
  if (stored.reads === 'text') return reversed === undefined ? AS_TEXT : `${AS_TEXT}; ${reversed}`;
  return stored.reads === 'nothing' ? TWO_KINDS : reversed;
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
 * | `[a, b]` | `20 – 30` | `2026-01-01 – 2026-02-01 00:00 UTC` |
 * | `[a, {exclusive: b}]` | `at least 20, less than 30` | `from 2026-01-01, before 2026-02-01` |
 * | `[{exclusive: a}, b]` | `more than 20, up to 30` | `after 2026-01-01 00:00 UTC, up to 2026-02-01 00:00 UTC` |
 * | both left out | `more than 20, less than 30` | `after 2026-01-01 00:00 UTC, before 2026-02-01` |
 * | `[a, null]` | `at least 150` | `at least 2026-01-01` |
 * | `[{exclusive: a}, null]` | `more than 150` | `after 2026-01-01 00:00 UTC` |
 * | `[null, b]` | `up to 150` | `up to 2026-05-31 00:00 UTC` |
 * | `[null, {exclusive: b}]` | `less than 150` | `before 2026-05-31` |
 *
 * THE WORDS SAY WHAT THE ENGINE COMPARES. A date with no time is compared as
 * one moment, 00:00 UTC of its day. On a kept high end and on a low end that
 * leaves its value out, a bare day would read as the whole day, so there the
 * moment is said, and beside an end that names a time of day too
 * (`../../../data/rangeEnd.ts` · `saysItsMoment`, always spelled `00:00 UTC`);
 * "from", "at least" and "before" a day already mean what they say. Two kept
 * ends that are one day are one moment and are said as one,
 * `2026-05-31 00:00 UTC`, never as a range of itself. The words are made
 * from the range alone and are not told what the column holds, so the moment
 * is said on every column.
 *
 * `say` IS HANDED THE END'S VALUE, AS WRITTEN, and nothing else: a chart's
 * date formatter, a host's escaping. Whatever these words add to an end (the
 * moment) or to the range (its reading) is added here, outside `say`, so a
 * caller's formatter never meets a string no column holds.
 *
 * A RANGE STORED UNDER AN OLDER READING SAYS ITS READING, after its ends
 * (`readingWords`). No act door admits one of these today; a record written
 * before the rule for two ends may hold one, and it is read as it was written:
 *
 * | stored range | words |
 * |---|---|
 * | `['Jan 5 2020', null]` | `at least Jan 5 2020 (compared as text)` |
 * | `['apple', 'banana']` | `apple – banana (compared as text)` |
 * | `[{exclusive: 'apple'}, null]` | `after apple (compared as text)` |
 * | `['banana', 'apple']` | `banana – apple (compared as text; keeps no row: the low end is above the high end)` |
 * | `[3, 1]` | `3 – 1 (keeps no row: the low end is above the high end)` |
 * | `['2026-02-01', '2026-01-01']` | `2026-02-01 – 2026-01-01 00:00 UTC (keeps no row: the low end is above the high end)` |
 * | `[1, '2020-01-05']` | `1 – 2020-01-05 (keeps no row: the ends are of two kinds)` |
 * | `[null, null]` | `any value (no bound on either side)` |
 *
 * The words follow the reading: a pair the engines read as malformed (an
 * `undefined` end, in-process only) keeps no row and has no words here.
 *
 * A pair is dated when an end's value is a string. `undefined` for anything
 * that is not a pair of such ends — the caller says that in its own words.
 */
export function rangeWords(bounds: unknown, say: (value: number | string) => string): string | undefined {
  const range = sayableRange(bounds);
  if (range === undefined) return undefined;
  if (range.stored.reads === 'every') return NO_BOUND;
  const { lo, hi, stored } = range;
  const ends = (): string => {
    if (lo !== null && hi !== null && !lo.exclusive && !hi.exclusive) {
      // one day, both ends kept, read as moments: one moment, said once
      if (lo.value === hi.value && saysItsMoment(range.bounds, 0)) return endValueWords(range, 1, say);
      return `${endValueWords(range, 0, say)} – ${endValueWords(range, 1, say)}`;
    }
    const low = lo === null ? [] : [lo.exclusive ? leftOutWords(range, 0, say) : `${range.dated && hi !== null ? 'from' : 'at least'} ${endValueWords(range, 0, say)}`];
    const high = hi === null ? [] : [hi.exclusive ? leftOutWords(range, 1, say) : `up to ${endValueWords(range, 1, say)}`];
    return [...low, ...high].join(', ');
  };
  const reading = readingWords(stored);
  return reading === undefined ? ends() : `${ends()} (${reading})`;
}

/**
 * ONE END OF A RANGE, SAID BY ITSELF — what a brush's thumb says for the end
 * it holds (`vizfootprint-ui/primitives/rangeInForce.ts` · `endSaid`), in the
 * words {@link rangeWords} uses for the same end of the same range: a kept
 * end as its value (and its moment, where the range's words say it), an end
 * that leaves its value out by its own comparison ("less than 30", "after
 * 2026-01-01 00:00 UTC"). `at` is the end: 0 low, 1 high. `say` is handed the
 * end's value as written. `undefined` for an absent end and for a pair
 * {@link rangeWords} has no words for.
 */
export function rangeEndWords(bounds: unknown, at: 0 | 1, say: (value: number | string) => string): string | undefined {
  const range = sayableRange(bounds);
  const end = at === 0 ? range?.lo : range?.hi;
  if (range === undefined || end === null || end === undefined) return undefined;
  return end.exclusive ? leftOutWords(range, at, say) : endValueWords(range, at, say);
}

/** A pair of ends these words can say, with the reading both engines give it. */
interface SayableRange {
  readonly bounds: readonly unknown[];
  readonly lo: ReadEnd | null;
  readonly hi: ReadEnd | null;
  readonly stored: StoredRange;
  /** A pair is dated when an end's value is a string. */
  readonly dated: boolean;
}

/**
 * The pair, or `undefined` for anything the words cannot say: not a pair, an
 * end that is no string or finite number, or a pair the engines read as
 * malformed (it keeps no row, and no words claim otherwise).
 */
function sayableRange(bounds: unknown): SayableRange | undefined {
  if (!Array.isArray(bounds) || bounds.length !== 2) return undefined;
  const lo = readEnd(bounds[0]);
  const hi = readEnd(bounds[1]);
  if ([lo, hi].some((end) => end !== null && !isSayable(end.value))) return undefined;
  const stored = readStoredRange(bounds);
  if (stored.reads === 'malformed') return undefined;
  return { bounds, lo, hi, stored, dated: typeof lo?.value === 'string' || typeof hi?.value === 'string' };
}

/** One end's value through `say`, then the moment a date-only end is compared as, where the range says it. */
function endValueWords(range: SayableRange, at: 0 | 1, say: (value: number | string) => string): string {
  const end = (at === 0 ? range.lo : range.hi)!;
  const said = say(end.value as number | string);
  return saysItsMoment(range.bounds, at) ? `${said} ${DAY_START}` : said;
}

/** An end that leaves its value out, by its own comparison: numbers "more than" / "less than", dates "after" / "before". */
function leftOutWords(range: SayableRange, at: 0 | 1, say: (value: number | string) => string): string {
  const word = at === 0 ? (range.dated ? 'after' : 'more than') : range.dated ? 'before' : 'less than';
  return `${word} ${endValueWords(range, at, say)}`;
}

/** An interval's plain words — {@link rangeWords} with each value said as a bound; `undefined` for anything else. */
function intervalWords(v: unknown, text: Text): string | undefined {
  return rangeWords(v, (bound) => boundWords(bound, text));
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

/**
 * A match body's plain words — "in {A, B}" / "not in {A, B}"; `undefined`
 * unless it is a list of scalars with an optional boolean polarity. A long list
 * names its first values and how many more (`listed`): "not in {A, B, C, D, E,
 * and 35 more}" — the polarity and the count are the record's, never cut.
 */
function matchWords(v: unknown, text: Text, shown: unknown): string | undefined {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const { values, exclude } = v as { values?: unknown; exclude?: unknown };
  if (!Array.isArray(values) || (exclude !== undefined && typeof exclude !== 'boolean')) return undefined;
  const items = values.map((item) => scalarWords(item, text));
  if (items.some((item) => item === undefined)) return undefined;
  return `${exclude === true ? 'not in' : 'in'} {${listed(items as string[], ', ', shown)}}`;
}

/** A `link` commit's value: the edge as a LinkDecl (null = un-declared). */
function isLinkValue(v: unknown): v is { source: string; kind: string; target: string; response: string } {
  if (v === null || typeof v !== 'object') return false;
  const edge = v as Record<string, unknown>;
  return typeof edge.source === 'string' && typeof edge.kind === 'string' && typeof edge.target === 'string' && typeof edge.response === 'string';
}

/** One end of an edited link: the host's label of the view when it has one, its id otherwise. */
function endWords(viewId: string, words: Words, options: ReadOptions): string {
  const label = options.labelOf(viewId);
  return label === undefined ? words.say(viewId) : words.name(label);
}

/**
 * The words of a clear of several selections in one commit (`isClearAll`: the
 * one id AND `clears`, never the id alone): how many and which, the list cut by
 * the one list rule (`./clearAllWords.ts`), each followed by the chart the
 * host labelled for its view ({@link chartWords}, the caller's `labels`); a
 * list these words cannot read, by nothing more than that it cleared.
 * `undefined` for every other commit.
 */
function clearAllSaid(c: Readonly<Record<string, unknown>>, words: Words, options: ReadOptions): string | undefined {
  if (!isClearAll({ viewId: c.viewId as string, clears: c.clears as CommitRecord['clears'] })) return undefined;
  return clearAllWords(c.clears, words.say, options.listed, (view) => chartWords(view, words, options)) ?? 'cleared selections';
}

/** A commit's value in words, or `undefined` when these words do not recognise it. */
function valueWords(c: Readonly<Record<string, unknown>>, words: Words, options: ReadOptions): string | undefined {
  // its value slot holds the clear shape only; what it cleared is its value
  const all = clearAllSaid(c, words, options);
  if (all !== undefined) return all;
  const { kind, value } = c;
  const text = words.say;
  if (kind === 'cell') {
    if (value === null) return CLEARED;
    const pair = columnPair(c.fields);
    if (pair === undefined || !Array.isArray(value) || value.length !== 2) return undefined;
    const first = cellSideWords(pair[0], value[0], text);
    const second = cellSideWords(pair[1], value[1], text);
    return first === undefined || second === undefined ? undefined : `${first} and ${second}`;
  }
  if (kind === 'interval') return value === null ? CLEARED : intervalWords(value, text);
  if (kind === 'match') return value === null ? CLEARED : matchWords(value, text, options.listed);
  if (kind === 'neighbourhood') {
    if (value === null) return CLEARED;
    // read through the library's own door: a body carrying no id list is not a walk to report
    const walk = neighbourhoodValueFromWire(value);
    return walk === null ? undefined : neighbourhoodWords(walk, text);
  }
  // layer 4: an edited edge
  if (isLinkValue(value)) return `${endWords(value.source, words, options)} ${text(value.kind)} → ${endWords(value.target, words, options)}: ${text(value.response)}`;
  return scalarWords(value, text);
}

/**
 * A compact, safe rendering of a commit's VALUE (never a raw dump). An interval
 * bound may itself be `null` (half-open: "at least 150" / "up to 150"),
 * never a made-up opposite bound, or leave its value out ("less than 30") —
 * {@link rangeWords}. A CELL reads as its two sides joined with
 * "and" — "price 100 – 150 and category = Formal". A value missing or malformed
 * for its kind reads {@link VALUE_NOT_SAID}; "(cleared)" is said only for a
 * `null` value on a clause kind that a `null` clears. A clear of several
 * selections in one commit (given its `viewId` and `clears`) reads what it
 * cleared, never its value slot's clear shape.
 */
export function commitValueWords(c: Pick<CommitWordsInput, 'kind' | 'value' | 'fields'> & Partial<Pick<CommitWordsInput, 'viewId' | 'clears'>>, text: Text = asGiven, options?: WordsOptions): string {
  return valueWords(fieldsOf(c), strategy(text), readOptions(options)) ?? VALUE_NOT_SAID;
}

/**
 * `analysis`/`test`, named by the analysis the viewId carries — bare when the
 * viewId is not one of ours (a foreign log). The two analysis lanes carry the
 * ACT in their value slot (`{ id, table, def? }`), a record to replay from and
 * not a value to read, so their words name WHICH analysis instead.
 */
export function analysisLaneWords(field: string, viewId: string, text: Text = asGiven): string | undefined {
  return laneWords(field, viewId, strategy(text).say);
}

/** {@link analysisLaneWords} with the words' own `say` (`./text.ts`): the strategy already applied, each piece isolated once. */
export function laneWords(field: string, viewId: string, say: Text): string | undefined {
  const lane = field === ANALYSIS_FIELD ? 'analysis' : field === 'pValue' ? 'test' : undefined;
  if (lane === undefined) return undefined;
  return typeof viewId === 'string' && viewId.startsWith(ANALYSIS_VIEW_PREFIX) ? `${lane} ${say(viewId.slice(ANALYSIS_VIEW_PREFIX.length))}` : lane;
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
 * - a clear of several selections in one commit: how many and which
 *   ("cleared 3 selections: price, region, date", `./clearAllWords.ts`);
 * - an analysis that adds one named column: the column and what its record
 *   holds about how it was made ("added column rate from cases, population",
 *   `./addedColumn.ts`);
 * - an analysis whose declaration lands other names: those names, as the
 *   names ledger reads them ("added table counts", "added columns px, py");
 * - any other analysis lane: which analysis ("analysis rate", "test lift");
 * - a two-column kind: its own words ("price 100 – 150 and category = Formal");
 * - a cleared one-column selection: "price (cleared)";
 * - a match: "category in {A, B}";
 * - an edited link: the edge ("bar select → table: filter");
 * - a value missing or malformed for its kind: "price (a value these words cannot say)";
 * - anything else: "price = 100".
 *
 * With `options` (`./options.ts`): a chart the host labelled is named after
 * the words ("price = 100 on "Price by region""), a link's two views by their
 * labels, and a list names `listed` values before it says how many more.
 */
export function commitWords(c: CommitWordsInput, text: Text = asGiven, options?: WordsOptions): string {
  const read = readOptions(options);
  const commit = fieldsOf(c);
  const viewId = typeof commit.viewId === 'string' ? commit.viewId : '';
  const words = strategy(text);
  return `${commitBody(commit, viewId, words, read)}${chartWords(viewId, words, read)}`;
}

/** ` on "Price by region"` — the chart a commit with this view id was made on, when the host labelled it; `''` otherwise. */
export function chartWords(viewId: string, words: Words, options: ReadOptions): string {
  const label = options.chartLabelOf(viewId);
  return label === undefined ? '' : ` on ${words.name(label)}`;
}

/** {@link commitWords} without the chart's label: the words of the commit itself. */
export function commitBody(commit: Readonly<Record<string, unknown>>, viewId: string, words: Words, options: ReadOptions): string {
  const all = clearAllSaid(commit, words, options);
  if (all !== undefined) return all;
  const say = words.say;
  const lane = typeof commit.field === 'string' ? laneWords(commit.field, viewId, say) : undefined;
  if (lane !== undefined) {
    if (commit.field !== ANALYSIS_FIELD) return lane;
    // an analysis is said by what its declaration lands, as the names ledger reads it; by its id only when the record names nothing
    return addedColumnWords(commit.value, words.bounded, options.listed) ?? declaredNamesWords(commit.value, words.bounded, options.listed) ?? lane;
  }
  // a view's window: what the view was asked to show, and that nothing is filtered (`./windowWords.ts`); a labelled view is named as a chart is
  const nameOf = (view: string): string => {
    const label = options.chartLabelOf(view);
    return label === undefined ? say(view) : words.name(label);
  };
  const shown = windowSentence(commit, say, nameOf);
  if (shown !== undefined) return shown;
  // a view's sort: the order its rows were asked to be shown in (`./sortWords.ts`)
  const sorted = sortSentence(commit, say, nameOf);
  if (sorted !== undefined) return sorted;
  if (viewId.startsWith(ANNOTATION_VIEW_PREFIX)) {
    const finding = storedFinding(commit.value);
    if (finding) return finding.kind === 'remove' ? `removed finding ${words.bounded(finding.id)} from ${nameOf(String(commit.field))}` : `marked ${nameOf(String(commit.field))} with ${finding.kind}: ${words.bounded(finding.label)}`;
  }
  const field = columnWords(commit.field, say);
  const value = valueWords(commit, words, options);
  if (value === undefined) return `${field} (${VALUE_NOT_SAID})`;
  if (isSelfDescribingKind(commit.kind as string)) return value;
  if (clearsOneColumn(commit as CommitWordsInput)) return `${field} (cleared)`;
  if (commit.kind === 'match') return `${field} ${value}`;
  if (viewId.startsWith(LINK_VIEW_PREFIX)) return value;
  return `${field} = ${value}`;
}
