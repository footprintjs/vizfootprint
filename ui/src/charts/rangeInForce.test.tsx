// @vitest-environment jsdom
/**
 * THE BAND IS THE RANGE IN FORCE — every brushing chart, on both mounts (the React component and the renderer
 * contract), against a real session.
 *
 * Case | What the record holds | What the chart draws
 * an act from outside (an agent's range) | the range | the band, its edges where the chart's own marks for the bounds stand
 * a drag | the landed range | a preview while dragging, then the record's band
 * a step back / forward | before / after the brush | no band / the band again
 * a clear | nothing | no band
 * a drag the host does not land | the earlier range | the earlier range, not the drag
 * a range reaching past the axis | the range | cut at the plot's edge, marked as going on
 * a range wholly outside the axis | the range | no band, and a sentence in the accessible name
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import type { ChartEmission } from 'vizfootprint/selection';
import { createSessionView, sessionSource } from '../adapter/index.js';
import { histogramRenderer, lineRenderer, scatterRenderer, selectionForView, RENDERER_PROTOCOL_VERSION } from '../contract/index.js';
import type { RenderSelection, Renderer } from '../contract/index.js';
import { polyfillPointerEvent } from '../contract/pointerEvent.coverage.helpers.js';
import { VizHistogram } from './VizHistogram.js';
import { VizLine } from './VizLine.js';
import { VizScatter } from './VizScatter.js';

polyfillPointerEvent();
afterEach(cleanup);

const ROWS = [
  { id: 'a', units: 10, price: 5 },
  { id: 'b', units: 20, price: 8 },
  { id: 'c', units: 30, price: 2 },
  { id: 'd', units: 40, price: 6 },
];
const BINS = [{ x0: 10, x1: 20, count: 1 }, { x0: 20, x1: 30, count: 1 }, { x0: 30, x1: 40, count: 2 }];
const WIDTH = 400;
const HEIGHT = 300;

interface Chart {
  readonly kind: 'histogram' | 'line' | 'scatter';
  /** The rows the contract mount is handed. */
  readonly rows: readonly Record<string, unknown>[];
  readonly encodings: Readonly<Record<string, string>>;
  readonly renderer: () => Renderer;
  readonly component: (selection: RenderSelection, onEmit: (e: ChartEmission) => void) => JSX.Element;
  /** Where the chart's own mark for an x value stands: the oracle for a band edge. */
  readonly markAt: (svg: SVGSVGElement, value: number) => number;
}

const cx = (svg: SVGSVGElement, selector: string, at: number): number => Number(svg.querySelectorAll(selector)[at]!.getAttribute('cx'));
const CHARTS: readonly Chart[] = [
  {
    kind: 'histogram', rows: BINS, encodings: { x: 'units' }, renderer: () => histogramRenderer(),
    component: (selection, onEmit) => <VizHistogram viewId="v" field="units" data={BINS} selection={selection} onEmit={onEmit} width={WIDTH} height={HEIGHT} />,
    markAt: (svg, value) => {
      const hit = svg.querySelector(`rect.vzf-hist-hit[data-bucket="${value === 40 ? 30 : value}"]`)!;
      return Number(hit.getAttribute('x')) + (value === 40 ? Number(hit.getAttribute('width')) : 0);
    },
  },
  {
    kind: 'line', rows: ROWS, encodings: { x: 'units', y: 'price' }, renderer: () => lineRenderer(),
    component: (selection, onEmit) => <VizLine viewId="v" dateField="units" data={ROWS.map((r) => ({ at: r.units, value: r.price }))} selection={selection} onEmit={onEmit} width={WIDTH} height={HEIGHT} />,
    markAt: (svg, value) => cx(svg, 'circle.vzf-line-dot', value / 10 - 1),
  },
  {
    kind: 'scatter', rows: ROWS, encodings: { x: 'units', y: 'price' }, renderer: () => scatterRenderer(),
    component: (selection, onEmit) => <VizScatter viewId="v" xField="units" yField="price" data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price, row: r }))} selection={selection} onEmit={onEmit} width={WIDTH} height={HEIGHT} />,
    markAt: (svg, value) => cx(svg, 'circle.vzf-dot', value / 10 - 1),
  },
];

