// @vitest-environment jsdom
/**
 * Where a chart shows its one warning collection (`warningPlacement`), and every chart's notices in it.
 *
 * | case                                                        | 4.9.0                                         | after                                                     |
 * |-------------------------------------------------------------|-----------------------------------------------|-----------------------------------------------------------|
 * | frame (layeredRenderer / VizFrame), option absent, 2 notes  | list above the plot                           | byte-identical                                            |
 * | frame, `'list'`                                             | (no option)                                   | the same markup as absent                                 |
 * | frame, `'badge'`, 0 notes                                   | (no option)                                   | no button, no list                                        |
 * | frame, `'badge'`, 1 note / many notes                       | (no option)                                   | "1 warning" / "2 warnings" button over the corner, plot not moved |
 * | plain bar / line view, crowded slots (renderer)             | sentence drawn in the svg near the x axis     | an entry of the view's collection; nothing in the svg     |
 * | plain scatter/line/bar/histogram/box view, outside bounds    | sentence drawn in the svg                     | an entry of the view's collection, list or badge          |
 * | plain view, 0 notes                                         | svg alone                                     | no list, no button, the plot keeps its box                |
 * | chart used directly, no collection, crowded slots           | bottom-right, the sentence runs over the axes | top margin (bar) / the left note stack (line)             |
 * | keyboard on the badge                                       | (no option)                                   | badge.test.tsx                                            |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource, viewFrameFor, type ViewFrameRequest } from '../../adapter/index.js';
import { barRenderer, boxPlotRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from '../../contract/renderers.js';
import { emptySelection } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderRow, type ResolvedChannel } from '../../contract/types.js';
import { VizFrame, type VizFrameLayer } from '../VizFrame.js';
import { VizScatter } from '../VizScatter.js';
import { VizBar, PAD as BAR_PAD } from '../VizBar.js';
import { VizLine, PAD as LINE_PAD } from '../VizLine.js';
import type { WarningPlacement } from './WarningNotes.js';

const dispose: (() => void)[] = [];
afterEach(() => { for (const fn of dispose.splice(0)) fn(); cleanup(); });

const CROWDED = /closer together than a pointer can separate/;
const many = Array.from({ length: 40 }, (_, i) => ({ category: `c${String(i)}`, count: i + 1 }));
const entries = (el: Element) => [...el.querySelectorAll('ul.vzf-frame-warnings li')].map(li => li.textContent ?? '');
const toggle = (el: Element) => el.querySelector<HTMLButtonElement>('button.vzf-warning-toggle');

function mount(renderer: Renderer, rows: readonly RenderRow[], encodings: Record<string, string>, extra: object = {}, size = { width: 260, height: 200 }) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const handle = renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn() } });
  dispose.push(() => { handle.unmount(); el.remove(); });
  handle.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size, ...extra });
  return el;
}

// ── the frame ────────────────────────────────────────────────────────────────

const bars: VizFrameLayer = { layerId: 'bars', kind: 'bar', render: draw => <VizBar {...draw} field="category" data={many.slice(0, 12)} /> };
const dots: VizFrameLayer = { layerId: 'dots', kind: 'point', render: () => <VizScatter data={[{ id: 'one', x: 1, y: 12 }]} domain={{ y: [0, 5] }} /> };
const quiet: VizFrameLayer = { layerId: 'quiet', kind: 'point', render: () => <VizScatter data={[{ id: 'one', x: 1, y: 2 }]} domain={{ y: [0, 5] }} /> };

/** The list exactly as 4.9.0 rendered it for these two layers (captured from that release). */
const RELEASED_LIST = '<ul class="vzf-frame-warnings" aria-label="Chart warnings" tabindex="0"><li><strong><span data-warning-layer="bars">bars</span></strong> — the marks are closer together than a pointer can separate: each slot is 15.8px wide where a pointer target needs 24px, so a press may land on a neighbouring mark</li><li><strong><span data-warning-layer="dots">dots</span></strong> — y has 1 value outside the span this axis was given [0, 5]</li></ul>';
const RELEASED_BOX = '<div class="vzf-frame" role="group" aria-label="2 layers on one frame" data-vzf="frame" style="position: relative; width: 260px; height: 200px; overflow: auto;">';

