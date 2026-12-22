import type { Row } from '../../data/types.js';
import { type GraphColumns, type LayoutAdjacency, LayoutError, LAYOUT_NODE_CAP, type LayoutDistances } from './contract.js';
import { cellOf } from '../../data/rowRecord.js';

// ─────────────────────────────────────────────────────────────────────────────
// Phase 1 — the graph, from two tables joined by key.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The edge rows that join two nodes, as pairs of node positions. TWO KEYS ARE
 * MATCHED AS TEXT here, so `1` finds `"1"`: the rule `stress` was released
 * with, and every position it ever recorded rests on it. Every other layout
 * reads the tables through `networkOf` (`../../network/network.ts`), where
 * those are two keys.
 */
export function tiesByText(nodes: readonly Row[], edges: readonly Row[], cols: GraphColumns): { readonly keys: readonly string[]; readonly ties: readonly (readonly [number, number])[] } {
  const keys: string[] = new Array(nodes.length);
  const at = new Map<string, number>();
  let i = 0;
  for (const node of nodes) {
    const key = String(cellOf(node, cols.key) ?? '');
    keys[i] = key;
    // WHY first wins: two rows sharing one key are one node BY NAME, and an
    // edge can only ever reach the first of them. Said once, here.
    if (!at.has(key)) at.set(key, i);
    i += 1;
  }
  const ties: (readonly [number, number])[] = [];
  for (const edge of edges) {
    const a = at.get(String(cellOf(edge, cols.from) ?? ''));
    const b = at.get(String(cellOf(edge, cols.to) ?? ''));
    // A self-loop joins nothing and an unknown endpoint joins nothing: both are
    // rows this graph could not use, and both are counted as such.
    if (a !== undefined && b !== undefined && a !== b) ties.push([a, b]);
  }
  return { keys, ties };
}

/**
 * Build the undirected adjacency the layout walks.
 *
 * Every edge row is either USED or DROPPED and the counts come back with the
 * graph: an endpoint that names no node is a fact about the data, and a layout
 * that silently ignored it would be reporting a graph nobody has.
 */
export function adjacencyOf(nodes: readonly Row[], edges: readonly Row[], cols: GraphColumns): LayoutAdjacency {
  const { keys, ties } = tiesByText(nodes, edges, cols);
  return { n: nodes.length, keys, neighbours: neighboursOf(nodes.length, ties), total: edges.length, used: ties.length, dropped: edges.length - ties.length };
}

/** Each node's neighbours, one entry per edge at both of its ends. */
export function neighboursOf(n: number, edges: readonly (readonly [number, number])[]): number[][] {
  const neighbours: number[][] = Array.from({ length: n }, () => []);
  for (const [a, b] of edges) {
    neighbours[a]!.push(b);
    neighbours[b]!.push(a);
  }
  return neighbours;
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 2 — the ideal distances. The capped phase.
// ─────────────────────────────────────────────────────────────────────────────

/** The cell value a BFS has not reached yet. Above any hop count a capped graph can hold. */
const UNREACHED = 0xffff;

/** The refusal, in the house voice: it quotes the graph AND the ceiling. */
function refuseOversized(n: number): LayoutError {
  return new LayoutError(
    `a stress layout needs exact all-pairs distances, which is one ${n} × ${n} matrix: ` +
      `this graph has ${n} nodes and the ceiling is ${LAYOUT_NODE_CAP} — ` +
      `filter the nodes down, or lay the graph out in pieces`,
  );
}

/**
 * Exact all-pairs shortest paths by unweighted BFS, one row per node.
 *
 * DISCONNECTED PAIRS take `maxFinite + 1` — one hop further apart than anything
 * the graph really joins. Stress needs a finite ideal distance for every pair,
 * and this is the honest one: components end up beyond the graph's own
 * diameter without being flung to infinity.
 *
 * The cap is judged from `n` ALONE, before a single cell is allocated — an
 * implementation that allocated first would fall over instead of refusing.
 */
export function distancesOf(adjacency: Pick<LayoutAdjacency, 'n' | 'neighbours'>): LayoutDistances {
  const n = adjacency.n;
  if (n > LAYOUT_NODE_CAP) throw refuseOversized(n);

  const d = new Uint16Array(n * n).fill(UNREACHED);
  const queue = new Int32Array(n);
  let maxFinite = 0;
  for (let source = 0; source < n; source += 1) {
    const base = source * n;
    d[base + source] = 0;
    queue[0] = source;
    let head = 0;
    let tail = 1;
    while (head < tail) {
      const v = queue[head]!;
      head += 1;
      const step = d[base + v]! + 1;
      for (const w of adjacency.neighbours[v]!) {
        if (d[base + w] === UNREACHED) {
          d[base + w] = step;
          if (step > maxFinite) maxFinite = step;
          queue[tail] = w;
          tail += 1;
        }
      }
    }
  }

  const far = maxFinite + 1;
  let disconnectedPairs = 0;
  for (let cell = 0; cell < d.length; cell += 1) {
    if (d[cell] === UNREACHED) {
      d[cell] = far;
      disconnectedPairs += 1;
    }
  }
  return { n, d, maxFinite, disconnectedPairs };
}
