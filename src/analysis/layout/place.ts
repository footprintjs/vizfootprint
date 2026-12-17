import { LayoutError, type LayoutDistances, type PlacedPositions, type PlaceOptions } from './contract.js';
import { type Rng, makeRng } from '../../fdr/rng.js';

// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — the seeded SGD stress iterations.
// ─────────────────────────────────────────────────────────────────────────────
const TAU = Math.PI * 2;

/** How far off its ideal spot a fresh node is jittered, as a share of the ring's radius. */
const JITTER_SHARE = 0.05;

/** The separation given to two nodes that sit on exactly the same point. */
const COINCIDENT_NUDGE = 1e-9;

/**
 * Where the learning rate FINISHES, as a share of the tightest pair's full
 * correction (the paper's damping term, its `epsilon`).
 *
 * WHY it is not 1: a schedule that ends at a full correction spends its last
 * pass satisfying each adjacent pair exactly, in order, and each one it
 * satisfies undoes a little of the one before. Ending small makes the last
 * passes settle the picture instead of stirring it. The value was CHOSEN at
 * `bench/layout`, over the grid (a graph with a real 2-D shape) and the
 * synthetic random graph (one with none) — and the table that bench generates
 * is the only place the difference it makes may be quoted from.
 */
const SETTLE_SHARE = 0.01;

/**
 * `anchored[i]` as the flag it is: absent means nothing is pinned.
 *
 * WHY it refuses an anchor with no warm position instead of honouring it: an
 * anchor is a MEMORY — the mental-map law is that a node the reader has already
 * placed does not move. A node with no finite `x0`/`y0` has no remembered
 * position, so `startFrom` would put it on the seeded ring and this flag would
 * then freeze it there forever: a coordinate the layout invented, pinned as
 * though a person had chosen it. That is the inverse of what anchoring is for,
 * so the act does not happen.
 */
function pinnedFlags(
  n: number,
  anchored: ArrayLike<number> | undefined,
  x0: ArrayLike<number> | undefined,
  y0: ArrayLike<number> | undefined,
): Uint8Array {
  const fixed = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    if ((anchored?.[i] ?? 0) === 0) continue;
    if (!Number.isFinite(x0?.[i] ?? Number.NaN) || !Number.isFinite(y0?.[i] ?? Number.NaN)) {
      throw new LayoutError(
        `node ${i} is anchored but has no position to keep (x0=${String(x0?.[i])}, y0=${String(y0?.[i])}): ` +
          `an anchor holds a node where it already IS, so a new node cannot be one — leave it unanchored and it will be placed`,
      );
    }
    fixed[i] = 1;
  }
  return fixed;
}

/** The mean position of the neighbours node `i` already has a place for. */
function centroidOf(
  distances: LayoutDistances,
  x: Float64Array,
  y: Float64Array,
  warm: Uint8Array,
  i: number,
): { x: number; y: number; count: number } {
  const n = distances.n;
  const base = i * n;
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let j = 0; j < n; j += 1) {
    if (distances.d[base + j] !== 1 || warm[j] !== 1) continue;
    sx += x[j]!;
    sy += y[j]!;
    count += 1;
  }
  return { x: count === 0 ? 0 : sx / count, y: count === 0 ? 0 : sy / count, count };
}

/**
 * The starting positions: the warm start where there is one, the seeded ring
 * where there is not.
 *
 * A node the previous act placed starts exactly where it was. A NEW node
 * starts at the centroid of the neighbours that already have a place, which is
 * what keeps an added node near the part of the picture it belongs to; a new
 * node with no placed neighbour goes on the ring, whose rotation and jitter
 * come from the seed and nowhere else.
 */
