// @vitest-environment jsdom
/**
 * 10,000-POINT RENDER TIME through each door the layer port touches: a scatter
 * and a line on their single-mark renderers (`plainView`), and a point layer and
 * a line layer on `layeredRenderer` (the frame). One mount per sample, the
 * clock around the first `update()` (a synchronous React render, so the DOM has
 * settled when it returns). One warm-up per case, then nine samples in rotating
 * order; the median is the figure. jsdom, not a browser: this compares one
 * commit with another on one machine, it is not a browser frame time.
 *
 *   npm run bench:layers      (from the repository root: writes bench/layers/last-run.json and prints it)
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { it } from 'vitest';
import { emptySelection, layeredRenderer, lineRenderer, RENDERER_PROTOCOL_VERSION, scatterRenderer, type Renderer, type RenderState } from '../../ui/src/contract/index.js';

const N = 10_000;
const SAMPLES = 9;
const rows = Array.from({ length: N }, (_, i) => ({ id: `r${String(i)}`, x: i, y: Math.sin(i / 50) * 40 + 50 }));
const encodings = { x: 'x', y: 'y' };
const frame = {
  x: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, N - 1] },
  y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [10, 90] },
} as unknown as NonNullable<RenderState['frame']>;
const noop = (): void => undefined;
const callbacks = { emit: noop, hover: noop, reencodeRequest: noop, navigate: noop };

const CASES: Readonly<Record<string, () => { renderer: Renderer; state: Partial<RenderState> }>> = {
  'scatter, single-mark renderer': () => ({ renderer: scatterRenderer(), state: { rows, encodings } }),
  'line, single-mark renderer': () => ({ renderer: lineRenderer(), state: { rows, encodings } }),
  'point layer, frame': () => ({ renderer: layeredRenderer({ layers: { a: { kind: 'point' } } }), state: { frame, layers: [{ layerId: 'a', table: 't', rows, encodings }] } }),
  'line layer, frame': () => ({ renderer: layeredRenderer({ layers: { a: { kind: 'line' } } }), state: { frame, layers: [{ layerId: 'a', table: 't', rows, encodings }] } }),
};

function once(make: () => { renderer: Renderer; state: Partial<RenderState> }): number {
  const { renderer, state } = make();
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks, layers: { a: callbacks } });
  const start = performance.now();
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 640, height: 400 }, ...state });
  const ms = performance.now() - start;
  if (el.querySelector('.vzf-chart-refusal') !== null) throw new Error(`refused: ${el.textContent ?? ''}`);
  mounted.unmount();
  el.remove();
  return ms;
}

it('renders 10,000 points through each door', () => {
  const entries = Object.entries(CASES);
  for (const [, make] of entries) once(make); // one warm-up per case
  const samples: Record<string, number[]> = Object.fromEntries(entries.map(([name]) => [name, []]));
  for (let round = 0; round < SAMPLES; round++) {
    for (let slot = 0; slot < entries.length; slot++) {
      const [name, make] = entries[(round + slot) % entries.length]!;
      samples[name]!.push(once(make));
    }
  }
  const median = (v: readonly number[]): number => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
  const result = {
    node: process.version,
    points: N,
    samplesPerCase: SAMPLES,
    scope: 'jsdom first render of a fresh mount; not a browser frame time',
    medianMs: Object.fromEntries(Object.entries(samples).map(([name, v]) => [name, Math.round(median(v) * 10) / 10])),
    samplesMs: Object.fromEntries(Object.entries(samples).map(([name, v]) => [name, v.map((ms) => Math.round(ms * 10) / 10)])),
  };
  const text = JSON.stringify(result, null, 2);
  writeFileSync(path.resolve('bench/layers/last-run.json'), `${text}\n`);
  process.stdout.write(`${text}\n`);
});
