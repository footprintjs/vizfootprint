// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import type { ScreenBar } from '../contract/locate.js';
import { createVizScreenTools } from './index.js';

const chart = { viewId: 'teams', field: 'team', title: 'Visits', unit: 'people' };
const page = { chart: 'c1', offset: 0, limit: 1 };
const first: ScreenBar = { label: 'A', measure: 3, outline: 'none' };
const second: ScreenBar = { label: 'B', measure: 8, outline: 'none' };

function mount(last: ScreenBar, inspect?: () => void) {
  const port = createVizScreenTools({ charts: [chart], pages: true, pairedPoints: true, revision: () => 'r' });
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  document.body.append(svg);
  const box = { left: 0, top: 0, width: 200, height: 250 } as DOMRect;
  svg.getBoundingClientRect = () => box;
  const locate = vi.fn(() => ({ found: true, kind: 'box', box } as const));
  const rows = [first, last];
  port.bar(chart.viewId).attach(() => {
    inspect?.();
    return { ...chart, element: svg, omitted: 0, bars: rows, locate };
  });
  return { port, rows, locate };
}
afterEach(() => document.body.replaceChildren());

it('refuses ambiguous or invalid host-supplied bars even outside the requested page', async () => {
  for (const [patch, reason] of [
    [{ label: 'A' }, 'ambiguous'], [{ label: '' }, 'unsupported'], [{ measure: NaN }, 'unsupported'],
    [{ measure: -Infinity }, 'unsupported'], [{ outline: 'maybe' }, 'unsupported'],
  ] as const) {
    const { port, locate } = mount({ ...second, ...patch } as ScreenBar);
    expect(port.usable()[0]!.state).toBe('unavailable');
    for (const args of [{}, page]) expect(await port.call('chart_context', args)).toEqual({ ok: false, reason });
    expect(locate).not.toHaveBeenCalled();
    port.dispose();
  }
});

it('refuses an off-page change before a mark gesture and preserves equal measures on distinct labels', async () => {
  const { port, rows, locate } = mount({ ...second, measure: first.measure });
  const read = await port.call('chart_context', page) as { snapshot: string; marks: { mark: string }[] };
  expect(read.marks).toMatchObject([{ label: 'A', measure: 3 }]);
  rows[1] = { ...second, label: 'A' };
  expect(await port.call('point_at_mark', { snapshot: read.snapshot, mark: read.marks[0]!.mark }))
    .toEqual({ ok: false, reason: 'refresh_context' });
  expect(locate).not.toHaveBeenCalled();
  port.dispose();
});

it.each(['throw','reset'])('retires only the readiness read when the host replaces its picture (%s)', why => {
  const { port } = mount(second, () => {
    port.reset();
    if (why === 'throw') throw Error('private');
  });
  expect(port.usable()).toEqual([]);
  port.dispose();
});
