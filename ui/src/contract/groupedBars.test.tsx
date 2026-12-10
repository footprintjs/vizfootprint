// @vitest-environment jsdom
/**
 * GROUPED BARS: a bar bound on `group` places each category's bars side by
 * side within its band, one sub-slot per group (Vega-Lite `xOffset`,
 * Observable Plot `fx` within a band, ggplot2 `position_dodge`).
 *
 * | case                                              | before                                                      | after                                                                 |
 * |---------------------------------------------------|-------------------------------------------------------------|-----------------------------------------------------------------------|
 * | a bar with no `group` (plain view, frame layer)   | one bar per category                                        | byte-identical (the 71 fingerprints in layers/markup.test.tsx)        |
 * | `group` bound, plain renderer and frame layer     | `group` ignored: a band per row, each drawn with the first row's count | one band per category, one sub-slot per group, side by side    |
 * | a category with no row for a group                | (no groups)                                                 | its sub-slot stays empty; the other bars keep their places            |
 * | group order across categories                     | (no groups)                                                 | sorted (numbers, dates, text), the same sub-slot in every band        |
 * | group order across filters and layers             | (no groups)                                                 | the frame's one order (`domain.groups`): a group keeps hue and slot   |
 * | rows reversed                                     | (no groups)                                                 | the same order, hues and slots                                        |
 * | `1` and `"1"` in the group column                 | (no groups)                                                 | refused in words naming both values and their types                   |
 * | two rows for one category and group               | (no groups)                                                 | the first drawn (as an ungrouped bar shows a repeated category), the rest said |
 * | colour                                            | the brand for every bar                                     | one palette hue per group, or the host's `colorOf(group)`            |
 * | words                                             | `select East (12)`                                          | `East, 2024: 12 — selects East`; the chart's name lists the groups    |
 * | key, standing alone                               | none                                                        | a key in the chart's own box, swatch + name per group                 |
 * | key, on a frame                                   | none                                                        | the frame's key beside the plot (`seriesKey`)                         |
 * | describe                                          | `5 bars`                                                    | `5 bars, grouped by year: 2023 and 2024`                              |
 * | more than MAX_GROUPS groups                       | (no groups)                                                 | refused in words with the count, nothing drawn, nothing truncated     |
 * | rows with no group value                          | (no groups)                                                 | not drawn, counted and said in the warning list                       |
 * | a press on a grouped bar                          | point clause on the category                                | the same point clause on the category: a point carries one field      |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildDashboard, frameDomains, type ResolvedChannel } from 'vizfootprint/def';
import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';
import { createSessionView, sessionSource } from '../adapter/sessionView.js';
import { VizBar } from '../charts/VizBar.js';
import { GROUP_INKS, MAX_GROUPS } from '../charts/groups/groups.js';
import { barLayer } from './layers/bar.js';
import { barRenderer, emptySelection, layeredRenderer, RENDERER_PROTOCOL_VERSION, type RenderLayer, type RenderRow, type RenderState, type RendererCallbacks } from './index.js';

const ROWS: readonly RenderRow[] = [
  { region: 'East', year: '2023', count: 5 },
  { region: 'East', year: '2024', count: 12 },
  { region: 'West', year: '2024', count: 7 },
  { region: 'North', year: '2024', count: 4 },
  { region: 'North', year: '2023', count: 3 },
];
const GROUPED = { category: 'region', y: 'count', group: 'year' };

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
polyfillPointerEvent();
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

/** A plain bar view, through its renderer. */
function plain(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>> = GROUPED, options: Parameters<typeof barRenderer>[0] = {}) {
  const el = document.createElement('div');
  document.body.append(el);
  const voice = callbacks();
  const mounted = barRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: voice });
  mounted.update({ rows, encodings, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 } } satisfies RenderState);
  cleanups.push(() => mounted.unmount());
  return { el, voice };
}

/** A bar layer on a frame, through the layered renderer. */
function framed(rows: readonly RenderRow[], encodings: Readonly<Record<string, string>> = GROUPED) {
  const el = document.createElement('div');
  document.body.append(el);
  const bundle = callbacks();
  const mounted = layeredRenderer({ layers: { b: { kind: 'bar' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { b: bundle } });
  const layer: RenderLayer = { layerId: 'b', table: 't', rows, encodings };
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers: [layer] } satisfies RenderState);
  cleanups.push(() => mounted.unmount());
  return { el, voice: bundle };
}

