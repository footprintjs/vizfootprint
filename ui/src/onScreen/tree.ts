/**
 * INSIDE, AS THE PAGE DRAWS IT. A shadow tree counts as inside its host, at
 * any depth. One owner, so what can be seen (`seenAt.ts`) and what a scroll
 * carries along (`scrollMoves.ts`) agree on it.
 */

/** A shadow root, told by its shape (no `instanceof`, which differs between windows). */
export const isShadowRoot = (node: Node | null): node is ShadowRoot => node !== null && node.nodeType === 11 && 'host' in node;

/** The node above in the composed tree: out of a shadow root to its host. */
export const above = (node: Node): Node | null => (isShadowRoot(node.parentNode) ? node.parentNode.host : node.parentNode);

/** Whether `inner` is `outer` or lies inside it, crossing into its shadow trees. */
export function within(outer: Node, inner: Node): boolean {
  for (let node: Node | null = inner; node !== null; node = above(node)) if (node === outer) return true;
  return false;
}