function startFrom(
  distances: LayoutDistances,
  rng: Rng,
  x0: ArrayLike<number> | undefined,
  y0: ArrayLike<number> | undefined,
): PlacedPositions {
  const n = distances.n;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const warm = new Uint8Array(n);
  for (let i = 0; i < n; i += 1) {
    const px = x0?.[i] ?? Number.NaN;
    const py = y0?.[i] ?? Number.NaN;
    if (Number.isFinite(px) && Number.isFinite(py)) {
      x[i] = px;
      y[i] = py;
      warm[i] = 1;
    }
  }

  const radius = Math.max(1, distances.maxFinite) / 2;
  const rotation = rng.next() * TAU;
  const jitter = radius * JITTER_SHARE;
  for (let i = 0; i < n; i += 1) {
    if (warm[i] === 1) continue;
    // Both draws happen before the branch, so the stream does not depend on
    // which arm a node took — the seed alone decides the numbers.
    const wobbleX = (rng.next() - 0.5) * jitter;
    const wobbleY = (rng.next() - 0.5) * jitter;
    const near = centroidOf(distances, x, y, warm, i);
    const angle = rotation + (TAU * i) / n;
    const anchorX = near.count === 0 ? radius * Math.cos(angle) : near.x;
    const anchorY = near.count === 0 ? radius * Math.sin(angle) : near.y;
    x[i] = anchorX + wobbleX;
    y[i] = anchorY + wobbleY;
  }
  return { x, y };
}

/** Fisher-Yates over the node indices, from the seeded stream. */
function shuffle(order: Int32Array, rng: Rng): void {
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng.next() * (i + 1));
    const swap = order[i]!;
    order[i] = order[j]!;
    order[j] = swap;
  }
}

/**
 * The SGD stress iterations.
 *
 * Each pass visits every pair once, in an order the seeded stream shuffles, and
 * moves the two nodes towards the distance the graph says they should be at.
 * The learning rate decays exponentially from `1 / wMin` (the loosest pair's
 * step, big enough to be capped at a full correction early on) down to
 * a small fraction ({@link SETTLE_SHARE}) of `1 / wMax`, the tightest pair's
 * step — the schedule the paper gives, damping and all.
 *
 * WHY the NODE order is shuffled rather than a term list: the term list is
 * `n (n-1) / 2` entries, and the matrix is already `n × n`. Permuting the nodes
 * and walking the pairs in that order changes the order every pass at O(n)
 * extra memory, which is what lets the cap be about the matrix and nothing else.
 */
export function place(options: PlaceOptions): PlacedPositions {
  const { distances, seed, iterations } = options;
  const n = distances.n;
  const rng = makeRng(seed);
  const { x, y } = startFrom(distances, rng, options.x0, options.y0);
  const fixed = pinnedFlags(n, options.anchored, options.x0, options.y0);

  const order = new Int32Array(n);
  for (let i = 0; i < n; i += 1) order[i] = i;

  // w = d^-2, so the loosest pair is the longest distance and the tightest is
  // one hop. Both ends of the schedule are read off the matrix, never guessed.
  const longest = distances.disconnectedPairs > 0 ? distances.maxFinite + 1 : distances.maxFinite;
  const etaMax = Math.max(1, longest * longest);
  const decay = Math.log(etaMax / SETTLE_SHARE) / Math.max(1, iterations - 1);

  for (let pass = 0; pass < iterations; pass += 1) {
    shuffle(order, rng);
    const eta = etaMax * Math.exp(-decay * pass);
    for (let p = 0; p < n; p += 1) {
      const i = order[p]!;
      for (let q = p + 1; q < n; q += 1) {
        const j = order[q]!;
        if (fixed[i] === 1 && fixed[j] === 1) continue;
        const ideal = distances.d[i * n + j]!;
        const rate = Math.min((1 / (ideal * ideal)) * eta, 1);
        let dx = x[i]! - x[j]!;
        let dy = y[i]! - y[j]!;
        let apart = Math.sqrt(dx * dx + dy * dy);
        if (apart === 0) {
          // Two nodes on one point have no direction to be moved along. Push
          // them apart along a FIXED axis rather than a random one: the nudge
          // must be the same on every replay.
          dx = COINCIDENT_NUDGE;
          dy = 0;
          apart = COINCIDENT_NUDGE;
        }
        // A pinned partner takes none of the correction, so the free node takes
        // all of it; two free nodes split it.
        const share = fixed[i] === 1 || fixed[j] === 1 ? 1 : 0.5;
        const move = (rate * (apart - ideal) * share) / apart;
        if (fixed[i] === 0) {
          x[i] = x[i]! - move * dx;
          y[i] = y[i]! - move * dy;
        }
        if (fixed[j] === 0) {
          x[j] = x[j]! + move * dx;
          y[j] = y[j]! + move * dy;
        }
      }
    }
  }
  return { x, y };
}
