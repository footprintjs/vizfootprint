/**
 * NETWORK PICTURE BENCH: what one picture costs, and what the first and the
 * later questions about it cost. `README.md` says how to read the table.
 */
import { networkPicture } from '../../src/network/picture/picture.js';
import type { NetworkShape, PlacedShape } from '../../src/network/picture/types.js';
import { mulberry32, stats } from '../step0/gen.js';
import { gc, spin } from '../step0-wasm/measure.js';

const REPS = Number(process.env['NETWORK_BENCH_REPS'] ?? 25);
const WARMUP = 5;
const QUESTIONS = 500;
const SIZES = [{ nodes: 300, edges: 450 }, { nodes: 1000, edges: 4000 }];

/** Boxes of 120 by 40 px, strewn over a square that gives each one 240 by 160 px, joined at random. */
function sample(nodes: number, edges: number): { network: NetworkShape; places: PlacedShape[]; side: number } {
  const random = mulberry32(42), side = Math.sqrt(nodes * 240 * 160);
  return {
    side,
    network: {
      directed: true,
      nodes: Array.from({ length: nodes }, (_, row) => ({ key: row, row })),
      edges: Array.from({ length: edges }, (_, row) => ({ row, source: Math.floor(random() * nodes), target: Math.floor(random() * nodes) })),
    },
    places: Array.from({ length: nodes }, () => ({ x: random() * side, y: random() * side, width: 120, height: 40 })),
  };
}

const measures: { size: string; arm: string; median: number; p95: number; n: number }[] = [];
function timed(size: string, arm: string, run: () => unknown, share = 1): void {
  for (let i = 0; i < WARMUP; i++) run();
  const taken = Array.from({ length: REPS }, () => {
    gc();
    const start = performance.now();
    run();
    return (performance.now() - start) / share;
  });
  const { median, p95, n } = stats(taken);
  measures.push({ size, arm, median, p95, n });
}

timed('control', 'a block of 40 ms', () => spin(40));
const counts = SIZES.map(({ nodes, edges }) => {
  const { network, places, side } = sample(nodes, edges), size = `${nodes} nodes, ${edges} edges`;
  const random = mulberry32(7);
  const points = Array.from({ length: QUESTIONS }, () => ({ x: random() * side, y: random() * side }));
  timed(size, 'the picture, lines straight', () => networkPicture(network, places));
  timed(size, 'the picture, lines going around', () => networkPicture(network, places, { around: true }));
  const picture = networkPicture(network, places, { around: true });
  // The first question builds the indexes, so each run asks a picture of its own.
  const fresh = Array.from({ length: REPS + WARMUP }, () => networkPicture(network, places));
  timed(size, 'the first question at a point', () => fresh.pop()!.markAt(points[0]!, 6));
  picture.markAt(points[0]!, 14);
  timed(size, 'a later question at a point', () => points.forEach((at) => picture.markAt(at, 6)), QUESTIONS);
  timed(size, 'a key', () => points.forEach((_, i) => picture.next({ node: i % nodes }, 'ArrowRight')), QUESTIONS);
  return { size, ...picture.counts, edges, drawn: picture.edges.length };
});

process.stdout.write(JSON.stringify({ node: process.version, measures, counts }));
