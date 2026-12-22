/** WHERE A KEY GOES. Only marks that are drawn are ever reached. The README has the table. */
import type { NetworkMark, PictureEdge, PictureNode } from './types.js';

type End = 'source' | 'target';

export function keyMoves(directed: boolean, nodes: readonly PictureNode[], edges: readonly PictureEdge[]): (from: NetworkMark | undefined, key: string) => NetworkMark | undefined {
  // Nodes are read as a page is: from the top, and from the left within a line. Those on one spot keep their order.
  const order = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x).map(({ node }) => ({ node }));

  /** The edges a key steps through at a node: those that go out, or come in, and all of them when there is no direction. */
  const edgesAt = (node: number, end: End) => edges
    .filter((edge) => edge[end] === node || (!directed && (edge.source === node || edge.target === node)))
    .map(({ edge, source }) => ({ edge, from: directed ? end : source === node ? 'source' as const : 'target' as const }));

  const step = (list: readonly NetworkMark[], at: number, by: number) => list[Math.max(0, Math.min(list.length - 1, at + by))];

  function fromNode(node: number, at: number, key: string): NetworkMark | undefined {
    switch (key) {
      case 'ArrowDown': return step(order, at, 1);
      case 'ArrowUp': return step(order, at, -1);
      case 'ArrowRight': return edgesAt(node, 'source')[0];
      case 'ArrowLeft': return directed ? edgesAt(node, 'target')[0] : undefined; // no direction, so nothing comes before it
      default: return undefined;
    }
  }

  function fromEdge(edge: PictureEdge, from: End, key: string): NetworkMark | undefined {
    const near = edge[from], far = edge[from === 'source' ? 'target' : 'source'];
    const beside = edgesAt(near, from), at = beside.findIndex((mark) => mark.edge === edge.edge);
    switch (key) {
      case 'ArrowRight': return { node: directed ? edge.target : far };
      case 'ArrowLeft': return { node: directed ? edge.source : near };
      case 'ArrowDown': return step(beside, at, 1);
      case 'ArrowUp': return step(beside, at, -1);
      case 'Escape': return { node: near };
      default: return undefined;
    }
  }

  return (from, key) => {
    if (key === 'Home') return order[0];
    if (key === 'End') return order.at(-1);
    if (from && 'node' in from) {
      const at = order.findIndex(({ node }) => node === from.node);
      if (at >= 0) return fromNode(from.node, at, key);
    } else if (from) {
      const edge = edges.find((drawn) => drawn.edge === from.edge);
      if (edge) return fromEdge(edge, from.from ?? 'source', key);
    }
    return key.startsWith('Arrow') ? order[0] : undefined; // on no mark yet, or on one that is no longer drawn
  };
}
