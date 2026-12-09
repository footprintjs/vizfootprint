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
import { isPairKind, neighbourhoodValueFromWire, type NeighbourhoodValueBody } from '../../../data/index.js';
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
 * Do this kind's plain words already NAME the columns they speak about?
 *
 * True for the two-column kinds: a cell reads "price 100 – 150 and category =
 * Formal" and a neighbourhood reads "Salmonellosis and its 12 neighbours", so
 * words that prefixed the joint label ("price × category", "source ↔ target")
 * would say everything twice, or imply the label is a column.
 */
export function isSelfDescribingKind(kind: string): boolean {
  return isPairKind(kind); // the library's own list of the two-column kinds, never a second spelling of it
}

/** One interval bound: a number rounds to 2dp, a string (an ISO date) as given. */
function boundWords(v: number | string, text: Text): string {
  return typeof v === 'number' ? String(round2(v)) : text(v);
}

/** An interval's plain words, shared by the interval arm and a cell's interval side. */
function intervalWords(lo: number | string | null, hi: number | string | null, text: Text): string {
  if (lo === null) return `up to ${boundWords(hi as number | string, text)}`;
  if (hi === null) return `at least ${boundWords(lo, text)}`;
  return `${boundWords(lo, text)} – ${boundWords(hi, text)}`;
}

/** One scalar in plain words: `∅` for an absent value, 2dp for a fractional number, the value itself otherwise. */
function scalarWords(v: unknown, text: Text): string {
  if (v === null || v === undefined) return '∅';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(round2(v));
  return text(String(v));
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
function neighbourhoodWords(body: NeighbourhoodValueBody, text: Text): string {
  const others = body.ids.filter((id) => id !== body.seed).length;
  const far = body.hops === null ? 'no path' : `${body.hops} hop${body.hops === 1 ? '' : 's'}`;
  const found = body.derivation === 'ego' ? (others === 1 ? 'its 1 neighbour' : `its ${others} neighbours`) : others === 1 ? '1 more node' : `${others} more nodes`;
  return `${scalarWords(body.seed, text)} and ${found} (${text(body.derivation)}, ${far})`;
}

/** One cell side in plain words: "price 100 – 150" (interval) / "category = Formal" (point). */
function cellSideWords(field: string, side: unknown, text: Text): string {
  // an array side is the interval side; its elements are the wire's bounds
  if (Array.isArray(side)) return `${text(field)} ${intervalWords(side[0] as number | string | null, side[1] as number | string | null, text)}`;
  return `${text(field)} = ${scalarWords(side, text)}`;
}

/** A `link` commit's value: the edge as a LinkDecl (null = un-declared). */
function isLinkValue(v: unknown): v is { source: string; kind: string; target: string; response: string } {
  return typeof v === 'object' && v !== null && typeof (v as { source?: unknown }).source === 'string' && typeof (v as { target?: unknown }).target === 'string' && typeof (v as { response?: unknown }).response === 'string';
}

/**
 * A compact, safe rendering of a commit's VALUE (never a raw dump). An interval
 * bound may itself be `null` (half-open: "at least 150" / "up to 2026-05-31"),
 * never a made-up opposite bound. A CELL reads as its two sides joined with
 * "and" — "price 100 – 150 and category = Formal".
 */
export function commitValueWords(c: Pick<CommitWordsInput, 'kind' | 'value' | 'fields'>, text: Text = asGiven): string {
  if (c.kind === 'cell') {
    const v = c.value as readonly [unknown, unknown] | null;
    if (v === null || c.fields === undefined) return '(cleared)';
    return `${cellSideWords(c.fields[0], v[0], text)} and ${cellSideWords(c.fields[1], v[1], text)}`;
  }
  if (c.kind === 'interval') {
    const v = c.value as readonly [number | string | null, number | string | null] | null;
    if (v === null) return '(cleared)';
    return intervalWords(v[0], v[1], text);
  }
  if (c.kind === 'match') {
    // the list in braces, its polarity as a word — "in {A, B}" / "not in {A, B}"
    const v = c.value as { readonly values?: readonly unknown[]; readonly exclude?: boolean } | null | undefined;
    if (v === null || v === undefined) return '(cleared)';
    return `${v.exclude === true ? 'not in' : 'in'} {${(v.values ?? []).map((item) => scalarWords(item, text)).join(', ')}}`;
  }
  if (c.kind === 'neighbourhood') {
    // read through the library's own door: a body carrying no id list is not a walk to report
    const walk = neighbourhoodValueFromWire(c.value);
    return walk === null ? '(cleared)' : neighbourhoodWords(walk, text);
  }
  // layer 4: an edited edge
  if (isLinkValue(c.value)) return `${text(c.value.source)} ${text(c.value.kind)} → ${text(c.value.target)}: ${text(c.value.response)}`;
  return scalarWords(c.value, text);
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
  return viewId.startsWith(ANALYSIS_VIEW_PREFIX) ? `${lane} ${text(viewId.slice(ANALYSIS_VIEW_PREFIX.length))}` : lane;
}

/**
 * Was this commit a CLEAR of a one-column selection — a point, interval or
 * match select or filter whose value is `null`? The same rule the ordered
 * history uses to call an act `clear` (`../journal.ts`), so the two can never
 * disagree about which commits cleared something.
 */
export function clearsOneColumn(c: Pick<CommitWordsInput, 'viewId' | 'kind' | 'value'>): boolean {
  const verb = verbOf(c);
  return c.value === null && !isPairKind(c.kind) && (verb === 'select' || verb === 'filter');
}

/**
 * THE WORDS OF ONE COMMIT, as its chip in the commit log reads them:
 *
 * - an analysis lane: which analysis ("analysis rate", "test lift");
 * - a two-column kind: its own words ("price 100 – 150 and category = Formal");
 * - a cleared one-column selection: "price (cleared)";
 * - a match: "category in {A, B}";
 * - an edited link: the edge ("bar select → table: filter");
 * - anything else: "price = 100".
 */
export function commitWords(c: CommitWordsInput, text: Text = asGiven): string {
  const lane = analysisLaneWords(c.field, c.viewId, text);
  if (lane !== undefined) return lane;
  if (isSelfDescribingKind(c.kind)) return commitValueWords(c, text);
  if (clearsOneColumn(c)) return `${text(c.field)} (cleared)`;
  if (c.kind === 'match') return `${text(c.field)} ${commitValueWords(c, text)}`;
  if (c.viewId.startsWith(LINK_VIEW_PREFIX)) return commitValueWords(c, text);
  return `${text(c.field)} = ${commitValueWords(c, text)}`;
}
