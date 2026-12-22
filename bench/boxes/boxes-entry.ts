/**
 * WHAT ONE MAP OF A NETWORK WITH BOXES COSTS, at two sizes. Bundled by
 * `run.mjs`, prints one JSON object. Every reading is taken from rows, so the
 * joining of the two tables is in it.
 */
import { cpus } from 'node:os';
import { mapAt } from '../../src/network/map.js';
import { networkOf } from '../../src/network/network.js';
import { mapOfPick } from '../../src/network/pick.js';
import { treeOf } from '../../src/network/tree.js';
import { spin, stats, timeOnce } from '../layout/measure.js';
import { shopOf } from './shop.js';

const SIZES = [{ nodes: 5_000, boxes: 400, edges: 10_000 }, { nodes: 20_000, boxes: 1_600, edges: 40_000 }];
const REPS = 9;
const round = (ms: number): number => Math.round(ms * 100) / 100;
function real<T extends object>(answer: T | { readonly rejected: string }): T {
  if ('rejected' in answer) throw new Error(answer.rejected as string);
  return answer as T;
}

function measure(size: (typeof SIZES)[number]) {
  const shop = shopOf(size);
  const network = () => real(networkOf(shop.nodes, shop.edges, { key: 'key', source: 'from', target: 'to' }, { directed: true }));
  const treeFrom = (read: ReturnType<typeof network>) => real(treeOf(read, shop.nodes, { key: 'key', levels: shop.levels }));
  const read = network();
  const tree = treeFrom(read);
  const [area] = tree.boxes;
  const path = area!.box!.path;
  const phases: Record<string, () => unknown> = {
    'read the two tables': network,
    'find the boxes': () => treeFrom(read),
    'draw up the first map': () => real(mapAt(tree)),
    'draw up the map inside one box': () => real(mapAt(tree, path)),
    'read the map from a pick': () => mapOfPick(tree, { kind: 'point', field: 'area', value: path[0] }),
    'all of it, from the rows to the map inside one box': () => {
      const fresh = treeFrom(network());
      return real(mapAt(fresh, mapOfPick(fresh, { kind: 'point', field: 'area', value: path[0] }).path));
    },
  };
  return {
    ...size,
    madeBoxes: tree.boxes.length,
    first: { nodes: real(mapAt(tree)).nodes.length, edges: real(mapAt(tree)).edges.length },
    inside: { nodes: real(mapAt(tree, path)).nodes.length, edges: real(mapAt(tree, path)).edges.length },
    phases: Object.entries(phases).map(([phase, run]) => {
      run(); // the warm-up, thrown away
      const wall = stats(Array.from({ length: REPS }, () => timeOnce(run).ms));
      return { phase, ms: round(wall.median), p95Ms: round(wall.p95) };
    }),
  };
}

const clockReadMs = round(timeOnce(() => spin(40)).ms);
const sizes = SIZES.map(measure);
/** Four times the rows and the boxes must cost more, or the clock is not timing the work. */
const [small, big] = sizes.map(({ phases }) => phases.at(-1)!.ms) as [number, number];
const clock = Math.abs(clockReadMs - 40) < 8;
const grows = big > 1.5 * small;
console.log(JSON.stringify({
  node: process.version, platform: `${process.platform} ${process.arch}`, cpu: cpus()[0]?.model ?? 'unknown', generatedAt: new Date().toISOString(),
  reps: REPS, controls: { clockAskedMs: 40, clockReadMs, clock, grows, live: clock && grows }, sizes,
}));
