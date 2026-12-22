// ─────────────────────────────────────────────────────────────────────────────
// The vocabulary — data before code.
// ─────────────────────────────────────────────────────────────────────────────

/** The layouts a record may name: `stress` by distance, `layered` from top to bottom, `grid` in rows and columns. */
export const LAYOUT_ALGORITHMS = ['stress', 'layered', 'grid'] as const;

export type LayoutAlgorithm = (typeof LAYOUT_ALGORITHMS)[number];

/** What is said of a name that is no layout. */
export const noLayoutNamed = (name: unknown): string => `there is no layout "${String(name)}"; the layouts are ${LAYOUT_ALGORITHMS.join(', ')}`;

/**
 * The node ceiling for EXACT all-pairs distances — the number the refusal
 * quotes.
 *
 * WHY there is a ceiling at all: phase 2 is `n × n` hops held as one matrix.
 * That is arithmetic, not a measurement: at this cap the matrix is
 * `5000 × 5000` 16-bit hops, 50 MB, and every doubling of `n` quadruples it.
 * What the cap costs in time is measured by `bench/layout` at 1,000 and 10,000
 * nodes, and its generated table is the only place a number for that may be
 * quoted from. This constant is the ONE line that moves if the bench says the
 * ceiling should sit elsewhere.
 */
export const LAYOUT_NODE_CAP = 5_000;

/** How many SGD passes a layout takes when the record does not say. */
export const LAYOUT_DEFAULT_ITERATIONS = 30;

/**
 * The seed a record that names none is run with.
 *
 * WHY a constant and not a clock: a seed is DATA (`Date.now()` is banned in
 * this library for exactly this reason). A record that omits the seed must
 * still replay byte-identically years later.
 */
export const LAYOUT_DEFAULT_SEED = 1;

/** Which column carries the node key, and which two carry an edge's endpoints. */
export interface GraphColumns {
  readonly key: string;
  readonly from: string;
  readonly to: string;
}

/** The common spelling of those three columns — every default the factory takes. */
export const DEFAULT_GRAPH_COLUMNS: GraphColumns = Object.freeze({ key: 'id', from: 'source', to: 'target' });

/** An undirected graph over the nodes table, with the edge rows it could not use COUNTED. */
export interface LayoutAdjacency {
  readonly n: number;
  /** `keys[i]` is node `i`'s key, in the nodes table's own row order. */
  readonly keys: readonly string[];
  readonly neighbours: readonly (readonly number[])[];
  /** The fold's honesty shape: rows seen, rows used, rows whose endpoints are not two distinct nodes. */
  readonly total: number;
  readonly used: number;
  readonly dropped: number;
}

/** Exact all-pairs hop distances, row-major, with the disconnected rule already applied. */
export interface LayoutDistances {
  readonly n: number;
  /** `n * n` hops. A disconnected pair carries `maxFinite + 1`. */
  readonly d: Uint16Array;
  /** The longest path that really exists. 0 when nothing is connected to anything. */
  readonly maxFinite: number;
  /** Matrix cells (ordered pairs) that no path joins. Counted, never silent. */
  readonly disconnectedPairs: number;
}

/**
 * What {@link place} is given. `anchored[i]` non-zero means node `i` must keep
 * its position — which it can only do where it HAS one: an anchor is honoured
 * only where `x0[i]` and `y0[i]` are both finite, and an anchored node with no
 * warm position is refused rather than frozen at a start the layout invented.
 */
export interface PlaceOptions {
  readonly distances: LayoutDistances;
  readonly seed: number;
  readonly iterations: number;
  /** The warm start: the previous act's `x`, or `NaN` where the node is new. */
  readonly x0?: ArrayLike<number>;
  readonly y0?: ArrayLike<number>;
  readonly anchored?: ArrayLike<number>;
}

export interface PlacedPositions {
  readonly x: Float64Array;
  readonly y: Float64Array;
}

/** Thrown when a layout cannot honestly be computed. The message is the sentence. */
export class LayoutError extends Error {
  constructor(problem: string) {
    super(problem);
    this.name = 'LayoutError';
  }
}
