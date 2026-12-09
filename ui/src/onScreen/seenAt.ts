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
 * SHADOW DOM. The document's hit test answers a shadow host for a point
 * inside its shadow tree, so the test goes on down through every OPEN shadow
 * root (`ShadowRoot.elementFromPoint`) to the deepest element there, and an
 * element inside a shadow tree counts as inside its host.
 *
 * Never a guess: where the page cannot hit-test (a document with no layout),
 * the answer is `unknown`, not `yes`; where the hit stops at a host whose
 * CLOSED shadow root holds the element, it is `unknown` too, never `covered`.
 */

/** The answer, with what is in the way when something is. */
export type SeenAt =
  | { readonly seen: 'yes' }
  | { readonly seen: 'no'; readonly reason: 'not-in-page' | 'outside-window' }
  | { readonly seen: 'no'; readonly reason: 'covered'; readonly by: Element }
  | { readonly seen: 'unknown'; readonly reason: 'no-hit-test' | 'closed-shadow-root' };

/** A shadow root, told by its shape (no `instanceof`, which differs between windows). */
const isShadowRoot = (node: Node | null): node is ShadowRoot => node !== null && node.nodeType === 11 && 'host' in node;

/** The node above in the composed tree: out of a shadow root to its host. */
const above = (node: Node): Node | null => (isShadowRoot(node.parentNode) ? node.parentNode.host : node.parentNode);

/** Whether `top` is the element or lies inside it, crossing into its shadow trees. */
function within(element: Element, top: Element): boolean {
  for (let node: Node | null = top; node !== null; node = above(node)) if (node === element) return true;
  return false;
}

/** Whether the element lies inside `host`'s shadow tree (at any depth). */
function insideShadowOf(element: Element, host: Element): boolean {
  for (let node: Node | null = element; node !== null; node = above(node)) {
    if (isShadowRoot(node.parentNode) && node.parentNode.host === host) return true;
  }
  return false;
}

export function seenAt(element: Element, point: { readonly x: number; readonly y: number }): SeenAt {
  if (!element.isConnected) return { seen: 'no', reason: 'not-in-page' };
  const page = element.ownerDocument;
  const view = page.defaultView;
  if (view === null || !(point.x >= 0 && point.y >= 0 && point.x < view.innerWidth && point.y < view.innerHeight)) return { seen: 'no', reason: 'outside-window' };
  if (typeof page.elementFromPoint !== 'function') return { seen: 'unknown', reason: 'no-hit-test' };
  let top = page.elementFromPoint(point.x, point.y);
  if (top === null) return { seen: 'unknown', reason: 'no-hit-test' };
  // the document's hit test stops at a shadow host (the DOM retargets it): go on down through each open root
  for (let root = top.shadowRoot; root !== null; root = top.shadowRoot) {
    if (typeof root.elementFromPoint !== 'function') return { seen: 'unknown', reason: 'no-hit-test' };
    const inner = root.elementFromPoint(point.x, point.y);
    if (inner === null || inner === top) break;
    top = inner;
  }
  if (within(element, top)) return { seen: 'yes' };
  // the hit stopped at a host whose shadow tree holds the element and cannot be entered (a closed root): the page cannot tell
  return top.shadowRoot === null && insideShadowOf(element, top) ? { seen: 'unknown', reason: 'closed-shadow-root' } : { seen: 'no', reason: 'covered', by: top };
}
