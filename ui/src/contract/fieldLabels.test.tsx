// @vitest-environment jsdom
/**
 * ONE VIEW, TWO DOORS, THE SAME AXIS WORDS (protocol 2.3).
 *
 * A person can declare a label and a unit for a column. A built-in chart
 * mounted directly is handed the column projection (`columns`) and titles its
 * axis "label (unit)". A view drawn through the renderer contract was handed
 * only `encodings`, so it printed the raw field name. The host now spreads
 * `renderFieldLabelsOn(columns, table, encodings)` onto the state, and the
 * first-party renderers title through the same owner (`axisTitleOf`).
 *
 * | case | chart mounted directly | drawn through the contract, before | drawn through the contract, now |
 * |---|---|---|---|
 * | a label and a unit | `Mass (kg)` | `mass` | `Mass (kg)` |
 * | a label only | `Kind` | `kind` | `Kind` |
 * | a unit only | `mass (kg)` | `mass` | `mass (kg)` |
 * | nothing declared | `mass` | `mass` | `mass`, and the state carries no `fieldLabels` key |
 * | a long title | cut to its axis, whole in a `<title>` | the field | cut the same way |
 * | a field named `constructor` | its declared label | `constructor` | its declared label; `toString` beside it stays `toString` |
 * | a caller's own words | win | — | win on the frame's merged axis (`xLabel`) |
 * | a 2.2 renderer handed `fieldLabels` | — | — | binds, and prints the field's name as it always did |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { VizScatter } from '../charts/VizScatter.js';
import { VizLine } from '../charts/VizLine.js';
import { VizHistogram } from '../charts/VizHistogram.js';
import { VizBar } from '../charts/VizBar.js';
import { VizBoxPlot } from '../charts/VizBoxPlot.js';
import { VizHeatmap } from '../charts/VizHeatmap.js';
import { renderFieldLabelsOn } from '../charts/fieldLabels.js';
import type { ColumnView } from '../adapter/types.js';
import { barRenderer, boxPlotRenderer, heatmapRenderer, histogramRenderer, layeredRenderer, lineRenderer, scatterRenderer } from './renderers.js';
import { bindRenderer } from './bind.js';
import { emptySelection } from './selection.js';
import { RENDERER_PROTOCOL_VERSION, type Renderer, type RenderLayer, type RenderRow, type RenderState, type ResolvedChannel, type TitledColumn } from './types.js';
import { idNames } from '../primitives/idNames.js';

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

const SIZE = { width: 400, height: 300 } as const;
const TABLE = 't';
const LONG = 'Average reported concentration across every sampling site and season';

/** One chart kind: the chart mounted directly over fields (x, y), and the same view's rows and encodings for its contract renderer. */
interface Kind {
  readonly name: string;
  direct(x: string, y: string, columns: readonly ColumnView[], fieldLabels?: readonly TitledColumn[]): ReactElement;
  readonly renderer: () => Renderer;
  rows(x: string, y: string): readonly RenderRow[];
  encodings(x: string, y: string): Readonly<Record<string, string>>;
}

const KINDS: readonly Kind[] = [
  {
    name: 'scatter',
    direct: (x, y, columns, fieldLabels) => <VizScatter viewId="v" data={[{ id: 'a', x: 1, y: 2 }, { id: 'b', x: 3, y: 5 }]} xField={x} yField={y} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => scatterRenderer(),
    rows: (x, y) => [{ id: 'a', [x]: 1, [y]: 2 }, { id: 'b', [x]: 3, [y]: 5 }],
    encodings: (x, y) => ({ x, y }),
  },
  {
    name: 'line',
    direct: (x, y, columns, fieldLabels) => <VizLine viewId="v" data={[{ date: '2026-04-01', value: 1 }, { date: '2026-04-02', value: 2 }]} dateField={x} valueField={y} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => lineRenderer(),
    rows: (x, y) => [{ [x]: '2026-04-01', [y]: 1 }, { [x]: '2026-04-02', [y]: 2 }],
    encodings: (x, y) => ({ x, y }),
  },
  {
    name: 'histogram',
    direct: (x, _y, columns, fieldLabels) => <VizHistogram viewId="v" data={[{ x0: 0, x1: 5, count: 2 }, { x0: 5, x1: 10, count: 3 }]} field={x} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => histogramRenderer(),
    rows: () => [{ x0: 0, x1: 5, count: 2 }, { x0: 5, x1: 10, count: 3 }],
    encodings: (x) => ({ x }),
  },
  {
    name: 'bar',
    direct: (x, _y, columns, fieldLabels) => <VizBar viewId="v" data={[{ category: 'a', count: 2 }, { category: 'b', count: 3 }]} field={x} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => barRenderer(),
    rows: (x) => [{ [x]: 'a', count: 2 }, { [x]: 'b', count: 3 }],
    encodings: (x) => ({ category: x }),
  },
  {
    name: 'box plot',
    direct: (x, y, columns, fieldLabels) => <VizBoxPlot viewId="v" data={[{ category: 'a', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, count: 5, outliers: [] }]} xField={x} yField={y} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => boxPlotRenderer(),
    rows: () => [{ category: 'a', q1: 2, median: 3, q3: 4, whiskerLo: 1, whiskerHi: 5, count: 5, outliers: [] }],
    encodings: (x, y) => ({ x, y }),
  },
  {
    name: 'heatmap',
    direct: (x, y, columns, fieldLabels) => <VizHeatmap viewId="v" data={[{ x0: 0, x1: 5, y: 'a', count: 2 }]} xField={x} yField={y} columns={columns} {...(fieldLabels === undefined ? {} : { fieldLabels })} width={SIZE.width} height={SIZE.height} />,
    renderer: () => heatmapRenderer(),
    rows: () => [{ x0: 0, x1: 5, y: 'a', count: 2 }],
    encodings: (x, y) => ({ x, y }),
  },
];