describe('a frame', () => {
  it('without the option draws the released list, and `list` draws the same markup', () => {
    const absent = render(<VizFrame layers={[bars, dots]} width={260} height={200} />).container.innerHTML;
    cleanup();
    const list = render(<VizFrame layers={[bars, dots]} width={260} height={200} warningPlacement="list" />).container.innerHTML;
    expect(list).toBe(absent);
    expect(absent.startsWith(RELEASED_BOX + RELEASED_LIST)).toBe(true);
  });

  it.each([
    { layers: [bars], label: '1 warning' },
    { layers: [bars, dots], label: '2 warnings' },
  ])('as a badge says "$label" over its corner, and the plot keeps its place', ({ layers, label }) => {
    const { container } = render(<VizFrame layers={layers} width={260} height={200} warningPlacement="badge" />);
    const frame = container.querySelector<HTMLElement>('[data-vzf="frame"]')!;
    const button = toggle(frame)!;
    expect(button.textContent).toBe(label);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    // the same list, in the tree for a screen reader, out of sight and out of the tab order until opened
    const list = frame.querySelector('ul.vzf-frame-warnings')!;
    expect(button.getAttribute('aria-controls')).toBe(list.id);
    expect(list.getAttribute('aria-label')).toBe('Chart warnings');
    expect(list.classList.contains('vzf-sr-only')).toBe(true);
    expect(list.getAttribute('tabindex')).toBe('-1');
    expect(entries(frame)).toHaveLength(layers.length);
    // overlaid: the badge layer is the only thing before the plot, and nothing makes the box scroll
    expect(button.parentElement!.className).toBe('vzf-warning-badge');
    expect(frame.querySelector('.vzf-frame-plot')!.previousElementSibling).toBe(button.parentElement);
    expect(frame.style.overflow).toBe('');
  });

  it('as a badge with nothing to say shows no button and no list', () => {
    const { container } = render(<VizFrame layers={[quiet]} width={260} height={200} warningPlacement="badge" />);
    expect(toggle(container)).toBeNull();
    expect(container.querySelector('ul.vzf-frame-warnings')).toBeNull();
  });

  it('takes the placement through the layered renderer', () => {
    const rows = [{ id: 'one', x: 1, y: 12 }];
    const layer = { layerId: 'dots', table: 't', rows, encodings: { x: 'x', y: 'y' } };
    const frame = { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 12], bounds: [0, 5] } as ResolvedChannel };
    const el = mount(layeredRenderer({ layers: { dots: { kind: 'point' } }, warningPlacement: 'badge' }), rows, { x: 'x', y: 'y' }, { layers: [layer], frame });
    expect(toggle(el)!.textContent).toBe('1 warning');
    expect(entries(el)).toEqual([expect.stringMatching(/^dots — y has 1 value outside its declared bounds \[0, 5\]/)]);
  });
});

// ── a view drawn by itself ───────────────────────────────────────────────────

async function plainBar(typed: boolean, placement?: WarningPlacement) {
  const dashboard = buildDashboard({ defaultTable: 'shelf',
    data: { shelf: { rows: many, ...(typed ? { columns: { category: { type: 'string' as const }, count: { type: 'number' as const } } } : {}) } },
    actors: { v: { actor: 'user' } },
    encodings: [{ viewId: 'v', chartKind: 'bar', channels: ['category'], initial: { category: 'category' } }] });
  const session = dashboard.createSession();
  const store = createSessionView(sessionSource(session));
  dispose.push(() => store.dispose());
  await store.refresh();
  const frame = await viewFrameFor(session, { viewId: 'v', table: 'shelf', chartKind: 'bar', encodings: { category: 'category' },
    columns: store.getState().columns as ViewFrameRequest['columns'] });
  return mount(barRenderer(placement === undefined ? {} : { warningPlacement: placement }), many, { category: 'category' }, { frame }, { width: 360, height: 240 });
}

