// @vitest-environment jsdom
/**
 * THE HIGHLIGHTED PART, THE REAL WAY: a declared dashboard, a real `highlight`
 * link from one view to two others, the reader's own gesture, the host's
 * recount, and the renderers. Nothing here is a hand-built selection.
 *
 *   buildDashboard → session → store (`createSessionView`) → `selectionForView`
 *   with the link graph → `brightPredicate` → the host's recount (group counts
 *   for the bars, `recountBins` over the FIXED edges for the bins) → the row
 *   field named by `highlightCountField` → `barRenderer` / `histogramRenderer`.
 *
 * Six rows. The picker selects the cohort `picked` (r1 and r5):
 *
 * | view      | marks                          | totals  | highlighted                                   |
 * |-----------|--------------------------------|---------|-----------------------------------------------|
 * | bars      | East, West, North              | 3, 2, 1 | 1, 1, 0                                       |
 * | histogram | edges 0, 2, 4, 6               | 2, 2, 2 | 1, 0, 1 (r5 sits ON the last edge, 6: counted) |
 *
 * | case                                         | after                                                                   |
 * |----------------------------------------------|-------------------------------------------------------------------------|
 * | no selection in the picker                   | the host leaves the field off every row: ordinary charts                |
 * | the picker selects `picked`                  | `1 of 3`, `1 of 2`, `0 of 1`; bins `1 of 2`, `0 of 2`, `1 of 2`         |
 * | the reader then brushes bins 0–4 of the histogram | the bins are outlined AND keep their highlighted parts; the words stay true. The bars, which that brush FILTERS, say `1 of 3`, `0 of 1`, `0` (r6, at 4, is the third bin's) |
 * | the picker's selection is cleared            | the field leaves the rows: the markup of the start, to the byte        |
 * | rows declared with column types, or untyped  | the same result                                                         |
 * | a value on an inner edge (r3 at 2, r6 at 4)  | counted in the bin it opens, in the total and in the part alike         |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { buildDashboard } from 'vizfootprint/agent';
import { equalWidthBins, recountBins } from 'vizfootprint/data';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { barRenderer, histogramRenderer } from './renderers.js';
import { brightPredicate, keepPredicate, selectionForView } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type MountedRenderer, type RenderRow, type RenderSelection, type Renderer, type RendererCallbacks } from './types.js';

polyfillPointerEvent();

afterEach(() => {
  document.body.replaceChildren();
});

const ROWS: readonly RenderRow[] = [
  { id: 'r1', region: 'East', t: 0, cohort: 'picked' },
  { id: 'r2', region: 'East', t: 1, cohort: 'rest' },
  { id: 'r3', region: 'East', t: 2, cohort: 'rest' },
  { id: 'r4', region: 'West', t: 3, cohort: 'rest' },
  { id: 'r5', region: 'West', t: 6, cohort: 'picked' },
  { id: 'r6', region: 'North', t: 4, cohort: 'rest' },
];
const REGIONS = ['East', 'West', 'North'];
const SIZE = { width: 480, height: 340 };

/** A highlight reaches this view from another: the one thing a host asks before it sends the field. */
const highlighted = (selection: RenderSelection): boolean => [...selection.clauses].some(([from, clause]) => from !== selection.selfClauseId && clause.response === 'highlight');

