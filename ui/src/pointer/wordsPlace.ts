/**
 * WHERE THE WORDS GO — beside the arrow or a ringed place, and whole inside the window. Pure, no DOM: the stage
 * measures, this decides. The arrow and the ring stay where the act is; only their words give way to an edge.
 */
import type { ScreenPoint } from '../contract/locate.js';

/** The room kept between the words and the side of the window, in CSS pixels. */
const EDGE = 8;

/** A width and a height, in CSS pixels. */
export interface Size {
  readonly width: number;
  readonly height: number;
}

/** The place the words belong to: where they start, the line under it they hang from, and the line over it they stand on. */
export interface Beside {
  readonly left: number;
  readonly below: number;
  readonly above: number;
}

/**
 * The words' top left corner. They start at `left` unless the window's right side would cut them, and hang below the
 * place unless the foot of the window would. A page with no size (nothing is laid out) has no edge to keep inside of.
 */
export function wordsPlace(words: Size, page: Size, beside: Beside): ScreenPoint {
  if (page.width === 0 || page.height === 0) return { x: beside.left, y: beside.below };
  return {
    x: Math.max(EDGE, Math.min(beside.left, page.width - words.width - EDGE)),
    y: beside.below + words.height <= page.height ? beside.below : Math.max(0, beside.above - words.height),
  };
}