describe('a plain view', () => {
  it.each([
    { typed: false, placement: undefined },
    { typed: true, placement: 'list' as const },
  ])('lists crowded bars in its collection, never in the picture (typed columns $typed, $placement)', async ({ typed, placement }) => {
    const el = await plainBar(typed, placement);
    expect(entries(el)).toEqual([expect.stringMatching(/^v — the marks are closer together than a pointer can separate: each slot is 7.7px/)]);
    expect(el.querySelector('svg .vzf-crowded-note')).toBeNull();
    expect(el.querySelector('svg.vzf-bar')!.getAttribute('aria-label')).toBe('count by category');
    expect(el.querySelector('[data-vzf="view"]')!.getAttribute('role')).toBeNull();
  });

  it('puts crowded bars behind the badge when asked', async () => {
    const el = await plainBar(true, 'badge');
    expect(toggle(el)!.textContent).toBe('1 warning');
    expect(entries(el)).toEqual([expect.stringMatching(CROWDED)]);
    expect(el.querySelector('svg .vzf-crowded-note')).toBeNull();
  });

  it.each([undefined, 'badge'] as const)('lists a crowded band line in its collection (%s)', (placement) => {
    const rows = many.map(({ category }, i) => ({ category, value: i }));
    const x = { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: rows.map(r => r.category) } as unknown as ResolvedChannel;
    const el = mount(lineRenderer(placement === undefined ? {} : { warningPlacement: placement }), rows, { x: 'category', y: 'value' }, { frame: { x } });
    expect(entries(el)).toEqual([expect.stringMatching(CROWDED)]);
    expect(el.querySelector('svg .vzf-crowded-note')).toBeNull();
  });

  const channel = (domain: [number, number], bounds: [number, number]) => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain, bounds }) as ResolvedChannel;
  const KINDS: { kind: string; make: (o: { warningPlacement: WarningPlacement }) => Renderer; rows: readonly RenderRow[]; encodings: Record<string, string> }[] = [
    { kind: 'scatter', make: scatterRenderer, rows: [{ id: 'a', x: 1, y: 12 }], encodings: { x: 'x', y: 'y' } },
    { kind: 'line', make: lineRenderer, rows: [{ x: 1, y: 12 }, { x: 2, y: 1 }], encodings: { x: 'x', y: 'y' } },
    { kind: 'bar', make: barRenderer, rows: [{ category: 'A', count: 12 }], encodings: { category: 'category', y: 'count' } },
    { kind: 'histogram', make: histogramRenderer, rows: [{ x0: 0, x1: 1, count: 12 }], encodings: { x: 'v', y: 'count' } },
    { kind: 'box plot', make: boxPlotRenderer, rows: [{ category: 'A', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 12, outliers: [], count: 4 }], encodings: { x: 'category', y: 'y' } },
  ];
  it.each(KINDS.flatMap(k => (['list', 'badge'] as const).map(placement => ({ ...k, placement }))))(
    'a $kind says what stands outside its bounds in its $placement', ({ make, rows, encodings, placement }) => {
      const el = mount(make({ warningPlacement: placement }), rows, encodings, { frame: { y: channel([0, 12], [0, 5]) } });
      expect(entries(el)).toEqual([expect.stringMatching(/^v — y has 1 .* outside /)]);
      expect(el.querySelector('svg .vzf-outside-note')).toBeNull();
      expect(toggle(el) === null).toBe(placement === 'list');
    });

  it('with nothing to say draws no list and no button, and the plot keeps the view box', () => {
    const el = mount(barRenderer({ warningPlacement: 'badge' }), many.slice(0, 3), { category: 'category' });
    const view = el.querySelector<HTMLElement>('[data-vzf="view"]')!;
    expect(view.querySelector('ul, button.vzf-warning-toggle')).toBeNull();
    expect(view.style.overflow).toBe('');
    expect(view.firstElementChild!.className).toBe('vzf-frame-plot');
  });
});

// ── a chart with no collection above it ──────────────────────────────────────

describe('a chart used directly', () => {
  it('a bar puts crowded words in its top margin, clear of the bars and both axes', () => {
    const { container } = render(<VizBar data={many} field="shelf" width={360} height={340} />);
    const note = container.querySelector('text.vzf-crowded-note')!;
    expect(note.textContent).toMatch(CROWDED);
    expect(Number(note.getAttribute('y'))).toBe(BAR_PAD.t - 6);
    expect(Number(note.getAttribute('x'))).toBe(BAR_PAD.l);
    expect(note.getAttribute('text-anchor')).toBe('start');
  });

  it('a bar continues the margin stack below a sentence about bounds', () => {
    const { container } = render(<VizBar data={many} field="shelf" width={360} height={340} domain={{ y: [0, 5] }} />);
    const outside = container.querySelector('text.vzf-outside-note')!;
    const crowded = container.querySelector('text.vzf-crowded-note')!;
    expect(Number(crowded.getAttribute('y'))).toBe(Number(outside.getAttribute('y')) + 11);
  });

  it('a band line puts crowded words on its left note stack, never on the excluded note\'s line', () => {
    const rows = many.map(({ category }, i) => ({ category, value: i }));
    const bare = render(<VizLine data={rows} width={300} height={300} dateField="shelf" />);
    const alone = bare.container.querySelector('text.vzf-crowded-note')!;
    expect(Number(alone.getAttribute('x'))).toBe(LINE_PAD.l);
    expect(alone.getAttribute('text-anchor')).toBe('start');
    cleanup();
    const both = render(<VizLine data={rows} width={300} height={300} dateField="shelf" domain={{ transform: { y: 'log' } }} />);
    const excluded = both.container.querySelector('text.vzf-excluded-note')!;
    expect(Number(both.container.querySelector('text.vzf-crowded-note')!.getAttribute('y'))).toBe(Number(excluded.getAttribute('y')) - 11);
  });
});
