// @vitest-environment jsdom
/**
 * OVERLAID HISTOGRAMS: a histogram bound on `group` draws each group's bins
 * over the same shared edges as an outline step, stroke and no fill
 * (Observable Plot `rectY` + `binX` with `stroke`, ggplot2 `geom_step`,
 * matplotlib `histtype='step'`).
 *
 * | case                                          | before                                                   | after                                                                      |
 * |-----------------------------------------------|----------------------------------------------------------|----------------------------------------------------------------------------|
 * | a histogram with no `group`                   | filled bars                                              | byte-identical (the 71 fingerprints in layers/markup.test.tsx)             |
 * | `group` bound, plain renderer and frame layer | `group` ignored: every row a filled bar, groups painted over each other | one outline step per group, no fill, over one column per shared bin |
 * | a group with no row for a bin                 | (no groups)                                              | its step breaks there: drawn missing, never as zero                        |
 * | colour and dash                               | the brand                                                | one palette hue AND one dash per group; past four dashes, solid, and said   |
 * | the count axis                                | the tallest bar                                          | the tallest bin of any group                                               |
 * | words                                         | `value 0–10 (4 rows)`                                    | `value 0–10 (2023: 4 rows, 2024: 6 rows)`; the chart's name lists the groups |
 * | key                                           | none                                                     | stroke + dash per group: in its own box alone, beside the plot on a frame  |
 * | more than MAX_GROUPS groups                   | (no groups)                                              | refused in words with the count, nothing drawn                             |
 * | rows with no group value                      | (no groups)                                              | not drawn, counted and said                                                |
 * | a highlighted count sent                      | the highlighted part, solid                              | not drawn on outlines, and said                                            |
 * | a press or a drag                             | the bin's interval                                       | the same interval on the binned column                                     |
 * | groups whose bin edges differ (0–10 and 5–15) | (no groups)                                              | refused in words naming the groups and edges; never overlapping columns    |
 * | two bins for one group and pair of edges      | (no groups)                                              | the first drawn, the rest said                                             |
 * | group order, across row orders and filters    | (no groups)                                              | sorted, or the frame's one order (`domain.groups`): hue and dash kept      |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { buildDashboard, frameDomains, type ResolvedChannel } from 'vizfootprint/def';
import { GROUP_DASHES, GROUP_INKS, MAX_GROUPS } from '../charts/groups/groups.js';
import { histogramLayer } from './layers/histogram.js';
import { emptySelection, histogramRenderer, layeredRenderer, RENDERER_PROTOCOL_VERSION, type RenderLayer, type RenderRow, type RenderState, type RendererCallbacks } from './index.js';

const BINS: readonly RenderRow[] = [
  { x0: 0, x1: 10, year: '2023', count: 4 },
  { x0: 10, x1: 20, year: '2023', count: 9 },
  { x0: 20, x1: 30, year: '2023', count: 2 },
  { x0: 0, x1: 10, year: '2024', count: 6 },
  { x0: 20, x1: 30, year: '2024', count: 11 },
];
const GROUPED = { x: 'value', group: 'year' };

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

function plain(rows: readonly RenderRow[], options: Parameters<typeof histogramRenderer>[0] = {}) {
  const el = document.createElement('div');
  document.body.append(el);
  const voice = callbacks();
  const mounted = histogramRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: voice });
  mounted.update({ rows, encodings: GROUPED, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 320 } } satisfies RenderState);
  cleanups.push(() => mounted.unmount());
  return { el, voice };
}

function framed(rows: readonly RenderRow[]) {
  const el = document.createElement('div');
  document.body.append(el);
  const bundle = callbacks();
  const mounted = layeredRenderer({ layers: { h: { kind: 'histogram' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { h: bundle } });
  const layer: RenderLayer = { layerId: 'h', table: 't', rows, encodings: GROUPED };
  mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 320 }, layers: [layer] } satisfies RenderState);
  cleanups.push(() => mounted.unmount());
  return { el, voice: bundle };
}

const steps = (el: Element) => [...el.querySelectorAll('path.vzf-histstep')];
const columns = (el: Element) => [...el.querySelectorAll('rect.vzf-hist-hit')];
const listed = (el: Element) => [...el.querySelectorAll('ul.vzf-frame-warnings li')].map((li) => li.textContent ?? '');
const says = (el: Element, sentence: string) => listed(el).some((text) => text.endsWith(` — ${sentence}`));

describe.each([
  ['the plain renderer', plain],
  ['a frame layer', framed],
] as const)('overlaid histograms, through %s', (_door, draw) => {
  it('keeps a real zero and reports the missing count at the same bin', () => {
    const { el } = draw([{ ...BINS[0], count: null }, { ...BINS[0], count: 0 }, ...BINS.slice(1)]);
    expect(columns(el)[0]!.getAttribute('aria-label')).toBe('value 0–10 (2023: 0 rows, 2024: 6 rows)');
    expect(steps(el)).toHaveLength(2);
    expect(listed(el).some(text => text.endsWith('1 point is not drawn: it has no value to draw'))).toBe(true);
  });

  it('draws each group as an outline step, no filled bar, over one column per shared bin', () => {
    const { el } = draw(BINS);
    expect(el.querySelectorAll('rect.vzf-histbar')).toHaveLength(0);
    expect(steps(el).map((path) => path.getAttribute('data-group'))).toEqual(['2023', '2024']);
    expect(columns(el).map((column) => column.getAttribute('aria-label'))).toEqual([
      'value 0–10 (2023: 4 rows, 2024: 6 rows)',
      'value 10–20 (2023: 9 rows)',
      'value 20–30 (2023: 2 rows, 2024: 11 rows)',
    ]);
  });

  it('breaks a group\'s step at a bin it has no row for, and joins the bins it has', () => {
    const { el } = draw(BINS);
    const [full, broken] = steps(el).map((path) => path.getAttribute('d')!);
    expect(full!.match(/M/g)).toHaveLength(1);
    expect(broken!.match(/M/g)).toHaveLength(2);
  });

  it('gives each group its own colour and its own dash', () => {
    const { el } = draw(BINS);
    expect(steps(el).map((path) => [path.getAttribute('stroke'), path.getAttribute('stroke-dasharray')])).toEqual([[GROUP_INKS[0], null], [GROUP_INKS[1], GROUP_DASHES[1]]]);
  });

  it('reaches the tallest bin of any group with the count axis', () => {
    const { el } = draw(BINS);
    const top = Number(columns(el)[0]!.getAttribute('y'));
    // 2024's 11 is the tallest: its step rises to the top of the plot, and 2023's tallest (9) stops below it
    expect(steps(el)[1]!.getAttribute('d')).toContain(`V${String(top)}H`);
    expect(steps(el)[0]!.getAttribute('d')).not.toContain(`V${String(top)}H`);
  });

  it('refuses more groups than it can colour, in words with the count, drawing none', () => {
    const many = Array.from({ length: MAX_GROUPS + 1 }, (_, i) => ({ x0: 0, x1: 1, year: `g${String(i)}`, count: 1 }));
    const { el } = draw(many);
    expect(steps(el)).toHaveLength(0);
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('9 groups in "year" — a histogram draws at most 8 groups, one colour each. Bind group to a column with at most 8 values, or show at most 8 of its values: narrowing the rows does that only when the group channel is not folded or is folded over the rows (basis \'rows\'), since a fold over the table counts every value it holds.');
    expect(steps(draw(many.slice(0, MAX_GROUPS)).el)).toHaveLength(MAX_GROUPS);
  });

  it('says the groups past the last dash, which are drawn solid', () => {
    const five = Array.from({ length: GROUP_DASHES.length + 1 }, (_, i) => ({ x0: 0, x1: 1, year: `g${String(i)}`, count: 1 }));
    const { el } = draw(five);
    expect(steps(el)[GROUP_DASHES.length]!.getAttribute('stroke-dasharray')).toBeNull();
    expect(says(el, 'g4 is drawn with a solid outline like g0 — only 4 dashes stay distinct; colour and the key tell them apart.')).toBe(true);
  });

  it.each([
    ['null', null, 'no value in "year"'],
    ['an empty string', '', 'empty text in "year"'],
    ['no cell', undefined, 'no value in "year"'],
    ['NaN', Number.NaN, 'a value in "year" that no group can stand for (NaN)'],
  ])('says the bins whose group is %s in true words, and draws none of them', (_what, cell, what) => {
    const { el } = draw([...BINS, { x0: 0, x1: 10, year: cell, count: 50 }]);
    expect(says(el, `1 bin has ${what} and is not drawn.`)).toBe(true);
    // the bin it would have drawn at 50 moves no axis: 11 is still the tallest
    const top = Number(columns(el)[0]!.getAttribute('y'));
    expect(steps(el)[1]!.getAttribute('d')).toContain(`V${String(top)}H`);
  });

  it('a press on a column by key selects the bin\'s interval', () => {
    const { el, voice } = draw(BINS);
    fireEvent.keyDown(columns(el)[1]!, { key: 'Enter' });
    expect(voice.emit).toHaveBeenLastCalledWith({ rawValue: [10, { exclusive: 20 }], encoding: { kind: 'interval', field: 'value' } });
  });
});

describe('overlaid histograms, the words and keys', () => {
  it('names its groups in its accessible name and draws a stroke key, standing alone', () => {
    const { el } = plain(BINS);
    expect(el.querySelector('svg.vzf-histogram')!.getAttribute('aria-label')).toBe('histogram of value, grouped by year: 2023 and 2024');
    const key = el.querySelector('.vzf-group-key')!;
    expect([...key.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['2023', '2024']);
    expect([...key.querySelectorAll('line')].map((l) => l.getAttribute('stroke-dasharray'))).toEqual([null, GROUP_DASHES[1]]);
  });

  it('on a frame, the frame draws the key with each dash, and the histogram none in its box', () => {
    const { el } = framed(BINS);
    expect(el.querySelector('.vzf-group-key')).toBeNull();
    const entries = [...el.querySelectorAll('.vzf-frame-keys li')];
    expect(entries.map((li) => li.textContent)).toEqual(['2023', '2024']);
    expect(entries.map((li) => li.querySelector('svg.vzf-key-stroke line')!.getAttribute('stroke-dasharray'))).toEqual([null, GROUP_DASHES[1]]);
  });

  it('takes the host\'s colorOf for a group where given', () => {
    const { el } = plain(BINS, { colorOf: (name) => (name === '2023' ? 'red' : 'blue') });
    expect(steps(el).map((path) => path.getAttribute('stroke'))).toEqual(['red', 'blue']);
  });

  it('says a highlighted count it was sent and does not draw on outlines', () => {
    const { el } = plain(BINS.map((bin) => ({ ...bin, part: 1 })), { highlightCountField: 'part' });
    expect(says(el, 'the highlighted part of each bin is not drawn on overlaid outlines — unbind group to see it.')).toBe(true);
    expect(el.querySelectorAll('.vzf-share-part, rect.vzf-histbar')).toHaveLength(0);
  });

  it('outlines a selected bin (its column keeps aria-pressed alone), and a hover on the bin a hovered row is in', () => {
    const el = document.createElement('div');
    document.body.append(el);
    const m = histogramRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
    cleanups.push(() => m.unmount());
    const at = (value: unknown): RenderState['selection'] => ({ ...emptySelection('v'), clauses: new Map([['v', { kind: 'interval' as const, field: 'value', value: value as [number, number], predicate: () => true }]]) });
    const rows = BINS.map((bin, i) => ({ ...bin, rowIds: [`r${String(i)}`] }));
    // a closed range in force is outlined, but a press on its bin lands [0, { exclusive: 10 }]: not pressed, offers to select
    m.update({ rows, encodings: GROUPED, selection: at([0, 10]), hover: null, theme: {}, size: { width: 420, height: 320 } });
    expect(columns(el).map((c) => c.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'false']);
    expect(el.querySelectorAll('rect.vzf-hist-selected')).toHaveLength(1);
    expect(columns(el)[0]!.querySelector('title')!.textContent).toMatch(/click to select$/);
    // the range its press lands: pressed, and its press clears
    m.update({ rows, encodings: GROUPED, selection: at([0, { exclusive: 10 }]), hover: ['r4'], theme: {}, size: { width: 420, height: 320 } });
    expect(columns(el).map((c) => c.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(columns(el)[0]!.querySelector('title')!.textContent).toMatch(/click to clear$/);
    expect(columns(el)[0]!.getAttribute('class')).toBe('vzf-hist-hit');
    expect(el.querySelectorAll('rect.vzf-hist-selected')).toHaveLength(1);
    expect(columns(el).map((c) => c.getAttribute('data-hovered'))).toEqual([null, null, 'some']);
  });

  it.each([
    ['grouped', BINS, GROUPED, '5 bins, grouped by year: 2023 and 2024'],
    ['ungrouped', BINS, { x: 'value' }, '5 bins'],
  ] as const)('describes the layer %s', (_case, rows, encodings, words) => {
    expect(histogramLayer.describe({ kind: 'histogram' }, rows, encodings)).toBe(words);
  });

  it('describes its rows when handed no bindings at all', () => {
    expect(histogramLayer.describe({ kind: 'histogram' }, BINS)).toBe('5 bins');
  });
});

describe('overlaid histograms, through the real path', () => {
  it.each([true, false])('a definition binding group on a histogram view draws one outline per group (typed columns: %s)', async (typed) => {
    const rows = BINS.map((bin) => ({ ...bin, value: bin['x0'] }));
    const session = buildDashboard({
      meta: { title: 'Ages' }, defaultTable: 'bins',
      data: { bins: { rows, ...(typed ? { columns: { x0: { type: 'number' as const }, x1: { type: 'number' as const }, value: { type: 'number' as const }, year: { type: 'string' as const }, count: { type: 'number' as const } } } : {}) } },
      actors: { v: { actor: 'user', label: 'Ages' } },
      encodings: [{ viewId: 'v', chartKind: 'histogram', channels: ['x', 'group'], initial: GROUPED }],
    }).createSession({ as: 'user' });
    const answer = await session.viewQuery({ viewId: 'v' });
    if (!answer.ok) throw new Error('the session refused the view');
    const { el } = plain(answer.rows);
    expect(steps(el).map((path) => path.getAttribute('data-group'))).toEqual(['2023', '2024']);
    expect(columns(el)).toHaveLength(3);
  });
});

/** A plain histogram view handed a frame, kept mounted so its rows can be updated. */
function updatable(frame?: Readonly<Record<string, ResolvedChannel>>) {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = histogramRenderer().mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
  cleanups.push(() => mounted.unmount());
  const update = (rows: readonly RenderRow[]) => mounted.update({ rows, encodings: GROUPED, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 320 }, ...(frame === undefined ? {} : { frame }) } satisfies RenderState);
  return { el, update };
}