/** One declaration case: the two drawn fields and what the table declares about them. */
interface Case {
  readonly name: string;
  readonly x: string;
  readonly y: string;
  readonly columns: readonly ColumnView[];
}

const CASES: readonly Case[] = [
  { name: 'a label and a unit', x: 'mass', y: 'len', columns: [{ field: 'mass', type: 'number', label: 'Mass', unit: 'kg' }, { field: 'len', type: 'number', label: 'Length', unit: 'cm' }] },
  { name: 'a label only', x: 'mass', y: 'len', columns: [{ field: 'mass', type: 'number', label: 'Mass' }, { field: 'len', type: 'number', label: 'Length' }] },
  { name: 'a unit only', x: 'mass', y: 'len', columns: [{ field: 'mass', type: 'number', unit: 'kg' }, { field: 'len', type: 'number', unit: 'cm' }] },
  { name: 'nothing declared', x: 'mass', y: 'len', columns: [{ field: 'mass', type: 'number' }, { field: 'len', type: 'number' }] },
  { name: 'a long title', x: 'mass', y: 'len', columns: [{ field: 'mass', type: 'number', label: LONG, unit: 'mg/L' }, { field: 'len', type: 'number', label: LONG }] },
  { name: 'a field named constructor', x: 'constructor', y: 'toString', columns: [{ field: 'constructor', type: 'number', label: 'Built by' }, { field: 'toString', type: 'number' }] },
];

/** Every axis title a drawing prints: the words on screen, the whole title kept in a `<title>` (or none), and the button's name. */
function axisWords(el: Element): string[] {
  return [...el.querySelectorAll('.vzf-axis-group')].map((g) => {
    const label = g.querySelector('.vzf-axis-label')!;
    const shown = [...label.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
    return `${shown} | ${label.querySelector('title')?.textContent ?? '-'} | ${g.getAttribute('aria-label') ?? ''}`;
  });
}

const HANDSHAKE = { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() } };

/** The view drawn through its contract renderer, under a state the host built with the helper. */
function throughContract(kind: Kind, c: Case): { readonly el: HTMLElement; readonly state: RenderState } {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const encodings = kind.encodings(c.x, c.y);
  const state: RenderState = { rows: kind.rows(c.x, c.y), encodings, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, ...renderFieldLabelsOn({ [TABLE]: c.columns }, TABLE, encodings) };
  kind.renderer().mount(el, HANDSHAKE).update(state);
  return { el, state };
}

describe('one view prints the same axis words mounted directly and drawn through the contract', () => {
  const table = KINDS.flatMap((kind) => CASES.map((c) => ({ kind, c, label: `${kind.name}: ${c.name}` })));

  it.each(table)('$label', ({ kind, c }) => {
    const direct = axisWords(render(kind.direct(c.x, c.y, c.columns)).container);
    const { el } = throughContract(kind, c);
    expect(direct.length).toBeGreaterThan(0);
    expect(axisWords(el)).toEqual(direct);
  });

  it.each(KINDS)('$name: the declared words are what is printed, the constructor field is its own, and toString stays its name', (kind) => {
    const [first] = axisWords(throughContract(kind, CASES[0]!).el);
    expect(first!.startsWith('Mass (kg) |')).toBe(true);
    cleanup();
    const named = axisWords(throughContract(kind, CASES[5]!).el);
    expect(named[0]!.startsWith('Built by |')).toBe(true);
    if (named.length > 1 && kind.name !== 'histogram' && kind.name !== 'bar') expect(named[1]!.startsWith('toString |')).toBe(true);
  });

  it('a long declared title is cut to its axis on both doors, and kept whole', () => {
    const [x] = axisWords(throughContract(KINDS[0]!, CASES[4]!).el);
    const [shown, whole] = x!.split(' | ');
    expect(shown!.endsWith('…')).toBe(true);
    expect(whole).toBe(`${LONG} (mg/L)`);
  });
});

