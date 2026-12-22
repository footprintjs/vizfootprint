/** WHERE A KEY GOES. Only marks that are drawn are ever reached. The README has the table. */
import { startOf } from './bundle.js';
import type { NetworkMark, PictureEdge, PictureNode } from './types.js';

type End = 'source' | 'target';
const other = (end: End): End => (end === 'source' ? 'target' : 'source');

export function keyMoves(directed: boolean, nodes: readonly PictureNode[], edges: readonly PictureEdge[]): (from: NetworkMark | undefined, key: string) => NetworkMark | undefined {
  // Nodes are read as a page is: from the top, and from the left within a line. Those on one spot keep their order.
  const order = [...nodes].sort((a, b) => a.y - b.y || a.x - b.x).map(({ node }) => ({ node }));

  /** The edges that go out of a node, or come in, in their order. `at` is where the line starts or arrives. */
  const edgesAt = (node: number, at: 'start' | 'arrival') => edges.flatMap((edge) => {
    const from = at === 'start' ? startOf(directed, edge) : other(startOf(directed, edge));
    return edge[from] === node ? [{ edge: edge.edge, from }] : [];
  });

  const step = (list: readonly NetworkMark[], at: number, by: number) => list[Math.max(0, Math.min(list.length - 1, at + by))];

  function fromNode(node: number, at: number, key: string): NetworkMark | undefined {
    switch (key) {
      case 'ArrowDown': return step(order, at, 1);
      case 'ArrowUp': return step(order, at, -1);
      case 'ArrowRight': return edgesAt(node, 'start')[0];
      case 'ArrowLeft': return edgesAt(node, 'arrival')[0];
      default: return undefined;
    }
  }

  function fromEdge(edge: PictureEdge, from: End, key: string): NetworkMark | undefined {
    const start = startOf(directed, edge);
    const beside = edgesAt(edge[from], from === start ? 'start' : 'arrival'), at = beside.findIndex((mark) => mark.edge === edge.edge);
    switch (key) {
      case 'ArrowRight': return { node: edge[other(start)] };
      case 'ArrowLeft': return { node: edge[start] };
      case 'ArrowDown': return step(beside, at, 1);
      case 'ArrowUp': return step(beside, at, -1);
      case 'Escape': return { node: edge[from] };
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
      if (edge) return fromEdge(edge, from.from ?? startOf(directed, edge), key);
    }
    return key.startsWith('Arrow') ? order[0] : undefined; // on no mark yet, or on one that is no longer drawn
  };
}