/** Each outline's group, colour and dash. */
const outlines = (el: Element) => steps(el).map((step) => [step.getAttribute('data-group'), step.getAttribute('stroke'), step.getAttribute('stroke-dasharray')]);
const OVERLAPPING: readonly RenderRow[] = [
  { x0: 0, x1: 10, year: 'A', count: 3 },
  { x0: 10, x1: 20, year: 'A', count: 4 },
  { x0: 5, x1: 15, year: 'B', count: 2 },
];

describe.each([
  ['the plain renderer', plain],
  ['a frame layer', framed],
] as const)('overlaid histograms stand on one set of edges, through %s', (_door, draw) => {
  it('refuses groups whose bin edges differ, naming the groups and edges, drawing no overlapping columns', () => {
    const { el } = draw(OVERLAPPING);
    expect(columns(el)).toHaveLength(0);
    expect(steps(el)).toHaveLength(0);
    expect(el.querySelector('.vzf-chart-refusal')!.textContent).toBe('bins of A (0–10) and B (5–15) overlap without sharing their edges, and 1 more bin overlap the same way — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.');
  });

  it('draws the first of two bins for one group and pair of edges, and says the second', () => {
    const { el } = draw([...BINS, { x0: 0, x1: 10, year: '2023', count: 40 }]);
    expect(columns(el)[0]!.getAttribute('aria-label')).toBe('value 0–10 (2023: 4 rows, 2024: 6 rows)');
    expect(says(el, '1 bin repeats a group and bin already drawn and is not drawn (the first is): 2023 0–10: 40.')).toBe(true);
  });

  it('gives every group the same colour and dash whichever order the rows arrive in', () => {
    const { el } = draw(BINS);
    const { el: reversed } = draw([...BINS].reverse());
    expect(outlines(reversed)).toEqual(outlines(el));
    expect(outlines(el)).toEqual([['2023', GROUP_INKS[0], null], ['2024', GROUP_INKS[1], GROUP_DASHES[1]]]);
  });
});

