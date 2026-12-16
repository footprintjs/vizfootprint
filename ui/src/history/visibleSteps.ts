/** Which steps of one path a rail draws, and where each step it leaves off belongs. Pure. */
import { ANNOTATION_VIEW_PREFIX, BOOKMARK_VIEW_PREFIX, PROSE_VIEW_PREFIX } from 'vizfootprint/branches';
import type { CommitView } from '../adapter/types.js';

const WORDS = [PROSE_VIEW_PREFIX, BOOKMARK_VIEW_PREFIX, ANNOTATION_VIEW_PREFIX];
/** A step that only wrote something down (a note, a caption, a bookmark): every mark stays as it was. */
const wroteWords = ({ viewId }: CommitView): boolean => WORDS.some((prefix) => viewId.startsWith(prefix));

/** One step the rail draws. */
export interface VisibleStep {
  readonly step: CommitView;
  /** Where going to it lands: the step itself, or the last thing written at it that the rail leaves off. */
  readonly target: string;
}

/**
 * Filter after tracing ancestry. Filtering the log first orphans visible descendants.
 *
 * Words left off the rail belong to the step they were written at: the charts still show that step. Standing on the
 * words is standing at it, and going to it lands after them, so they stay when the next act starts a new path. Any
 * other step left off changed something, so it has a place of its own: `gap`, the number of visible steps before it.
 */
export function visibleSteps(path: readonly CommitView[], cursor: string | null, skip: (step: CommitView) => boolean = () => false) {
  const steps: { step: CommitView; target: string }[] = [];
  const barOf = new Map<string, number>();
  let gap: number | undefined;
  let shown = false; // the charts still show the last visible step
  for (const step of path) {
    const drawn = !skip(step);
    if (drawn) steps.push({ step, target: step.id });
    shown = drawn || (shown && wroteWords(step));
    if (shown) {
      steps.at(-1)!.target = step.id;
      barOf.set(step.id, steps.length - 1);
    } else if (step.id === cursor) gap = steps.length;
  }
  const at = cursor === null ? undefined : barOf.get(cursor);
  const place = at ?? gap; // nothing when the cursor is not on this path
  const target = (index: number): string | null => steps[index]?.target ?? null;
  const own = at === undefined ? null : target(at);
  const wordsAhead = own !== null && own !== cursor;
  return {
    steps: steps as readonly VisibleStep[],
    /** The bar each step of the path is told on; a step with a place of its own is on none. */
    barOf: barOf as ReadonlyMap<string, number>,
    gap,
    /** The cursor is on a step's bar and before words written at it: not yet where going to the step lands. */
    wordsAhead,
    back: place === undefined ? null : target(place - 1),
    // past the last step there are only the words written at it, when the cursor is before them
    forward: place === undefined ? null : target(at === undefined ? place : place + 1) ?? (wordsAhead ? own : null),
    hidden: path.length - steps.length,
  };
}
