/**
 * IS THIS MARK HOVERED, and how does it say so — the one rule every chart
 * asks. The host's hover is a list of row ids (`RenderState.hover`); a mark
 * stands for its own ROWS (`HoverRows.rowIds`, one entry per row); the mark is
 * hovered when any of its rows is in the list. Set membership over row ids,
 * nothing else: no position, no colour, no recount.
 *
 * THE COUNT IS OF ROWS, NEVER OF DISTINCT IDS. A mark is "all hovered" only
 * when every one of its rows is: two rows that share one id are two rows, a row
 * with no id can never be hovered (so its mark stays partly hovered), and an
 * aggregate that counts more rows than it lists says only what its list shows.
 */
import { distinctIds } from './rowIds.js';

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
  /** The host's hovered row ids as a set, or `null` when nothing is hovered (the host sent `null` or `[]`). */
  readonly hovered: ReadonlySet<string> | null;
  /** The outbound verb (`RendererCallbacks.hover`), spoken through `useHoverVoice`. Absent = the chart speaks no hover. */
  readonly say?: (keys: readonly string[] | null) => void;
}

/** The port for what a renderer was handed: the frame's `hover` and the voice that speaks for this mark. */
export function hoverPort(keys: readonly string[] | null, say?: (keys: readonly string[] | null) => void): HoverPort {
  return { hovered: keys === null || keys.length === 0 ? null : new Set(keys), ...(say === undefined ? {} : { say }) };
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
}

/**
 * Ask the one question for one mark: `rowIds` one entry per row, and `rows`
 * the row count the mark was drawn from when it knows one (a bar's or a bin's
 * count). A count that is not a whole number from zero up (`NaN`, `Infinity`,
 * `2.5`, `-1`) is no count, and the mark says only what its list shows. With
 * no port, or nothing hovered, `hovered` is zero.
 */
export function markHover(port: HoverPort | undefined, rowIds: readonly (string | undefined)[] = [], rows = 0): MarkHover {
  const ids = distinctIds(rowIds);
  // a count is used only when it is a count: a whole number, finite, not below zero; otherwise the list alone
  const counted = Number.isInteger(rows) && rows >= 0 ? rows : 0;
  const total = Math.max(counted, rowIds.length);
  const set = port?.hovered;
  let hovered = 0;
  if (set !== null && set !== undefined) for (const id of rowIds) if (id !== undefined && set.has(id)) hovered += 1;
  return { ids, hovered, rows: total, listed: rowIds.length >= total };
}

/** Whether every row of the mark is hovered — the one test the look and the words share. */
function allHovered(h: MarkHover): boolean {
  return h.hovered === h.rows;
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
 * or `at least 2 of 14 rows hovered` when the mark counts rows it did not list —
 * never more rows than are hovered, and never "all" unless every row is.
 * `undefined` when the mark is not hovered, so its name is the one it always had.
 */
export function hoverWords(h: MarkHover): string | undefined {
  if (h.hovered === 0) return undefined;
  if (h.rows === 1) return 'hovered';
  if (allHovered(h)) return `all ${String(h.rows)} rows hovered`;
  return `${h.listed ? '' : 'at least '}${String(h.hovered)} of ${String(h.rows)} rows hovered`;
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