describe('overlaid histograms keep each group\'s colour and dash', () => {
  const FRAME = { year: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain: ['2023', '2024'] } } as const;
  const BOUND = { group: FRAME.year };

  it('across a filter, under the frame\'s order: 2024 alone keeps the second colour and dash', () => {
    const { el, update } = updatable(BOUND);
    update(BINS.filter((bin) => bin['year'] === '2024'));
    expect(outlines(el)).toEqual([['2024', GROUP_INKS[1], GROUP_DASHES[1]]]);
    expect(el.querySelector('svg.vzf-histogram')!.getAttribute('aria-label')).toBe('histogram of value, grouped by year: 2023 and 2024 (no rows for 2023)');
  });

  it.each([
    ['refused for differing edges', OVERLAPPING, 'no bins drawn: bins of A (0–10) and B (5–15) overlap without sharing their edges, and 1 more bin overlap the same way — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['with a repeated bin', [...BINS, { x0: 0, x1: 10, year: '2023', count: 40 }], '5 bins, grouped by year: 2023 and 2024; 1 bin repeats a group and bin already drawn and is not drawn (the first is): 2023 0–10: 40.'],
  ] as const)('describes the layer %s', (_case, rows, words) => {
    expect(histogramLayer.describe({ kind: 'histogram' }, rows, GROUPED)).toBe(words);
  });

  it('keys no frame for a layer refused for differing edges, and keys the frame\'s order otherwise', () => {
    const key = (rows: readonly RenderRow[], groups?: readonly string[]) => histogramLayer.seriesKey!({ kind: 'histogram' }, { rows, encodings: GROUPED, domain: groups === undefined ? {} : { groups }, selection: emptySelection('v'), callbacks: callbacks() });
    expect(key(OVERLAPPING)).toBeUndefined();
    expect(key(BINS, ['2024', '2023'])).toMatchObject({ names: ['2024', '2023'] });
  });
});

