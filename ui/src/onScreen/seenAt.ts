/**
 * CAN THIS ELEMENT BE SEEN AT THIS POINT? One small DOM function, kept apart
 * from the charts: a chart says where a thing is (`../contract/locate.ts`);
 * whether the reader can see it there is the page's question.
 *
 * The point is in viewport CSS pixels, the space a located place is given in.
 * It is seen when it lies inside the window and the topmost element the
 * browser hit-tests there (`document.elementFromPoint`) is the element or
 * something inside it. An element with `pointer-events: none` is skipped by
 * that hit test, as it is by the browser itself.
 *
 * Never a guess: where the page cannot hit-test (a document with no layout),
 * the answer is `unknown`, not `yes`.
 */

/** The answer, with what is in the way when something is. */
export type SeenAt =
  | { readonly seen: 'yes' }
  | { readonly seen: 'no'; readonly reason: 'not-in-page' | 'outside-window' }
  | { readonly seen: 'no'; readonly reason: 'covered'; readonly by: Element }
  | { readonly seen: 'unknown'; readonly reason: 'no-hit-test' };

export function seenAt(element: Element, point: { readonly x: number; readonly y: number }): SeenAt {
  if (!element.isConnected) return { seen: 'no', reason: 'not-in-page' };
  const page = element.ownerDocument;
  const view = page.defaultView;
  if (view === null || !(point.x >= 0 && point.y >= 0 && point.x < view.innerWidth && point.y < view.innerHeight)) return { seen: 'no', reason: 'outside-window' };
  if (typeof page.elementFromPoint !== 'function') return { seen: 'unknown', reason: 'no-hit-test' };
  const top = page.elementFromPoint(point.x, point.y);
  if (top === null) return { seen: 'unknown', reason: 'no-hit-test' };
  return element === top || element.contains(top) ? { seen: 'yes' } : { seen: 'no', reason: 'covered', by: top };
}