const bars = (el: Element) => [...el.querySelectorAll('rect.vzf-barrect')];
const names = (el: Element) => bars(el).map((bar) => bar.getAttribute('aria-label'));
const xOf = (bar: Element) => Number(bar.getAttribute('x'));
const widthOf = (bar: Element) => Number(bar.getAttribute('width'));
const listed = (el: Element) => [...el.querySelectorAll('ul.vzf-frame-warnings li')].map((li) => li.textContent ?? '');

describe.each([
  ['the plain renderer', plain],
  ['a frame layer', framed],
] as const)('grouped bars, through %s', (_door, draw) => {
  it('keeps a real zero when an earlier count is missing at the same place', () => {
    const { el } = draw([{ ...ROWS[0], count: null }, { ...ROWS[0], count: 0 }, ...ROWS.slice(1)]);
    expect(names(el)[0]).toBe('East, 2023: 0 — selects East');
    expect(names(el)).toHaveLength(5);
    expect(el.querySelector('svg')!.getAttribute('aria-label') + el.textContent).toContain('1 has no value to draw');
  });

  it('places each category\'s bars side by side in their band, one sub-slot per group', () => {
    const { el } = draw(ROWS);
    expect(names(el)).toEqual([
      'East, 2023: 5 — selects East',
      'East, 2024: 12 — selects East',
      'West, 2024: 7 — selects West',
      'North, 2023: 3 — selects North',
      'North, 2024: 4 — selects North',
    ]);
    const [e23, e24] = bars(el);
    // side by side, never overlapping, the same width
    expect(xOf(e23!) + widthOf(e23!)).toBeLessThan(xOf(e24!));
    expect(widthOf(e23!)).toBe(widthOf(e24!));
  });

  it('leaves the sub-slot of a group a category has no row for empty, never closes the gap', () => {
    const { el } = draw(ROWS);
    const [e23, e24, w24, n23] = bars(el);
    const band = xOf(n23!) - xOf(e23!); // two bands from East's first sub-slot to North's
    // West's 2024 bar stands in the second sub-slot of its band, as East's does: the first is the missing 2023
    expect(xOf(w24!) - xOf(e24!)).toBeCloseTo(band / 2, 6);
  });

  it('keeps the groups in one sorted order, the same sub-slot in every band', () => {
    // North's rows come 2024 first; its 2023 bar still takes the first sub-slot, as East's
    const { el } = draw(ROWS);
    const [e23, e24, , n23, n24] = bars(el);
    expect(xOf(n23!) - xOf(e23!)).toBeCloseTo(xOf(n24!) - xOf(e24!), 6);
    expect(xOf(n23!)).toBeLessThan(xOf(n24!));
  });

  it('wears one palette hue per group, the same hue for a group in every band', () => {
    const { el } = draw(ROWS);
    expect(bars(el).map((bar) => bar.getAttribute('fill'))).toEqual([GROUP_INKS[0], GROUP_INKS[1], GROUP_INKS[1], GROUP_INKS[0], GROUP_INKS[1]]);
  });

  it('refuses more groups than it can colour, in words with the count, drawing none', () => {
    const many = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => ({ region: 'East', year: String(2000 + i), count: 1 }));
    const { el } = draw(many);
    expect(bars(el)).toHaveLength(0);
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('9 groups in "year" — a bar chart draws at most 8 groups, one colour each. Bind group to a column with at most 8 values, or show at most 8 of its values: narrowing the rows does that only when the group channel is not folded or is folded over the rows (basis \'rows\'), since a fold over the table counts every value it holds.');
    // following the advice draws: eight groups are drawn, every one
    const { el: eight } = draw(many.slice(0, MAX_GROUPS));
    expect(bars(eight)).toHaveLength(MAX_GROUPS);
  });

  it.each([
    ['null', null, 'no value in "year"'],
    ['an empty string', '', 'empty text in "year"'],
    ['no cell', undefined, 'no value in "year"'],
    ['Infinity', Number.POSITIVE_INFINITY, 'a value in "year" that no group can stand for (Infinity)'],
  ])('says the rows whose group is %s in true words, and draws none of them', (_what, cell, what) => {
    const { el } = draw([...ROWS, { region: 'West', year: cell, count: 9 }, { region: 'East', year: cell, count: 2 }]);
    expect(bars(el)).toHaveLength(ROWS.length);
    expect(listed(el).filter((text) => text.endsWith(` — 2 bars have ${what} and are not drawn.`))).toHaveLength(1);
  });

  it('refuses a group value that is an object, in words, never calling it missing', () => {
    const { el } = draw([...ROWS, { region: 'West', year: { y: 2024 }, count: 9 }]);
    expect(bars(el)).toHaveLength(0);
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('"year" holds {"y":2024}, which is not a category — a group value must be text, a number, a boolean or a date.');
  });

  it('a press on a grouped bar selects its category: a point carries one field', () => {
    const { el, voice } = draw(ROWS);
    fireEvent.click(bars(el)[1]!);
    expect(voice.emit).toHaveBeenLastCalledWith({ rawValue: 'East', encoding: { kind: 'point', field: 'region' } });
  });
});

