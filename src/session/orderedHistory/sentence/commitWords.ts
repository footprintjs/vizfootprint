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
import { type NeighbourhoodValueBody, neighbourhoodValueFromWire } from '../../../data/index.js';
import {
  type Text, CLEARED, type CommitWordsInput, asGiven, fieldsOf, strategy, VALUE_NOT_SAID,
  ANALYSIS_FIELD, ONE_COLUMN_KINDS, columnWords,
} from './commitWords/vocabulary.js';
import { scalarWords } from './scalar.js';
import { intervalWords, isSelfDescribingKind } from './commitWords/ranges.js';
import { listed } from '../../../prose/listed.js';
import type { Words } from './text.js';
import { type ReadOptions, type WordsOptions, readOptions } from './options.js';
import { isClearAll, ANALYSIS_VIEW_PREFIX, LINK_VIEW_PREFIX } from '../../../branches/fold.js';
import type { CommitRecord } from '../../../log/index.js';
import { clearAllWords } from './clearAllWords.js';
import { verbOf } from '../../../branches/features.js';
import { addedColumnWords, declaredNamesWords } from './addedColumn.js';
import { windowSentence } from './windowWords.js';
import { sortSentence } from './sortWords.js';
export { type Text, asGiven, type CommitWordsInput } from './commitWords/vocabulary.js';
export { isSelfDescribingKind, rangeWords, rangeEndWords } from './commitWords/ranges.js';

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
    return addedColumnWords(commit.value, words.bounded, options.listed, options.kinds) ?? declaredNamesWords(commit.value, words.bounded, options.listed, options.kinds) ?? lane;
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
  const field = columnWords(commit.field, say);
  const value = valueWords(commit, words, options);
  if (value === undefined) return `${field} (${VALUE_NOT_SAID})`;
  if (isSelfDescribingKind(commit.kind as string)) return value;
  if (clearsOneColumn(commit as CommitWordsInput)) return `${field} (cleared)`;
  if (commit.kind === 'match') return `${field} ${value}`;
  if (viewId.startsWith(LINK_VIEW_PREFIX)) return value;
  return `${field} = ${value}`;
}