/** A session with one view of this chart, and the chart mounted on it, drawn from the session's own fold. */
async function mounted(chart: Chart, mount: 'component' | 'contract') {
  const dashboard = buildDashboard({
    defaultTable: 'data',
    data: { data: { rows: ROWS, key: 'id', columns: { id: { type: 'string' }, units: { type: 'number' }, price: { type: 'number' } } } },
    actors: { v: { actor: 'user' } },
    encodings: [{ viewId: 'v', chartKind: chart.kind, channels: Object.keys(chart.encodings), initial: chart.encodings }],
  } as never);
  const session = dashboard.createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  const emitted: ChartEmission[] = [];
  const onEmit = (e: ChartEmission): void => { emitted.push(e); };
  const el = document.createElement('div');
  document.body.append(el);
  let view: { rerender(ui: JSX.Element): void; unmount(): void } | undefined;
  const renderer = chart.renderer();
  const live = mount === 'contract' ? renderer.mount(el, { viewId: 'v', protocolVersion: RENDERER_PROTOCOL_VERSION, callbacks: { emit: onEmit, hover() {}, navigate() {}, reencodeRequest() {} } }) : undefined;
  /** Draw what the session holds now (or the given selection — a host that did not land the act). */
  const draw = (selection: RenderSelection = selectionForView(store.getState().selections, 'v')): SVGSVGElement => {
    if (live !== undefined) live.update({ rows: chart.rows, encodings: chart.encodings, selection, hover: null, theme: {}, size: { width: WIDTH, height: HEIGHT } });
    else if (view === undefined) view = render(chart.component(selection, onEmit), { container: el });
    else view.rerender(chart.component(selection, onEmit));
    return el.querySelector('svg')!;
  };
  const close = async (): Promise<void> => { live?.unmount(); view?.unmount(); el.remove(); store.dispose(); await dashboard.close(); };
  return { session, store, draw, emitted, close };
}

const held = (svg: SVGSVGElement): Element | null => svg.querySelector('.vzf-brush[data-brush="in-force"]');
const edgesOf = (band: Element): [number, number] => {
  const x = Number(band.getAttribute('x'));
  return [x, x + Number(band.getAttribute('width'))];
};
const agent = { requestedBy: 'agent', computedBy: 'agent', intent: 'the middle' } as const;