async function dashboard(typed: boolean, highlightColor?: string) {
  const columns = { id: { type: 'string', role: 'identifier' }, region: { type: 'string', role: 'dimension' }, t: { type: 'number', role: 'measure' }, cohort: { type: 'string', role: 'dimension' } };
  const session = buildDashboard({
    meta: { title: 'the highlighted part' },
    data: { data: { rows: ROWS as Record<string, unknown>[], ...(typed ? { columns } : {}) } },
    defaultTable: 'data',
    actors: { picker: { actor: 'user', label: 'Cohort' }, bars: { actor: 'user', label: 'Rows by region' }, hist: { actor: 'user', label: 'Rows by t' } },
    encodings: [
      { viewId: 'picker', chartKind: 'bar', channels: ['category'], initial: { category: 'cohort' } },
      { viewId: 'bars', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
      { viewId: 'hist', chartKind: 'histogram', channels: ['x'], initial: { x: 't' } },
    ],
    links: [
      { source: 'picker', kind: 'point', target: 'bars', response: 'highlight' },
      { source: 'picker', kind: 'point', target: 'hist', response: 'highlight' },
    ],
  } as never).createSession({ as: 'user' });
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();

  // every gesture goes where a host sends it: the store's `emit`, which lands ONE act in the session
  const acts: Promise<unknown>[] = [];
  const mount = (renderer: Renderer, viewId: string): { el: HTMLElement; mounted: MountedRenderer } => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const emit: RendererCallbacks['emit'] = (emission) => void acts.push(store.emit(viewId, emission));
    return { el, mounted: renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId, callbacks: { emit, hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() } }) };
  };
  const picker = mount(barRenderer(), 'picker');
  const bars = mount(barRenderer({ highlightCountField: 'bright' }), 'bars');
  const hist = mount(histogramRenderer({ highlightCountField: 'bright', highlightColor }), 'hist');
  // the edges are fixed ONCE, over every row: a highlight never moves them
  const edges = equalWidthBins(ROWS.map((r) => r.t as number), { buckets: 3 });

  /** THE HOST'S SIDE: the selection each view sees, the recount, and the field — sent only while a highlight is live. */
  const paint = async (): Promise<void> => {
    for (const act of await Promise.all(acts.splice(0))) expect(act).toMatchObject({ ok: true });
    await store.refresh();
    const st = store.getState();
    const at = (viewId: string): RenderSelection => selectionForView(st.selections, viewId, 'intersect', st.links, st.cleared);
    picker.mounted.update({ rows: ['picked', 'rest'].map((cohort) => ({ cohort, count: ROWS.filter((r) => r.cohort === cohort).length })), encodings: { category: 'cohort' }, selection: at('picker'), hover: null, theme: {}, size: SIZE });
    const barsSelection = at('bars');
    // the TOTAL is every row a filter kept; the PART is those of them the highlight reaches
    const barsKept = ROWS.filter(keepPredicate(barsSelection));
    const barsBright = barsKept.filter(brightPredicate(barsSelection));
    bars.mounted.update({
      rows: REGIONS.map((region) => ({ region, count: barsKept.filter((r) => r.region === region).length, ...(highlighted(barsSelection) ? { bright: barsBright.filter((r) => r.region === region).length } : {}) })),
      encodings: { category: 'region' },
      selection: barsSelection,
      hover: null,
      theme: {},
      size: SIZE,
    });
    const histSelection = at('hist');
    const histKept = ROWS.filter(keepPredicate(histSelection));
    const totals = recountBins(edges, histKept.map((r) => r.t as number));
    const parts = recountBins(edges, histKept.filter(brightPredicate(histSelection)).map((r) => r.t as number));
    hist.mounted.update({
      rows: totals.bins.map((bin, i) => ({ ...bin, ...(highlighted(histSelection) ? { bright: parts.bins[i]!.count } : {}) })),
      encodings: { x: 't' },
      selection: histSelection,
      hover: null,
      theme: {},
      size: SIZE,
    });
  };
  /** The reader clicks a bar of the picker (a second click on the selected bar clears it). */
  const pick = (cohort: string): void => {
    fireEvent.click([...picker.el.querySelectorAll('.vzf-barrect')].find((b) => b.getAttribute('aria-label')!.startsWith(`select ${cohort} `))!);
  };
  return { store, bars, hist, paint, pick, edges, acts };
}

const labels = (el: HTMLElement): (string | null)[] => [...el.querySelectorAll('.vzf-barval')].map((t) => t.textContent);
const names = (el: HTMLElement, target: string): (string | null)[] => [...el.querySelectorAll(target)].map((b) => b.getAttribute('aria-label'));
const heights = (el: HTMLElement, selector: string): number[] => [...el.querySelectorAll(selector)].map((r) => Number(r.getAttribute('height')));

