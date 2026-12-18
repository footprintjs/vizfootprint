/**
 * IS THIS MARK HOVERED, and how does it say so — the shared rule every chart
 * asks. The host's hover is a list of row ids (`RenderState.hover`); a mark
 * stands for its own ROWS (`HoverRows.rowIds`, one entry per row); the mark is
 * hovered when any of its rows is in the list. Set membership over row ids,
 * nothing else: no position, no colour, no recount.
 *
 * THE COUNT IS OF ROWS, NEVER OF DISTINCT IDS. A mark is "all hovered" only
 * when every one of its rows is: two rows that share one id are two rows, a row
 * with no id can never be hovered (so its mark stays partly hovered), and an
 * aggregate that counts more rows than it lists says only what its list shows.
 *
 * A ROW CAN BE HOVERED IN PART (`HoverPort.partly`): a row that stands for
 * many rows of another table — an aggregate's group — of which the hover holds
 * only some (`TableHover.related[].partly`, the session's coverage). It counts
 * as hovered, and keeps its mark `some`: never "all" unless every row is wholly
 * hovered.
 */
import { numberText } from '../../primitives/amount.js';
import { distinctIds, rowIdOf } from './rowIds.js';

/** What a datum carries so a chart can ask whether it is hovered: its rows, by the host's row id. */
export interface HoverRows {
  /**
   * The rows this mark draws, ONE ENTRY PER ROW, by the host's row id;
   * `undefined` for a row that has none. Absent or empty = the mark names no
   * row, so it is never hovered and says nothing on the `hover` verb.
   */
  readonly rowIds?: readonly (string | undefined)[];
}

/** The hover a chart is drawn under, and its voice: both halves of the contract's `hover`. */
export interface HoverPort {
  /** The host's hovered row ids as a set, each read once (`rowIdOf`), or `null` when nothing is hovered (the host sent `null`, `[]`, or no entry that names a row). */
  readonly hovered: ReadonlySet<string> | null;
  /** The outbound verb (`RendererCallbacks.hover`), spoken through `useHoverVoice`. Absent = the chart speaks no hover. */
  readonly say?: (keys: readonly string[] | null) => void;
  /** Row ids hovered only IN PART (a row standing for more rows than the hover holds); absent = none. */
  readonly partly?: ReadonlySet<string>;
}

/**
 * The port for what a renderer was handed: the frame's `hover` and the voice that speaks for this mark — and, from a
 * host that knows it, the ids hovered only in part (absent or empty = none, and the port is the one it always was).
 */
export function hoverPort(keys: readonly string[] | null, say?: (keys: readonly string[] | null) => void, partly?: readonly string[] | null): HoverPort {
  const inPart = idSet(partly);
  return { hovered: idSet(keys) ?? null, ...(say === undefined ? {} : { say }), ...(inPart === undefined ? {} : { partly: inPart }) };
}

/**
 * The host's ids, each read once by the one reading of a row id (`rowIdOf`), so a host that sends the number `1`
 * hovers the row a mark names `'1'`; an entry that names no row is left out. Nothing named: `undefined`.
 */
function idSet(keys: readonly unknown[] | null | undefined): ReadonlySet<string> | undefined {
  if (keys === undefined || keys === null) return undefined;
  const ids = new Set<string>();
  for (const key of keys) {
    const id = rowIdOf(key);
    if (id !== undefined) ids.add(id);
  }
  return ids.size === 0 ? undefined : ids;
}

/** One mark's hover: the ids it says, how many of its rows are hovered, and how many rows it has. */
export interface MarkHover {
  /** The distinct ids of its rows, in first-seen order — what the mark says on the `hover` verb. */
  readonly ids: readonly string[];
  /** Its rows the host hovers (a row counts once per row, not once per id). */
  readonly hovered: number;
  /** Its rows: the larger of the rows listed and the row count the mark was drawn from. */
  readonly rows: number;
  /** Whether every row was listed. When not, `hovered` is a floor: an unlisted row may be hovered too. */
  readonly listed: boolean;
  /** Of the hovered rows, those hovered only in part (present only when any are). */
  readonly partly?: number;
}

/** A count is used only when it is a count: a whole number, finite, not below zero; otherwise the list alone. */
const countOf = (rows: number): number => (Number.isInteger(rows) && rows >= 0 ? rows : 0);

/**
 * Ask the one question for one mark: `rowIds` one entry per row, and `rows`
 * the row count the mark was drawn from when it knows one (a bar's or a bin's
 * count). A count that is not a whole number from zero up (`NaN`, `Infinity`,
 * `2.5`, `-1`) is no count, and the mark says only what its list shows. With
 * no port, or nothing hovered, `hovered` is zero.
 */
