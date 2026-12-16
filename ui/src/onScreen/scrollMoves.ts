/**
 * DOES THIS SCROLL MOVE THIS ELEMENT? A capturing listener on the window hears
 * every scroll on the page: the page's own, and those of a chat, a list of
 * steps or a table beside the chart. Only a box the element lies in carries
 * the element along, so what is drawn over it (an arrow, a ring, an outline)
 * is out of place then, and only then.
 */
import { within } from './tree.js';

export function scrollMoves({ target }: Event, element: Element): boolean {
  // told by the window itself: the whole page scrolled
  if (target === null || !('nodeType' in target)) return true;
  return within(target as Node, element);
}