describe.each(CHARTS.flatMap((chart) => (['component', 'contract'] as const).map((mount) => ({ chart, mount, name: `${chart.kind} (${mount})` }))))('the band is the range in force: $name', ({ chart, mount }) => {
  it('draws a range set from outside the chart, its edges where the marks for its bounds stand', async () => {
    const m = await mounted(chart, mount);
    try {
      expect(held(m.draw())).toBeNull();
      const done = await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: [20, 40], cause: agent } as never, { as: 'agent' } as never);
      expect((done as { ok: boolean }).ok).toBe(true);
      await m.store.refresh();
      const svg = m.draw();
      const [lo, hi] = edgesOf(held(svg)!);
      expect(lo).toBeCloseTo(chart.markAt(svg, 20));
      expect(hi).toBeCloseTo(chart.markAt(svg, 40));
    } finally { await m.close(); }
  });

  it('draws a drag while it lasts, then what the record holds; a step back removes it, a step forward draws it again, a clear removes it', async () => {
    const m = await mounted(chart, mount);
    try {
      // a step to go back to: a range, then its clear — the record holds nothing for this view before the drag
      await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: [20, 30], cause: agent } as never, { as: 'agent' } as never);
      await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: null, cause: agent } as never, { as: 'agent' } as never);
      await m.store.refresh();
      let svg = m.draw();
      expect(held(svg)).toBeNull();
      const [from, to] = [chart.markAt(svg, 10) + 1, chart.markAt(svg, 30) + 1];
      fireEvent.pointerDown(svg, { clientX: from, clientY: 100, pointerId: 1 });
      fireEvent.pointerMove(svg, { clientX: to, clientY: 100, pointerId: 1 });
      expect(svg.querySelector('.vzf-brush:not([data-brush])')).not.toBeNull(); // the preview
      fireEvent.pointerUp(svg, { clientX: to, clientY: 100, pointerId: 1 });
      expect(m.emitted).toHaveLength(1);
      expect(svg.querySelector('.vzf-brush')).toBeNull(); // released: the record has not answered yet
      expect((await m.store.emit('v', m.emitted[0]!)).ok).toBe(true);
      svg = m.draw();
      const landed = m.emitted[0]!.rawValue as [number, number];
      const band = held(svg)!;
      // the record's range, as the chart's own completion made it (a histogram snaps to its bucket edges)
      expect(edgesOf(band)[1] - edgesOf(band)[0]).toBeGreaterThan(0);
      if (chart.kind === 'histogram') expect(landed).toEqual([10, 40]);
      // the step before the drag is the cleared selection laid down first: no band there
      await m.store.stepBack();
      expect(held(m.draw())).toBeNull();
      await m.store.stepForward();
      expect(held(m.draw())).not.toBeNull();
      await m.store.clearAll();
      expect(held(m.draw())).toBeNull();
    } finally { await m.close(); }
  });

  it('a drag the host does not land leaves the record’s band, not the drag', async () => {
    const m = await mounted(chart, mount);
    try {
      await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: [20, 30], cause: agent } as never, { as: 'agent' } as never);
      await m.store.refresh();
      const before = selectionForView(m.store.getState().selections, 'v');
      let svg = m.draw(before);
      const recorded = edgesOf(held(svg)!);
      fireEvent.pointerDown(svg, { clientX: chart.markAt(svg, 10) + 1, clientY: 100, pointerId: 1 });
      fireEvent.pointerUp(svg, { clientX: chart.markAt(svg, 40) - 1, clientY: 100, pointerId: 1 });
      expect(m.emitted).toHaveLength(1);
      // the host refused it: the record still holds 20–30
      svg = m.draw({ ...before });
      expect(edgesOf(held(svg)!)).toEqual(recorded);
    } finally { await m.close(); }
  });

  it('a range reaching past the drawn axis is cut at the plot edge and marked as going on; a range wholly outside it is said in words', async () => {
    const m = await mounted(chart, mount);
    try {
      await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: [25, 900], cause: agent } as never, { as: 'agent' } as never);
      await m.store.refresh();
      let svg = m.draw();
      const band = held(svg)!;
      expect(band.getAttribute('data-continues')).toBe('high');
      expect(svg.querySelectorAll('.vzf-brush-cut')).toHaveLength(1);
      await m.session.dispatch({ verb: 'filter', viewId: 'v', field: 'units', range: [800, 900], cause: agent } as never, { as: 'agent' } as never);
      await m.store.refresh();
      svg = m.draw();
      expect(held(svg)).toBeNull();
      expect(svg.getAttribute('aria-label')).toContain('the selected range of units, 800 – 900, lies outside the drawn axis');
    } finally { await m.close(); }
  });
});

it('a line over dates draws its own date range, placed by the date and said as its ticks say it', () => {
  const dated = [{ date: '2026-04-01', value: 1 }, { date: '2026-04-08', value: 2 }, { date: '2026-04-15', value: 3 }];
  const own = selectionForView([{ viewId: 'line', field: 'date', kind: 'interval', value: ['2026-04-08', '2026-04-15'] }], 'line');
  const { container } = render(<VizLine viewId="line" data={dated} selection={own} width={WIDTH} height={HEIGHT} onEmit={vi.fn()} />);
  const dots = [...container.querySelectorAll('circle.vzf-line-dot')].map((dot) => Number(dot.getAttribute('cx')));
  expect(edgesOf(container.querySelector('.vzf-brush[data-brush="in-force"]')!)).toEqual([dots[1], dots[2]]);
  cleanup();
  const far = selectionForView([{ viewId: 'line', field: 'date', kind: 'interval', value: ['2027-01-01', '2027-02-01'] }], 'line');
  const after = render(<VizLine viewId="line" data={dated} selection={far} width={WIDTH} height={HEIGHT} onEmit={vi.fn()} />);
  // CHANGED ON PURPOSE (a date axis says the moment the sentence says): the kept high day was said bare, because the
  // chart's formatter was handed the sentence's words and `Date.parse` happened to read them as that day
  expect(after.container.querySelector('svg')!.getAttribute('aria-label')).toContain('the selected range of date, 2027-01-01 – 2027-02-01 00:00 UTC, lies outside the drawn axis');
});