export function markHover(port: HoverPort | undefined, rowIds: readonly (string | undefined)[] = [], rows = 0): MarkHover {
  const ids = distinctIds(rowIds);
  const total = Math.max(countOf(rows), rowIds.length);
  const set = port?.hovered;
  const inPart = port?.partly;
  let hovered = 0;
  let partly = 0;
  for (const id of rowIds) {
    if (id === undefined) continue;
    if (inPart?.has(id) === true) partly += 1;
    else if (set?.has(id) === true) hovered += 1;
  }
  return { ids, hovered: hovered + partly, rows: total, listed: rowIds.length >= total, ...(partly > 0 ? { partly } : {}) };
}

/**
 * The hover of a mark whose rows are OTHER marks' rows (a line's series: its
 * rows are its points' rows): the sum of theirs, so the shared rule above is
 * asked only of the parts a hovered id names. `whole` is what is known of the
 * mark once per data (its ids, its row count, whether every row was listed);
 * `parts` are its hovered parts' answers.
 */
export function joinedHover(whole: Pick<MarkHover, 'ids' | 'rows' | 'listed'>, parts: Iterable<MarkHover>): MarkHover {
  let hovered = 0;
  let partly = 0;
  for (const part of parts) {
    hovered += part.hovered;
    partly += part.partly ?? 0;
  }
  // the whole's ids are read when they are asked for, never here: they may not be listed yet (`wholeHover`)
  return { get ids() { return whole.ids; }, hovered, rows: whole.rows, listed: whole.listed, ...(partly > 0 ? { partly } : {}) };
}

/**
 * What `joinedHover` is told of the whole mark, once per data, WITH ITS IDS
 * LISTED ONLY WHEN THEY ARE FIRST ASKED FOR (and kept). The look of a series
 * reads how many rows it has and whether each is listed; its ids are read only
 * when it has to say them, to a pointer or a focus on it. Listing the ids of a
 * series of a million points while the chart is first drawn took seconds
 * (`bench/draw`); listed later, when asked, it takes a small part of one.
 *
 * `rowIds()` answers what `markHover` is handed (one entry per row), `listed`
 * how many entries that is, and `rows` the row count the mark was drawn from:
 * the answer is `markHover(undefined, rowIds(), rows)`'s, less `hovered`.
 */
export function wholeHover(rowIds: () => Iterable<string | undefined>, listed: number, rows = 0): Pick<MarkHover, 'ids' | 'rows' | 'listed'> {
  const total = Math.max(countOf(rows), listed);
  let ids: readonly string[] | undefined;
  return { get ids() { return (ids ??= distinctIds(rowIds())); }, rows: total, listed: listed >= total };
}

/** Whether every row of the mark is WHOLLY hovered — the one test the look and the words share. */
function allHovered(h: MarkHover): boolean {
  return h.hovered === h.rows && h.partly === undefined;
}

/** The class a hovered mark wears, as a suffix (`' vzf-hovered'`), or `''` — the `dimClass` shape. */
export function hoverClass(h: MarkHover): string {
  return h.hovered > 0 ? ' vzf-hovered' : '';
}

/**
 * Whether ALL of a hovered mark's rows are hovered or only SOME — the attribute
 * the look reads (solid for all, dashed for some), so a bar with two of its
 * fourteen rows hovered never looks like a bar with all fourteen. Nothing at
 * all on a mark that is not hovered, so its markup is the one it always had.
 */
export function hoverAttrs(h: MarkHover): { readonly 'data-hovered'?: 'all' | 'some' } {
  if (h.hovered === 0) return {};
  return { 'data-hovered': allHovered(h) ? 'all' : 'some' };
}

/**
 * The words a hovered mark adds to its accessible name and its tooltip:
 * `hovered` for a mark of one row, `all 3 rows hovered`, `2 of 3 rows hovered`,
 * or `at least 2 of 14 rows hovered` when the mark counts rows it did not list,
 * and `hovered only in part` / `…, 1 of them only in part` for rows hovered in part —
 * never more rows than are hovered, and never "all" unless every row is.
 * `undefined` when the mark is not hovered, so its name is the one it always had.
 */
export function hoverWords(h: MarkHover): string | undefined {
  if (h.hovered === 0) return undefined;
  const inPart = h.partly === undefined ? '' : `, ${numberText(h.partly)} of them only in part`;
  if (h.rows === 1) return h.partly === undefined ? 'hovered' : 'hovered only in part';
  if (allHovered(h)) return `all ${numberText(h.rows)} rows hovered`;
  return `${h.listed ? '' : 'at least '}${numberText(h.hovered)} of ${numberText(h.rows)} rows hovered${inPart}`;
}

/**
 * A mark's own props with the hover words added to the accessible name it
 * already has (`… — 2 of 3 rows hovered`, the bar's spelling) — for a mark whose
 * name is built elsewhere, such as a line's series button. A mark with no
 * `aria-label`, or one that is not hovered, keeps its props as they are.
 */
export function namedWithHover<T extends object>(props: T, h: MarkHover): T {
  const said = hoverWords(h);
  if (said === undefined || !('aria-label' in props) || typeof props['aria-label'] !== 'string') return props;
  return { ...props, 'aria-label': `${props['aria-label']} — ${said}` };
}
