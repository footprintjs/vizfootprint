/**
 * WHICH REFS OF THESE WORDS CITE WHAT IS LIT NOW — the charts → words
 * direction, as one plain read a host can ask.
 *
 * A host that draws its own words (a page built from `toStory`'s data, a reply
 * panel, an export) needs the answer the built-in texts draw as `data-hovered`:
 * pointing at a mark lights the phrases that cite its rows. It is read from the
 * dashboard's hover (`DashboardHover · get`, the transient hover else the pin)
 * and the rows each cited saved selection holds (`PhraseLinking · rowsOf`, the
 * session's `savedRows`) or each cited step selects (`PhraseLinking ·
 * momentRowsOf`, the session's `rowsAt`), by the same rule a drawn phrase is
 * marked with (`./phraseRows.ts` · `phraseMark`). Never from the screen: no
 * element, no pixel and no class is read.
 *
 * A ref citing a saved selection, a commit or a bookmark can be lit: a moment's
 * rows are the ones its selection in force picks (`./phraseRows.ts`). A ref
 * whose rows are not read yet, or were refused, or a step on a page that reads
 * no moments, is not lit: it is not known to hold the rows, and a guess would
 * claim what the record does not say.
 */
import type { SavedRowsResult } from 'vizfootprint/session';
import type { CitedTarget } from './citedLinkProps.js';
import type { MomentRows } from './momentRows.js';
import type { HoverState } from '../charts/hover/index.js';
import { hoverAttrs } from '../charts/hover/index.js';
import { phraseMark, phraseRows } from './phraseRows.js';

/** What the door reads: the hover every view is drawn under, and the rows of each cited saved selection and step. `PhraseLinking` is one. */
export interface LitNow {
  readonly hover: HoverState;
  readonly rowsOf: ((savedId: string) => SavedRowsResult | undefined) | undefined;
  /** The rows of each cited commit or bookmark's moment. Absent: no step ref is lit. */
  readonly momentRowsOf?: (ref: CitedTarget) => MomentRows | undefined;
}

/** One ref of the words that cites what is lit now. */
export interface LitRef<R> {
  readonly ref: R;
  /** Its place in the refs asked about. */
  readonly index: number;
  /** `all` when every row it cites on the hover's table is pointed at, else `some` — the look a drawn phrase wears. */
  readonly lit: 'all' | 'some';
  /** How many of its rows the hover reaches, and how many rows it cites there. */
  readonly hovered: number;
  readonly rows: number;
}

/**
 * The refs, in their order, whose cited rows the hover reaches now.
 *
 * ```ts
 * const lit = litRefs(story.sections[1].refs ?? [], { hover: hover.get(), rowsOf });
 * // pointing at a bar holding 2 of the 4 rows of "coastal" → [{ ref, index: 0, lit: 'some', hovered: 2, rows: 4 }]
 * ```
 */
export function litRefs<R extends CitedTarget>(refs: readonly R[], now: LitNow): readonly LitRef<R>[] {
  const out: LitRef<R>[] = [];
  if (now.hover === null) return out;
  refs.forEach((ref, index) => {
    const answer = ref.saved !== undefined ? now.rowsOf?.(ref.saved) : ref.commit !== undefined || ref.bookmark !== undefined ? now.momentRowsOf?.(ref) : undefined;
    const rows = phraseRows(ref, answer);
    if (rows.kind !== 'rows') return;
    const mark = phraseMark(rows.rows, now.hover);
    const lit = hoverAttrs(mark)['data-hovered'];
    if (lit !== undefined) out.push({ ref, index, lit, hovered: mark.hovered, rows: mark.rows });
  });
  return out;
}