/** A histogram layer on the layered renderer, handed a frame, kept mounted so its rows can be updated. */
function layeredUpdatable(frame: Readonly<Record<string, ResolvedChannel>>) {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = layeredRenderer({ layers: { h: { kind: 'histogram' } } }).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: { h: callbacks() } });
  cleanups.push(() => mounted.unmount());
  const update = (rows: readonly RenderRow[]) => mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 420, height: 320 }, layers: [{ layerId: 'h', table: 't', rows, encodings: GROUPED }], frame } satisfies RenderState);
  return { el, update };
}

describe.each([
  ['number', 'number', [2023, 2024]],
  ['date', 'date', [new Date('2023-01-01T00:00:00.000Z'), new Date('2024-01-01T00:00:00.000Z')]],
  ['text', 'string', ['2023', '2024']],
] as const)('a %s group keeps its colour and dash under a filter', (_kind, type, [first, second]) => {
  const frame = frameDomains([{ layerId: 'v', chartKind: 'histogram', channels: { group: { type, values: [first, second] } } }]);
  const both: readonly RenderRow[] = [{ x0: 0, x1: 10, year: first, count: 4 }, { x0: 0, x1: 10, year: second, count: 6 }];

  it.each([
    ['the plain renderer', updatable],
    ['a frame layer', layeredUpdatable],
  ] as const)('through %s: filtered to its second group, that group keeps colour 2 and dash 2', (_door, mount) => {
    const { el, update } = mount(frame);
    update(both);
    const [, before] = outlines(el);
    update([both[1]!]);
    expect(outlines(el)).toEqual([before]);
    expect(before!.slice(1)).toEqual([GROUP_INKS[1], GROUP_DASHES[1]]);
  });
});