// THE CHART'S DATE FORMATTER IS HANDED THE END'S VALUE, AS RECORDED, and nothing else. What the range's words add
// to an end (the moment a date with no time is compared as) is added after the formatter's words, by the one owner
// of range words. The formatter here marks its input, so anything it was handed is seen.
describe('a line over dates with its own date formatter: the formatted day, then the moment', () => {
  const dated = [{ date: '2026-04-01', value: 1 }, { date: '2026-04-08', value: 2 }, { date: '2026-04-15', value: 3 }];
  const mount = (value: readonly [unknown, unknown]) => {
    const handed: string[] = [];
    const formatDate = (iso: string): string => { handed.push(iso); return `D(${iso})`; };
    const own = selectionForView([{ viewId: 'line', field: 'date', kind: 'interval', value } as never], 'line');
    const { container } = render(<VizLine viewId="line" data={dated} selection={own} formatDate={formatDate} width={WIDTH} height={HEIGHT} onEmit={vi.fn()} />);
    const thumbs = [...container.querySelectorAll('[role="slider"]')].map((thumb) => thumb.getAttribute('aria-valuetext')!);
    return { name: container.querySelector('svg')!.getAttribute('aria-label')!, thumbs, handed };
  };
  const OUTSIDE = '; the selected range lies outside the drawn axis';

  it.each([
    { form: 'a kept high end', value: [null, '2023-02-01'], note: 'the selected range of date, up to D(2023-02-01) 00:00 UTC, lies outside the drawn axis', thumbs: [`no lower limit${OUTSIDE}`, `D(2023-02-01) 00:00 UTC${OUTSIDE}`] },
    { form: 'two kept ends', value: ['2027-01-01', '2027-02-01'], note: 'the selected range of date, D(2027-01-01) – D(2027-02-01) 00:00 UTC, lies outside the drawn axis', thumbs: [`D(2027-01-01)${OUTSIDE}`, `D(2027-02-01) 00:00 UTC${OUTSIDE}`] },
    { form: 'a low end left out', value: [{ exclusive: '2027-01-01' }, null], note: 'the selected range of date, after D(2027-01-01) 00:00 UTC, lies outside the drawn axis', thumbs: [`after D(2027-01-01) 00:00 UTC${OUTSIDE}`, `no upper limit${OUTSIDE}`] },
  ] as const)('$form: $value', ({ value, note, thumbs }) => {
    const got = mount(value);
    expect(got.name).toContain(note);
    expect(got.thumbs).toEqual(thumbs);
    // every string the formatter met is a date as a column or the record holds it: ten characters, a day
    expect(got.handed.length).toBeGreaterThan(0);
    for (const iso of got.handed) expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('a drawn range says the same on its thumbs, and the default formatter says the day and the moment', () => {
    const drawn = mount(['2026-04-01', '2026-04-08']);
    expect(drawn.thumbs).toEqual(['D(2026-04-01)', 'D(2026-04-08) 00:00 UTC']);
    for (const iso of drawn.handed) expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    cleanup();
    const own = selectionForView([{ viewId: 'line', field: 'date', kind: 'interval', value: ['2026-04-01', '2026-04-08'] } as never], 'line');
    const plain = render(<VizLine viewId="line" data={dated} selection={own} width={WIDTH} height={HEIGHT} onEmit={vi.fn()} />);
    expect([...plain.container.querySelectorAll('[role="slider"]')].map((thumb) => thumb.getAttribute('aria-valuetext'))).toEqual(['2026-04-01', '2026-04-08 00:00 UTC']);
  });
});

it('a line over a band holds a match, not a range: its outlined slots are its reading and no band is kept after a drag', () => {
  const band = [{ category: 'Formal', value: 4 }, { category: 'Casual', value: 2 }, { category: 'Sport', value: 3 }];
  const onEmit = vi.fn();
  const { container } = render(<VizLine viewId="line" data={band} width={WIDTH} height={HEIGHT} selection={selectionForView([], 'line')} onEmit={onEmit} />);
  const svg = container.querySelector('svg')!;
  fireEvent.pointerDown(svg, { clientX: 60, pointerId: 1 });
  fireEvent.pointerMove(svg, { clientX: 380, pointerId: 1 });
  expect(svg.querySelector('.vzf-brush')).not.toBeNull();
  fireEvent.pointerUp(svg, { clientX: 380, pointerId: 1 });
  expect(onEmit.mock.calls[0]![0].encoding.kind).toBe('match');
  expect(svg.querySelector('.vzf-brush')).toBeNull();
});

// CHANGED ON PURPOSE (a stored range says its reading): four of these ranges are ones no act door admits, and the one
// owner of range words now says how each is compared, so the chart's sentence carries it
describe('a bound a chart cannot place is said, never drawn', () => {
  const own = (field: string, value: readonly [unknown, unknown]) => selectionForView([{ viewId: 'v', field, kind: 'interval', value } as never], 'v');
  const said = (container: HTMLElement): string => container.querySelector('svg')!.getAttribute('aria-label')!;
  it.each([
    { name: 'a histogram handed a boolean bound', chart: (s: RenderSelection) => <VizHistogram viewId="v" field="units" data={BINS} selection={s} width={WIDTH} height={HEIGHT} />, bounds: [true, 30], want: 'the selected range of units, true – 30, cannot be placed on this axis' },
    { name: 'a line over numbers handed a date', chart: (s: RenderSelection) => <VizLine viewId="v" dateField="units" data={ROWS.map((r) => ({ at: r.units, value: r.price }))} selection={s} width={WIDTH} height={HEIGHT} />, bounds: ['2026-01-01', 30], want: 'the selected range of units, 2026-01-01 – 30 (keeps no row: the ends are of two kinds), cannot be placed on this axis' },
    { name: 'a line over dates handed a number', chart: (s: RenderSelection) => <VizLine viewId="v" dateField="units" data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-08', value: 2 }]} selection={s} width={WIDTH} height={HEIGHT} />, bounds: [3, '2026-04-08'], want: 'the selected range of units, 3 – 2026-04-08 (keeps no row: the ends are of two kinds), cannot be placed on this axis' },
    // a date that is no time: said as recorded, never handed to the caller's date formatter (which here throws on one)
    { name: 'a line over dates handed a date that is no time, with a strict date formatter', chart: (s: RenderSelection) => <VizLine viewId="v" dateField="units" onEmit={() => {}} formatDate={(iso) => new Date(iso).toISOString().slice(0, 10)} data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-08', value: 2 }]} selection={s} width={WIDTH} height={HEIGHT} />, bounds: ['2026-13-45', '2026-04-08'], want: 'the selected range of units, 2026-13-45 – 2026-04-08 (compared as text; keeps no row: the low end is above the high end), cannot be placed on this axis' },
    { name: 'a histogram over dates handed a date that is no time', chart: (s: RenderSelection) => <VizHistogram viewId="v" field="units" onEmit={() => {}} data={[{ x0: '2026-04-01', x1: '2026-04-08', count: 1 }]} selection={s} width={WIDTH} height={HEIGHT} />, bounds: ['not a day', '2026-04-08'], want: 'the selected range of units, not a day – 2026-04-08 (compared as text; keeps no row: the low end is above the high end), cannot be placed on this axis' },
  ])('$name', ({ chart, bounds, want }) => {
    const { container } = render(chart(own('units', bounds as unknown as readonly [unknown, unknown])));
    expect(container.querySelector('.vzf-brush')).toBeNull();
    expect(said(container)).toContain(want);
    // nothing in force that the keys could hold: the brush offers to start a range
    const start = container.querySelector('.vzf-brush-start');
    if (start !== null) expect(container.querySelectorAll('[role="slider"]')).toHaveLength(0);
  });
});

describe('a bound that is not a finite number is said as one that cannot be placed, on every chart, in the same words', () => {
  const own = (value: readonly [unknown, unknown]) => selectionForView([{ viewId: 'v', field: 'units', kind: 'interval', value } as never], 'v');
  // NaN, Infinity and -Infinity, on each end: one finite check (`finiteBound`) refuses all six on all three charts
  const cases = [NaN, Infinity, -Infinity].flatMap((bad) => [[bad, 20], [20, bad]] as const);
  it.each(CHARTS.flatMap((chart) => cases.map((bounds) => ({ chart, bounds, name: `${chart.kind}: [${bounds[0]}, ${bounds[1]}]` }))))('$name', ({ chart, bounds }) => {
    const { container } = render(chart.component(own(bounds), vi.fn()));
    const svg = container.querySelector('svg')!;
    // nothing drawn for it, and no thumb holds it: the keys offer to start a range instead
    expect(svg.querySelector('.vzf-brush[data-brush="in-force"]')).toBeNull();
    expect(svg.querySelectorAll('[role="slider"]')).toHaveLength(0);
    expect(svg.querySelector('.vzf-brush-start')).not.toBeNull();
    // no drawn or spoken attribute carries the number: only the accessible name's sentence names the bound, as recorded
    const attributes = [...container.querySelectorAll('*')].flatMap((element) => [...element.attributes].filter((attribute) => !(element === svg && attribute.name === 'aria-label')).map((attribute) => attribute.value));
    expect(attributes.filter((value) => /NaN|Infinity/.test(value))).toEqual([]);
    expect(svg.getAttribute('aria-label')).toContain(`the selected range of units, ${bounds[0]} – ${bounds[1]}, cannot be placed on this axis`);
    // a histogram outlines no bin for it
    expect(svg.querySelectorAll('.vzf-histbar.vzf-selected')).toHaveLength(0);
  });
});

describe('a date histogram says a bound recorded as an epoch number as a date, in its axis’s own day format', () => {
  // the histogram takes no date formatter of its own: its ticks say a day (`edgeLabel`), and a bound is said in those words
  const MONTHS = [{ x0: '2024-01-01', x1: '2024-02-01', count: 1 }, { x0: '2024-02-01', x1: '2024-03-01', count: 2 }];
  const own = (value: readonly [unknown, unknown]) => selectionForView([{ viewId: 'v', field: 'units', kind: 'interval', value } as never], 'v');
  const thumbs = (container: HTMLElement): string[] => [...container.querySelectorAll('[role="slider"]')].map((thumb) => thumb.getAttribute('aria-valuetext')!);
  it('an epoch at a midnight is said as its day, beside an ISO bound said as its day', () => {
    const { container } = render(<VizHistogram viewId="v" field="units" data={MONTHS} selection={own([Date.parse('2024-01-01'), '2024-02-01'])} onEmit={vi.fn()} width={WIDTH} height={HEIGHT} />);
    expect(thumbs(container)).toEqual(['2024-01-01', '2024-02-01']);
  });
  it('an epoch inside a day is said in full, so two bounds of one day never read alike', () => {
    const { container } = render(<VizHistogram viewId="v" field="units" data={MONTHS} selection={own([Date.parse('2024-01-01T12:00:00.000Z'), '2024-02-01'])} onEmit={vi.fn()} width={WIDTH} height={HEIGHT} />);
    expect(thumbs(container)).toEqual(['2024-01-01T12:00:00.000Z', '2024-02-01']);
  });
  it('a range of epochs wholly past the axis is said in days in the accessible name', () => {
    const { container } = render(<VizHistogram viewId="v" field="units" data={MONTHS} selection={own([Date.parse('2025-01-01'), Date.parse('2025-02-01')])} onEmit={vi.fn()} width={WIDTH} height={HEIGHT} />);
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('the selected range of units, 2025-01-01 – 2025-02-01, lies outside the drawn axis');
    expect(thumbs(container)).toEqual(['2025-01-01; the selected range lies outside the drawn axis', '2025-02-01; the selected range lies outside the drawn axis']);
  });
  it('a histogram over numbers still says a number as its ticks do', () => {
    const { container } = render(<VizHistogram viewId="v" field="units" data={BINS} selection={own([10, 30])} onEmit={vi.fn()} width={WIDTH} height={HEIGHT} />);
    expect(thumbs(container)).toEqual(['10', '30']);
  });
});

describe('a range on a column no axis here draws is said by that column’s declared title, as an axis would name it', () => {
  const own = selectionForView([{ viewId: 'v', field: 'weight', kind: 'interval', value: [1, 2] } as never], 'v');
  const labels = [{ field: 'weight', label: 'Weight', unit: 'kg' }];
  it.each([
    { name: 'a histogram', chart: () => <VizHistogram viewId="v" field="units" data={BINS} selection={own} fieldLabels={labels} width={WIDTH} height={HEIGHT} /> },
    { name: 'a line', chart: () => <VizLine viewId="v" dateField="units" data={ROWS.map((r) => ({ at: r.units, value: r.price }))} selection={own} fieldLabels={labels} width={WIDTH} height={HEIGHT} /> },
    { name: 'a scatter', chart: () => <VizScatter viewId="v" xField="units" yField="price" data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price, row: r }))} selection={own} fieldLabels={labels} width={WIDTH} height={HEIGHT} /> },
  ])('$name', ({ chart }) => {
    const { container } = render(chart());
    expect(container.querySelector('.vzf-brush')).toBeNull();
    expect(container.querySelector('svg')!.getAttribute('aria-label')).toContain('the selected range is on Weight (kg), which no axis here draws');
  });
});