describe('grouped bars, the words', () => {
  it('names the groups in the chart\'s accessible name and draws a key in its own box, standing alone', () => {
    const { el } = plain(ROWS);
    expect(el.querySelector('svg.vzf-bar')!.getAttribute('aria-label')).toBe('count by region, grouped by year: 2023 and 2024');
    const key = el.querySelector('.vzf-group-key')!;
    expect([...key.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['2023', '2024']);
    expect([...key.querySelectorAll('rect')].map((r) => r.getAttribute('fill'))).toEqual([GROUP_INKS[0], GROUP_INKS[1]]);
  });

  it('on a frame, the frame draws the key beside the plot and the bar draws none in its box', () => {
    const { el } = framed(ROWS);
    expect(el.querySelector('.vzf-group-key')).toBeNull();
    const keys = el.querySelector('.vzf-frame-keys ul')!;
    expect([...keys.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['2023', '2024']);
  });

  it('takes the host\'s colorOf for a group where given', () => {
    const { el } = plain(ROWS, GROUPED, { colorOf: (name) => (name === '2023' ? 'red' : 'blue') });
    expect(bars(el).map((bar) => bar.getAttribute('fill'))).toEqual(['red', 'blue', 'blue', 'red', 'blue']);
  });

  it.each([
    ['grouped', ROWS, GROUPED, '5 bars, grouped by year: 2023 and 2024'],
    ['ungrouped', ROWS.slice(0, 2), { category: 'region' }, '2 bars'],
    ['with a row naming no group', [...ROWS, { region: 'East', count: 1 }], GROUPED, '5 bars, grouped by year: 2023 and 2024; 1 bar has no value in "year" and is not drawn.'],
    ['with every row naming none', [{ region: 'East', count: 1 }], GROUPED, 'no bars, grouped by year: no group drawn; 1 bar has no value in "year" and is not drawn.'],
    ['over the limit', Array.from({ length: 9 }, (_, i) => ({ region: 'East', year: i, count: 1 })), GROUPED, 'no bars drawn: 9 groups in "year" — a bar chart draws at most 8 groups, one colour each. Bind group to a column with at most 8 values, or show at most 8 of its values: narrowing the rows does that only when the group channel is not folded or is folded over the rows (basis \'rows\'), since a fold over the table counts every value it holds.'],
  ] as const)('describes the layer %s', (_case, rows, encodings, words) => {
    expect(barLayer.describe({ kind: 'bar' }, rows, encodings)).toBe(words);
  });

  it('describes its rows when handed no bindings at all', () => {
    expect(barLayer.describe({ kind: 'bar' }, ROWS)).toBe('5 bars');
  });

  it('keys no frame for an ungrouped layer, nor for one past the limit or with no group drawn', () => {
    const key = (rows: readonly RenderRow[], encodings: Readonly<Record<string, string>>) => barLayer.seriesKey!({ kind: 'bar' }, { rows, encodings, domain: {}, selection: emptySelection('v'), callbacks: callbacks() });
    expect(key(ROWS, { category: 'region' })).toBeUndefined();
    expect(key([{ region: 'East', count: 1 }], GROUPED)).toBeUndefined();
    expect(key(Array.from({ length: 9 }, (_, i) => ({ region: 'East', year: i, count: 1 })), GROUPED)).toBeUndefined();
    expect(key(ROWS, GROUPED)).toMatchObject({ names: ['2023', '2024'] });
  });
});

describe('grouped bars, the parts a bar already had', () => {
  it('draws each bar\'s highlighted part by its category and group', () => {
    const { el } = plain(ROWS.map((row) => ({ ...row, part: row.region === 'East' && row.year === '2024' ? 6 : 0 })), GROUPED, { highlightCountField: 'part' });
    expect(names(el)[1]).toBe('East, 2024: 6 of 12 highlighted — selects East');
    expect(names(el)[0]).toBe('East, 2023: 0 of 5 highlighted — selects East');
  });

  it('says a hover on one bar, and the category\'s selection on every bar of it', () => {
    const rows = ROWS.map((row, i) => ({ ...row, rowIds: [`r${String(i)}`] }));
    const el = document.createElement('div');
    document.body.append(el);
    const m = barRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
    cleanups.push(() => m.unmount());
    const selection: RenderState['selection'] = { ...emptySelection('v'), clauses: new Map([['v', { kind: 'point' as const, field: 'region', value: 'East', predicate: (row: RenderRow) => row['region'] === 'East' }]]) };
    m.update({ rows, encodings: GROUPED, selection, hover: ['r1'], theme: {}, size: { width: 480, height: 320 } });
    // the bar counts 12 rows and names one, so one of its rows is hovered: 'some', on that bar alone
    expect(bars(el).map((bar) => bar.getAttribute('data-hovered'))).toEqual([null, 'some', null, null, null]);
    // a press selected East: both its bars are pressed, the others not
    expect(bars(el).map((bar) => bar.getAttribute('aria-pressed'))).toEqual(['true', 'true', 'false', 'false', 'false']);
    expect(names(el)[1]).toMatch(/^East, 2024: 12 — selects East — .*hovered/);
  });

  it('drops value labels that do not fit their sub-slot, all or none', () => {
    const narrow = renderToStaticMarkup(<VizBar data={ROWS.map((row) => ({ category: String(row['region']), count: 1000000, group: row['year'] }))} groupField="year" width={120} />);
    expect(narrow).not.toContain('vzf-barval');
    const wide = renderToStaticMarkup(<VizBar data={ROWS.map((row) => ({ category: String(row['region']), count: Number(row['count']), group: row['year'] }))} groupField="year" width={480} />);
    expect(wide.match(/vzf-barval/g)).toHaveLength(5);
  });

  it('a drag across two bands selects their categories, as an ungrouped bar does', () => {
    const { el, voice } = plain(ROWS);
    const svg = el.querySelector('svg.vzf-bar')!;
    fireEvent.pointerDown(bars(el)[0]!);
    fireEvent.pointerMove(svg, { clientX: 400, pointerId: 1 });
    fireEvent.pointerUp(svg);
    expect(voice.emit).toHaveBeenLastCalledWith({ rawValue: { values: ['East', 'West', 'North'] }, encoding: { kind: 'match', field: 'region' } });
  });
});

describe('grouped bars, through the real path', () => {
  it.each([true, false])('a definition binding group on a bar view draws its groups (typed columns: %s)', async (typed) => {
    const rows = ROWS.map((row) => ({ ...row }));
    const session = buildDashboard({
      meta: { title: 'Sales' }, defaultTable: 'sales',
      data: { sales: { rows, ...(typed ? { columns: { region: { type: 'string' as const }, year: { type: 'string' as const }, count: { type: 'number' as const } } } : {}) } },
      actors: { v: { actor: 'user', label: 'Sales' } },
      encodings: [{ viewId: 'v', chartKind: 'bar', channels: ['category', 'y', 'group'], initial: GROUPED }],
    }).createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    cleanups.push(() => store.dispose());
    await store.refresh();
    const view = store.getState().views.find((v) => v.viewId === 'v')!;
    const answer = await session.viewQuery({ viewId: 'v' });
    if (!answer.ok) throw new Error('the session refused the view');
    const { el } = plain(answer.rows, view.encoding as Record<string, string>);
    expect(names(el)).toEqual(['East, 2023: 5 — selects East', 'East, 2024: 12 — selects East', 'West, 2024: 7 — selects West', 'North, 2023: 3 — selects North', 'North, 2024: 4 — selects North']);
  });
});

/** A plain bar view handed a frame, kept mounted so its rows can be updated. */
function updatable(frame?: Readonly<Record<string, ResolvedChannel>>) {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = barRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
  cleanups.push(() => mounted.unmount());
  const update = (rows: readonly RenderRow[]) => mounted.update({ rows, encodings: GROUPED, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, ...(frame === undefined ? {} : { frame }) } satisfies RenderState);
  return { el, update };
}

/** Each bar's name, fill and x: what a reader tells a group by. */
const drawn = (el: Element) => bars(el).map((bar) => [bar.getAttribute('aria-label'), bar.getAttribute('fill'), xOf(bar)]);
/** The frame's fold of the group channel over the whole table, as the library folds it. */
const TABLE_FRAME = frameDomains([{ layerId: 'v', chartKind: 'bar', channels: { group: { type: 'string', values: ['2023', '2024'] } } }]);

describe.each([
  ['the plain renderer', plain],
  ['a frame layer', framed],
] as const)('grouped bars tell every group apart, through %s', (_door, draw) => {
  it('refuses 1 and "1" in the group column, naming both, never drawing one bar for two rows', () => {
    const { el } = draw([{ region: 'East', year: 1, count: 5 }, { region: 'East', year: '1', count: 9 }]);
    expect(bars(el)).toHaveLength(0);
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('"year" holds 1 (a number) and "1" (text), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.');
  });

  it('draws the first of two rows for one category and group, as an ungrouped bar does, and says the second', () => {
    const { el } = draw([{ region: 'East', year: '2024', count: 5 }, { region: 'East', year: '2024', count: 9 }, { region: 'West', year: '2024', count: 2 }]);
    expect(names(el)).toEqual(['East, 2024: 5 — selects East', 'West, 2024: 2 — selects West']);
    expect(listed(el).filter((text) => text.endsWith(' — 1 bar repeats a category and group already drawn and is not drawn (the first is): East · 2024: 9.'))).toHaveLength(1);
  });

  it('gives every group the same hue and sub-slot whichever order the rows arrive in', () => {
    const { el } = draw(ROWS);
    const { el: reversed } = draw([...ROWS].reverse());
    expect(drawn(reversed).map(([, fill, x]) => [fill, x]).sort()).toEqual(drawn(el).map(([, fill, x]) => [fill, x]).sort());
    expect(bars(reversed).find((bar) => bar.getAttribute('aria-label')!.startsWith('East, 2024'))!.getAttribute('fill')).toBe(GROUP_INKS[1]);
  });
});

describe('grouped bars keep each group\'s hue and sub-slot', () => {
  it('the frame\'s fold of the group channel over the table is a list of its groups', () => {
    expect(TABLE_FRAME['group']).toMatchObject({ mode: 'shared', scale: 'categorical', domain: ['2023', '2024'] });
  });

  it('across a filter and an update: 2024 alone keeps the second hue and the second sub-slot, the first left empty', () => {
    const { el, update } = updatable(TABLE_FRAME);
    update(ROWS.slice(0, 2)); // East 2023 and East 2024
    const [, before] = drawn(el);
    update([ROWS[1]!]); // filtered to East 2024
    expect(drawn(el)).toEqual([before]);
    expect(before![1]).toBe(GROUP_INKS[1]);
    // the chart says the group it holds no row for, and still keys it
    expect(el.querySelector('svg.vzf-bar')!.getAttribute('aria-label')).toBe('count by region, grouped by year: 2023 and 2024 (no rows for 2023)');
    expect([...el.querySelectorAll('.vzf-group-key text')].map((t) => t.textContent)).toEqual(['2023', '2024']);
  });

  it('without a frame list, a filter to one group gives it the first hue: a sorted order cannot keep a place for a group it never saw', () => {
    const { el, update } = updatable();
    update([ROWS[1]!]);
    expect(drawn(el)[0]![1]).toBe(GROUP_INKS[0]);
  });

  it('across layers on one frame: a layer holding 2024 alone wears the hue the other layer gives 2024', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const mounted = layeredRenderer({ layers: { a: { kind: 'bar' }, b: { kind: 'bar' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { a: callbacks(), b: callbacks() } });
    cleanups.push(() => mounted.unmount());
    const layers: RenderLayer[] = [
      { layerId: 'a', table: 't', rows: ROWS, encodings: GROUPED },
      { layerId: 'b', table: 't', rows: [{ region: 'South', year: '2024', count: 3 }], encodings: GROUPED },
    ];
    // two band layers share one category list (else the frame refuses them); the group channel folds none here
    const frame = { category: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['East', 'West', 'North', 'South'] } } as const;
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers, frame } satisfies RenderState);
    const south = bars(el).find((bar) => bar.getAttribute('aria-label')!.startsWith('South, 2024'))!;
    expect(south.getAttribute('fill')).toBe(GROUP_INKS[1]);
    // and it stands in the second sub-slot of its band, as 2024 does in every band
    const [e23, e24] = bars(el);
    const band = (xOf(south) - xOf(e24!)) / 3; // South is the fourth band, East the first
    expect(xOf(south) - xOf(e23!)).toBeCloseTo(3 * band + (xOf(e24!) - xOf(e23!)), 6);
  });

  it('beside an ungrouped layer: only the grouped layers\' groups make the order, and the ungrouped bars keep their own ink', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const mounted = layeredRenderer({ layers: { a: { kind: 'bar' }, b: { kind: 'bar' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { a: callbacks(), b: callbacks() } });
    cleanups.push(() => mounted.unmount());
    const layers: RenderLayer[] = [
      { layerId: 'a', table: 't', rows: ROWS, encodings: GROUPED },
      // its `year` cells name a group no grouped layer holds: they must not take a place in the order
      { layerId: 'b', table: 't', rows: [{ region: 'South', year: '1999', count: 3 }], encodings: { category: 'region', y: 'count' } },
    ];
    const frame = { category: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['East', 'West', 'North', 'South'] } } as const;
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers, frame } satisfies RenderState);
    expect(bars(el).map((bar) => bar.getAttribute('fill'))).toEqual([GROUP_INKS[0], GROUP_INKS[1], GROUP_INKS[1], GROUP_INKS[0], GROUP_INKS[1], 'var(--vzf-brand)']);
    expect([...el.querySelectorAll('.vzf-frame-keys li')].map((li) => li.textContent)).toEqual(['2023', '2024']);
  });

  it('the frame\'s key lists the groups in the order the bars are drawn in', () => {
    const key = barLayer.seriesKey!({ kind: 'bar' }, { rows: [ROWS[1]!], encodings: GROUPED, domain: { groups: ['2025', '2024'] }, selection: emptySelection('v'), callbacks: callbacks() });
    expect(key).toMatchObject({ names: ['2025', '2024'] });
    expect(key!.colorOf!('2024')).toBe(GROUP_INKS[1]);
  });

  it.each([
    ['refused for alike values', [{ region: 'East', year: 1, count: 5 }, { region: 'East', year: '1', count: 9 }], 'no bars drawn: "year" holds 1 (a number) and "1" (text), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.'],
    ['with a repeated category and group', [{ region: 'East', year: '2024', count: 5 }, { region: 'East', year: '2024', count: 9 }], 'one bar, grouped by year: 2024; 1 bar repeats a category and group already drawn and is not drawn (the first is): East · 2024: 9.'],
  ] as const)('describes the layer %s', (_case, rows, words) => {
    expect(barLayer.describe({ kind: 'bar' }, rows, GROUPED)).toBe(words);
  });

  it('keys no frame for a layer refused for alike values', () => {
    expect(barLayer.seriesKey!({ kind: 'bar' }, { rows: [{ region: 'East', year: 1, count: 5 }, { region: 'East', year: '1', count: 9 }], encodings: GROUPED, domain: {}, selection: emptySelection('v'), callbacks: callbacks() })).toBeUndefined();
  });
});