describe.each([
  ['untyped inline rows', false],
  ['rows with declared column types', true],
] as const)('a highlight link, end to end — %s', (_name, typed) => {
  it('no selection → ordinary charts; a selection → the parts; the reader’s own brush on top; clear → the first markup again', async () => {
    const { bars, hist, paint, pick, edges, store, acts } = await dashboard(typed);
    expect(edges.bins).toEqual([{ x0: 0, x1: 2, count: 2 }, { x0: 2, x1: 4, count: 2 }, { x0: 4, x1: 6, count: 2 }]);
    expect(bars.mounted.hello.capabilities.canHighlight).toBe(true);
    expect(hist.mounted.hello.capabilities.canHighlight).toBe(true);

    // 1 · nothing is selected: the host sends no field, and both charts are ordinary
    await paint();
    const first = { bars: bars.el.innerHTML, hist: hist.el.innerHTML };
    expect(bars.el.querySelectorAll('[class^="vzf-share"]')).toHaveLength(0);
    expect(hist.el.querySelectorAll('[class^="vzf-share"]')).toHaveLength(0);
    expect(labels(bars.el)).toEqual(['3', '2', '1']);
    expect(labels(hist.el)).toEqual(['2', '2', '2']);
    expect(names(hist.el, '.vzf-hist-hit')).toEqual(['t 0–2 (2 rows)', 't 2–4 (2 rows)', 't 4–6 (2 rows)']);

    // 2 · the picker selects a cohort: the link carries it to both views as a highlight
    await paint(); // the picker is drawn
    pick('picked');
    await paint();
    expect(store.getState().selections.map((s) => [s.viewId, s.field, s.value])).toEqual([['picker', 'cohort', 'picked']]);
    expect(labels(bars.el)).toEqual(['1 of 3', '1 of 2', '0 of 1']);
    expect(names(bars.el, '.vzf-barrect')).toEqual(['select East (1 of 3 highlighted)', 'select West (1 of 2 highlighted)', 'select North (0 of 1 highlighted)']);
    expect(labels(hist.el)).toEqual(['1 of 2', '0 of 2', '1 of 2']);
    expect(names(hist.el, '.vzf-hist-hit')).toEqual(['t 0–2 (1 of 2 rows highlighted)', 't 2–4 (0 of 2 rows highlighted)', 't 4–6 (1 of 2 rows highlighted)']);
    // the picture: every total is there, muted; a solid part stands where there is one, on the totals' scale
    const unit = heights(bars.el, '.vzf-barrect')[2]!; // North's total is 1
    expect(heights(bars.el, '.vzf-barrect')).toEqual([3 * unit, 2 * unit, unit].map((h) => expect.closeTo(h, 9)));
    expect(heights(bars.el, '.vzf-share-context')).toEqual(heights(bars.el, '.vzf-barrect'));
    expect(heights(bars.el, '.vzf-share-part')).toEqual([expect.closeTo(unit, 9), expect.closeTo(unit, 9)]); // East and West; North has none
    expect(heights(hist.el, '.vzf-share-context')).toEqual(heights(hist.el, '.vzf-histbar'));
    expect(heights(hist.el, '.vzf-share-part')).toEqual([heights(hist.el, '.vzf-histbar')[0]! / 2, heights(hist.el, '.vzf-histbar')[2]! / 2]);
    expect(bars.el.querySelectorAll('.vzf-share-unknown')).toHaveLength(0);
    expect(bars.el.querySelector('svg.vzf-chart')!.getAttribute('aria-label')).toBe('count by region');
    // a highlight dims nothing here and presses nothing: no mark carries a state of its own yet
    expect([...hist.el.querySelectorAll('.vzf-hist-hit')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);

    // 3 · the reader brushes bins 0–4 of the histogram ITSELF: outlined, and still 1 of 2 highlighted
    const svg = hist.el.querySelector('svg.vzf-chart')!;
    const hits = hist.el.querySelectorAll('.vzf-hist-hit');
    const centre = (i: number): number => 30 + ((2 * i + 1) / 6) * (SIZE.width - 60); // bin i of three, across the plot
    fireEvent.pointerDown(hits[0]!, { clientX: centre(0), pointerId: 1 });
    fireEvent.pointerMove(svg, { clientX: centre(1), pointerId: 1 });
    fireEvent.pointerUp(svg, { clientX: centre(1), pointerId: 1 });
    await paint();
    expect(store.getState().selections.map((s) => [s.viewId, s.field, s.kind, s.value])).toEqual([['picker', 'cohort', 'point', 'picked'], ['hist', 't', 'interval', [0, { exclusive: 4 }]]]);
    // outlined, but not pressed: a press on either bin lands that bin alone
    expect([...hist.el.querySelectorAll('.vzf-hist-hit')].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);
    expect([...hist.el.querySelectorAll('.vzf-histbar')].map((b) => b.getAttribute('class'))).toEqual(['vzf-histbar vzf-selected', 'vzf-histbar vzf-selected', 'vzf-histbar']);
    expect(names(hist.el, '.vzf-hist-hit')).toEqual(['t 0–2 (1 of 2 rows highlighted)', 't 2–4 (0 of 2 rows highlighted)', 't 4–6 (1 of 2 rows highlighted)']);
    expect(labels(hist.el)).toEqual(['1 of 2', '0 of 2', '1 of 2']);
    // that brush reaches the bars as an ordinary FILTER (no link names the pair): r5, at 6, is dropped, so
    // West's total falls to 1 and its highlighted part to 0 — a filter and a highlight read together. r6, at 4,
    // is dropped too: 4 opens the third bin, which counts it, so a brush over the first two leaves it out
    expect(labels(bars.el)).toEqual(['1 of 3', '0 of 1', '0']);
    expect(names(bars.el, '.vzf-barrect')).toEqual(['select East (1 of 3 highlighted)', 'select West (0 of 1 highlighted)', 'select North (0)']);
    expect(heights(bars.el, '.vzf-share-part')).toHaveLength(1);

    // 4 · both selections are cleared: the host leaves the field off again, and the first markup returns
    // two gestures, one after the other: an act lands only where it read, so the second waits for the first
    acts.push(store.clear('hist'));
    await paint();
    pick('picked');
    await paint();
    expect(store.getState().selections).toEqual([]);
    expect(bars.el.innerHTML).toBe(first.bars);
    expect(hist.el.innerHTML).toBe(first.hist);
  });

  it('a linked selection uses the host highlight colour and clearing restores the ordinary bins', async () => {
    const { hist, paint, pick } = await dashboard(typed, '#c35116');
    await paint();
    const before = hist.el.innerHTML;
    pick('picked');
    await paint();
    expect([...hist.el.querySelectorAll('.vzf-share-part')].map(part => part.getAttribute('fill')))
      .toEqual(['#c35116', '#c35116']);
    expect(labels(hist.el)).toEqual(['1 of 2', '0 of 2', '1 of 2']);
    expect(names(hist.el, '.vzf-hist-hit')).toEqual([
      't 0–2 (1 of 2 rows highlighted)', 't 2–4 (0 of 2 rows highlighted)', 't 4–6 (1 of 2 rows highlighted)',
    ]);
    pick('picked');
    await paint();
    expect(hist.el.innerHTML).toBe(before);
  });

  it('a bar the reader selects while the highlight is live is pressed and still counts its highlighted part', async () => {
    const { bars, paint, pick } = await dashboard(typed);
    await paint();
    pick('picked');
    await paint();
    fireEvent.click(bars.el.querySelectorAll('.vzf-barrect')[2]!);
    await paint();
    const north = bars.el.querySelectorAll('.vzf-barrect')[2]!;
    expect(north.getAttribute('aria-pressed')).toBe('true');
    expect(north.getAttribute('class')).toBe('vzf-barrect vzf-selected');
    expect(north.getAttribute('aria-label')).toBe('select North (0 of 1 highlighted)');
    expect(labels(bars.el)).toEqual(['1 of 3', '1 of 2', '0 of 1']);
  });
});
