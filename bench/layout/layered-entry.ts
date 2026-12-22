/**
 * WHAT `layered` COSTS, by shape and by steps. Bundled by `layered.mjs`, prints
 * one JSON object. `placeLayers` is timed and not the layout itself, because
 * the layout refuses above its ceiling and this is where the ceiling comes from.
 */
import { cpus } from 'node:os';
import { downwardOf } from '../../src/analysis/layout/layered/downward.js';
import { ranksOf } from '../../src/analysis/layout/layered/ranks.js';
import { LAYERED_STEP_CAP, placeLayers, stepsOf } from '../../src/analysis/layout/layered.js';
import { SHAPES, type Shape } from './layered-shapes.js';
import { spin, stats, timeOnce } from './measure.js';

const SIZES = [12_500, 25_000, 50_000, 100_000];
const REPS = 5;
const round = (ms: number): number => Math.round(ms * 10) / 10;

const place = ({ nodes, edges }: Shape) => {
  const below = downwardOf(nodes, edges);
  const layering = { below, rank: ranksOf(below) };
  return { steps: stepsOf(layering), layers: layering.rank.reduce((most, rank) => Math.max(most, rank + 1), 0), places: placeLayers(Array.from({ length: nodes }, () => ({ width: 128, height: 48 })), layering) };
};

/** One shape at one size: the wall clock, and the processor time beside it, which a busy machine disturbs less. */
function measure(shape: string, asked: number) {
  const network = SHAPES[shape]!(asked);
  const { steps, layers } = place(network); // the warm-up, thrown away
  const wall: number[] = [];
  const cpu: number[] = [];
  for (let i = 0; i < REPS; i += 1) {
    const before = process.cpuUsage();
    wall.push(timeOnce(() => place(network)).ms);
    const { user, system } = process.cpuUsage(before);
    cpu.push((user + system) / 1000);
  }
  const [w, c] = [stats(wall), stats(cpu)];
  return { shape, nodes: network.nodes, edges: network.edges.length, layers, steps, wallMs: round(w.median), wallMinMs: round(w.min), cpuMs: round(c.median), usPerStep: round((c.median * 1000) / steps) };
}

const read = timeOnce(() => spin(40)).ms;
const rows = Object.keys(SHAPES).flatMap((shape) => SIZES.map((size) => measure(shape, size)));
/** Eight times the steps must cost more than twice the time, or the clock is not timing the layout. */
const grows = Object.keys(SHAPES).every((shape) => {
  const own = rows.filter((row) => row.shape === shape);
  return own.at(-1)!.cpuMs > 2 * own[0]!.cpuMs;
});
const clock = Math.abs(read - 40) < 8;
console.log(JSON.stringify({
  node: process.version, platform: `${process.platform} ${process.arch}`, cpu: cpus()[0]?.model ?? 'unknown', generatedAt: new Date().toISOString(),
  reps: REPS, cap: LAYERED_STEP_CAP, controls: { clockAskedMs: 40, clockReadMs: round(read), clock, grows, live: clock && grows }, rows,
}));