/** A bar view on the layered renderer, handed a frame, kept mounted so its rows can be updated. */
function layeredUpdatable(frame: Readonly<Record<string, ResolvedChannel>>) {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = layeredRenderer({ layers: { b: { kind: 'bar' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { b: callbacks() } });
  cleanups.push(() => mounted.unmount());
  const update = (rows: readonly RenderRow[]) => mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers: [{ layerId: 'b', table: 't', rows, encodings: GROUPED }], frame } satisfies RenderState);
  return { el, update };
}

const JAN_2023 = new Date('2023-01-01T00:00:00.000Z');
const JAN_2024 = new Date('2024-01-01T00:00:00.000Z');

describe.each([
  ['number', 'number', [2023, 2024]],
  ['date', 'date', [JAN_2023, JAN_2024]],
  ['text', 'string', ['2023', '2024']],
] as const)('a %s group keeps its hue and sub-slot under a filter', (_kind, type, [first, second]) => {
  // the library's own fold of the group channel over the whole table: a list, whatever the column's type
  const frame = frameDomains([{ layerId: 'v', chartKind: 'bar', channels: { group: { type, values: [first, second] } } }]);
  const both: readonly RenderRow[] = [{ region: 'East', year: first, count: 5 }, { region: 'East', year: second, count: 12 }];

  it.each([
    ['the plain renderer', updatable],
    ['a frame layer', layeredUpdatable],
  ] as const)('through %s: filtered to its second group, that group keeps hue 2 and sub-slot 2', (_door, mount) => {
    const { el, update } = mount(frame);
    update(both);
    const [, before] = drawn(el);
    update([both[1]!]);
    expect(drawn(el)).toEqual([before]);
    expect(before![1]).toBe(GROUP_INKS[1]);
  });
});