describe('a chart handed both columns and fieldLabels resolves each field on its own', () => {
  const COLUMNS: readonly ColumnView[] = [{ field: 'mass', type: 'number', label: 'Mass' }, { field: 'len', type: 'number', label: 'Height' }];
  const twoAxes = (kind: Kind): boolean => kind.name !== 'bar' && kind.name !== 'histogram';
  const shown = (el: Element): string[] => axisWords(el).map((words) => words.split(' | ')[0]!);
  const table = KINDS.flatMap((kind) => [
    { kind, label: `${kind.name}: fieldLabels names x only`, fieldLabels: [{ field: 'mass', label: 'M' }], expected: twoAxes(kind) ? ['M', 'Height'] : ['M'] },
    { kind, label: `${kind.name}: fieldLabels names y only`, fieldLabels: [{ field: 'len', label: 'H' }], expected: twoAxes(kind) ? ['Mass', 'H'] : ['Mass'] },
    { kind, label: `${kind.name}: fieldLabels names nothing drawn`, fieldLabels: [{ field: 'other', label: 'O' }], expected: twoAxes(kind) ? ['Mass', 'Height'] : ['Mass'] },
  ]);

  it.each(table)('$label', ({ kind, fieldLabels, expected }) => {
    expect(shown(render(kind.direct('mass', 'len', COLUMNS, fieldLabels)).container)).toEqual(expected);
  });

  it('a caller\'s own words still win over both', () => {
    const { container } = render(<VizScatter viewId="v" data={[{ id: 'a', x: 1, y: 2 }]} xField="mass" yField="len" columns={COLUMNS} fieldLabels={[{ field: 'mass', label: 'M' }, { field: 'len', label: 'H' }]} xLabel="mine" width={SIZE.width} height={SIZE.height} />);
    expect(shown(container)).toEqual(['mine', 'H']);
  });
});

describe('absent means absent (rule 3)', () => {
  it.each(KINDS)('$name: nothing declared puts no key on the state, and the drawing equals the same state built without the helper', (kind) => {
    const { el, state } = throughContract(kind, CASES[3]!);
    expect('fieldLabels' in state).toBe(false);
    const withLabels = el.innerHTML;
    const plain = document.createElement('div');
    kind.renderer().mount(plain, HANDSHAKE).update({ rows: kind.rows('mass', 'len'), encodings: kind.encodings('mass', 'len'), selection: emptySelection('v'), hover: null, theme: {}, size: SIZE });
    expect(idNames(withLabels)).toBe(idNames(plain.innerHTML));
  });
});

describe('a renderer that speaks the earlier minor', () => {
  /** A third-party renderer written against 2.2: it titles its x with the bound field, and knows nothing of `fieldLabels`. */
  const older: Renderer = {
    mount(el) {
      return {
        hello: { protocolVersion: '2.2', capabilities: { canBrush: false, canPointSelect: false, canHighlight: false, canReencode: false, canPanZoom: false, emissionKinds: [] }, transforms: [] },
        update(state) {
          el.textContent = state.encodings['x'] ?? '';
        },
        unmount() {
          el.textContent = '';
        },
      };
    },
  };

  it('still binds, and prints the raw name exactly as before', () => {
    const el = document.createElement('div');
    const gaps: unknown[] = [];
    const bound = bindRenderer(older, el, { viewId: 'v', callbacks: HANDSHAKE.callbacks, onGap: (g) => gaps.push(g) });
    expect(bound.ok).toBe(true);
    if (!bound.ok) return;
    const encodings = { x: 'mass' };
    bound.view.update({ rows: [], encodings, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, ...renderFieldLabelsOn({ [TABLE]: CASES[0]!.columns }, TABLE, encodings) });
    expect(el.textContent).toBe('mass');
    expect(gaps).toEqual([]);
  });
});