describe('a scatter draws its own range on the axis that draws its field, or a box for a cell', () => {
  const scatter = (selection: RenderSelection) => render(<VizScatter viewId="v" xField="units" yField="price" data={ROWS.map((r) => ({ id: r.id, x: r.units, y: r.price, row: r }))} selection={selection} width={WIDTH} height={HEIGHT} />);
  const dot = (svg: Element, id: string): { x: number; y: number } => {
    const circle = [...svg.querySelectorAll('circle.vzf-dot')].find((c) => c.querySelector('title')!.textContent!.startsWith(id))!;
    return { x: Number(circle.getAttribute('cx')), y: Number(circle.getAttribute('cy')) };
  };
  it('an interval on y is a band along y', () => {
    const { container } = scatter(selectionForView([{ viewId: 'v', field: 'price', kind: 'interval', value: [2, 8] } as never], 'v'));
    const band = container.querySelector('.vzf-brush[data-brush="in-force"]')!;
    const [low, high] = [dot(container, 'c'), dot(container, 'b')];
    expect(Number(band.getAttribute('y'))).toBeCloseTo(high.y);
    expect(Number(band.getAttribute('y')) + Number(band.getAttribute('height'))).toBeCloseTo(low.y);
  });
  it('a cell on its two fields is a box whose edges stand where the dots for its bounds stand', () => {
    const { container } = scatter(selectionForView([{ viewId: 'v', field: 'units × price', fields: ['units', 'price'], kind: 'cell', value: [[20, 30], [2, 8]] } as never], 'v'));
    const box = container.querySelector('rect.vzf-brush[data-brush="in-force"]')!;
    const [b, c] = [dot(container, 'b'), dot(container, 'c')];
    expect(Number(box.getAttribute('x'))).toBeCloseTo(b.x);
    expect(Number(box.getAttribute('x')) + Number(box.getAttribute('width'))).toBeCloseTo(c.x);
    expect(Number(box.getAttribute('y'))).toBeCloseTo(b.y);
    expect(Number(box.getAttribute('y')) + Number(box.getAttribute('height'))).toBeCloseTo(c.y);
  });
});