describe('groups are frame-wide', () => {
  /** Two grouped bar layers on one frame sharing a category list. */
  function twoLayers(a: readonly RenderRow[], b: readonly RenderRow[], bEncodings: Readonly<Record<string, string>> = GROUPED) {
    const el = document.createElement('div');
    document.body.append(el);
    const mounted = layeredRenderer({ layers: { a: { kind: 'bar' }, b: { kind: 'bar' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { a: callbacks(), b: callbacks() } });
    cleanups.push(() => mounted.unmount());
    const frame = { category: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['East', 'West', 'North', 'South'] } } as const;
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 480, height: 320 }, layers: [{ layerId: 'a', table: 't', rows: a, encodings: GROUPED }, { layerId: 'b', table: 't', rows: b, encodings: bEncodings }], frame } satisfies RenderState);
    return el;
  }

  it('refuses 1 in one layer and "1" in another, in words naming the layers and both values', () => {
    const el = twoLayers([{ region: 'East', year: 1, count: 5 }], [{ region: 'South', year: '1', count: 9 }]);
    expect(bars(el)).toHaveLength(0);
    expect(el.textContent).toContain('across layers "a" and "b": "year" holds 1 (a number) and "1" (text), which print alike — a frame names each group by how it prints, so the two would read as one. Give the column one type.');
  });

  it('refuses grouped layers bound to different columns', () => {
    const el = twoLayers(ROWS, [{ region: 'South', kind: 'x', count: 9 }], { category: 'region', y: 'count', group: 'kind' });
    expect(bars(el)).toHaveLength(0);
    expect(el.textContent).toContain('layers "a" and "b" group by different columns ("year" and "kind") — one frame draws one set of groups, one colour each. Bind group to one column on every layer, or give each a frame of its own.');
  });

  it('lists each group once in the frame\'s key, under the grouped column, however many layers hand it', () => {
    const el = twoLayers(ROWS, [{ region: 'South', year: '2024', count: 3 }]);
    const keys = [...el.querySelectorAll('.vzf-frame-keys > div')];
    expect(keys.map((key) => key.querySelector('strong')!.textContent)).toEqual(['year']);
    expect([...el.querySelectorAll('.vzf-frame-keys li')].map((li) => li.textContent)).toEqual(['2023', '2024']);
  });
});