describe('a frame of layers: each layer is titled against its own table', () => {
  const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;
  const FRAME = { x: shared([0, 10]), y: shared([0, 10]) };
  const COLUMNS: Readonly<Record<string, readonly ColumnView[]>> = {
    a: [{ field: 'mass', type: 'number', label: 'Mass', unit: 'kg' }, { field: 'len', type: 'number' }],
    b: [{ field: 'mass', type: 'number', label: 'Mass', unit: 'kg' }, { field: 'len', type: 'number' }],
    c: [{ field: 'mass', type: 'number', label: 'Weight', unit: 'lb' }, { field: 'len', type: 'number' }],
  };
  const layer = (layerId: string, table: string): RenderLayer => {
    const encodings = { x: 'mass', y: 'len' };
    return { layerId, table, rows: [{ id: `${layerId}1`, mass: 1, len: 2 }, { id: `${layerId}2`, mass: 4, len: 8 }], encodings, ...renderFieldLabelsOn(COLUMNS, table, encodings) };
  };
  function frameWords(tables: readonly [string, string], xLabel?: string): string[] {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const renderer = layeredRenderer({ layers: { one: { kind: 'point' }, two: { kind: 'point' } }, ...(xLabel === undefined ? {} : { xLabel }) });
    renderer.mount(el, HANDSHAKE).update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, layers: [layer('one', tables[0]), layer('two', tables[1])], frame: FRAME });
    return [...el.querySelectorAll('.vzf-frame-axislabel')].map((t) => t.textContent ?? '');
  }

  it('two layers whose tables declare the same words: the merged axis prints them', () => {
    expect(frameWords(['a', 'b'])).toEqual(['Mass (kg)', 'len']);
  });

  it('two tables that declare different words for the field: no single title, the field name stands', () => {
    expect(frameWords(['a', 'c'])).toEqual(['mass', 'len']);
  });

  it('a caller\'s own words still win on the merged axis', () => {
    expect(frameWords(['a', 'b'], 'mine')).toEqual(['mine', 'len']);
  });

  it('a caller\'s own words and a field nobody declared words for are drawn whole on the merged axis, never cut', () => {
    const long = 'q'.repeat(300);
    const draw = (field: string, xLabel?: string): Element => {
      const el = document.createElement('div');
      document.body.appendChild(el);
      const encodings = { x: field, y: 'len' };
      const layers: RenderLayer[] = ['one', 'two'].map((layerId) => ({ layerId, table: 'a', rows: [{ [field]: 1, len: 2 }], encodings, ...renderFieldLabelsOn(COLUMNS, 'a', encodings) }));
      layeredRenderer({ layers: { one: { kind: 'point' }, two: { kind: 'point' } }, ...(xLabel === undefined ? {} : { xLabel }) }).mount(el, HANDSHAKE).update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, layers, frame: FRAME });
      return el.querySelector('.vzf-frame-axislabel')!;
    };
    // a caller's 300 characters over a declared field, and a 300-character field name with nothing declared
    for (const x of [draw('mass', long), draw(long)]) {
      expect(x.textContent).toBe(long);
      expect(x.querySelector('title')).toBeNull();
    }
  });

  it('a long declared title on the merged axis is cut to it, the whole kept in a <title>', () => {
    const long: Readonly<Record<string, readonly ColumnView[]>> = { a: [{ field: 'mass', type: 'number', label: LONG, unit: 'mg/L' }] };
    const el = document.createElement('div');
    document.body.appendChild(el);
    const encodings = { x: 'mass', y: 'len' };
    const layers: RenderLayer[] = ['one', 'two'].map((layerId) => ({ layerId, table: 'a', rows: [{ mass: 1, len: 2 }], encodings, ...renderFieldLabelsOn(long, 'a', encodings) }));
    layeredRenderer({ layers: { one: { kind: 'point' }, two: { kind: 'point' } } }).mount(el, HANDSHAKE).update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, layers, frame: FRAME });
    const x = el.querySelector('.vzf-frame-axislabel')!;
    expect(x.querySelector('title')!.textContent).toBe(`${LONG} (mg/L)`);
    const shown = [...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('');
    expect(shown.endsWith('…')).toBe(true);
  });

  it('a layer is handed only its own table\'s words: a layer drawing its own axes titles them', () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    layeredRenderer({ layers: { one: { kind: 'point' } } }).mount(el, HANDSHAKE).update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: SIZE, layers: [layer('one', 'c')] });
    const words = [...el.querySelectorAll('.vzf-axis-label, .vzf-frame-axislabel')].map((t) => [...t.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(''));
    expect(words).toContain('Weight (lb)');
  });
});
