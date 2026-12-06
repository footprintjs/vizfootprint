/**
 * IS THIS MARK HOVERED, and how does it say so — the one rule every chart
 * asks. The host's hover is a list of row ids (`RenderState.hover`); a mark
 * stands for its own rows (`HoverRows.rowIds`); the mark is hovered when any
 * of its rows is in the list. Set membership over row ids, nothing else: no
 * position, no colour, no recount.
 */
import { distinctIds } from './rowIds.js';

/** What a datum carries so a chart can ask whether it is hovered: the row ids it stands for. */
export interface HoverRows {
  /** The rows this mark draws, by the host's row id. Absent or empty = the mark names no row, so it is never hovered and says nothing on the `hover` verb. */
  readonly rowIds?: readonly string[];
}

/** The hover a chart is drawn under, and its voice: both halves of the contract's `hover`. */
export interface HoverPort {
  /** The host's hovered row ids as a set, or `null` when nothing is hovered (the host sent `null` or `[]`). */
  readonly hovered: ReadonlySet<string> | null;
  /** The outbound verb (`RendererCallbacks.hover`): a mark's row ids on pointer enter or focus, `null` on leave or blur. Absent = the chart speaks no hover. */
  readonly say?: (keys: readonly string[] | null) => void;
}

/** The port for what a renderer was handed: the frame's `hover` and the voice that speaks for this mark. */
export function hoverPort(keys: readonly string[] | null, say?: (keys: readonly string[] | null) => void): HoverPort {
  return { hovered: keys === null || keys.length === 0 ? null : new Set(keys), ...(say === undefined ? {} : { say }) };
}

/** One mark's hover: the distinct rows it stands for, and how many of them the host is hovering. */
export interface MarkHover {
  readonly ids: readonly string[];
  readonly hovered: number;
}

/** Ask the one question for one mark. With no port, or nothing hovered, the answer is zero and nothing is read. */
export function markHover(port: HoverPort | undefined, rowIds: readonly string[] | undefined): MarkHover {
  const ids = distinctIds(rowIds ?? []);
  const set = port?.hovered;
  if (set === null || set === undefined) return { ids, hovered: 0 };
  let hovered = 0;
  for (const id of ids) if (set.has(id)) hovered += 1;
  return { ids, hovered };
}

/** The class a hovered mark wears, as a suffix (`' vzf-hovered'`), or `''` — the `dimClass` shape. */
export function hoverClass(h: MarkHover): string {
  return h.hovered > 0 ? ' vzf-hovered' : '';
}

/**
 * Whether ALL of a hovered mark's rows are hovered or only SOME — the attribute
 * the outline reads (solid for all, dashed for some), so a bar with two of its
 * fourteen rows hovered never looks like a bar with all fourteen. Nothing at
 * all on a mark that is not hovered, so its markup is the one it always had.
 */
export function hoverAttrs(h: MarkHover): { readonly 'data-hovered'?: 'all' | 'some' } {
  if (h.hovered === 0) return {};
  return { 'data-hovered': h.hovered === h.ids.length ? 'all' : 'some' };
}

/**
 * The words a hovered mark adds to its accessible name and its tooltip:
 * `hovered` for a mark of one row, `all 3 rows hovered`, or `2 of 14 rows
 * hovered` — never more rows than are hovered. `undefined` when the mark is
 * not hovered, so its name is the one it always had.
 */
export function hoverWords(h: MarkHover): string | undefined {
  if (h.hovered === 0) return undefined;
  if (h.ids.length === 1) return 'hovered';
  if (h.hovered === h.ids.length) return `all ${String(h.ids.length)} rows hovered`;
  return `${String(h.hovered)} of ${String(h.ids.length)} rows hovered`;
}
