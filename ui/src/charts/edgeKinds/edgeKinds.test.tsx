// @vitest-environment jsdom
/**
 * THE KINDS AS A PERSON SEES THEM. Over 300 generated networks every line has the look its entry in the legend shows,
 * and keeps it when rows are filtered away. Then what an entry does, and what is said, by hand.
 *
 * | the cell of the row        | the line                             | its entry in the legend                         |
 * |----------------------------|--------------------------------------|-------------------------------------------------|
 * | a kind the host named      | as the host said, else the next free | the host's label, a press selects the kind      |
 * | any other value            | the next free line, solid after four | the value as text, a press selects the kind     |
 * | blank                      | solid                                | `no kind given`, last, and takes no press       |
 * | not a number, not a value  | solid, and takes no line from others | its text, and takes no press                    |
 *
 * A PRESS sends what the rows hold, and never the words of the entry:
 *
 * | rows here that hold it | not selected       | selected                       |
 * |------------------------|--------------------|--------------------------------|
 * | one value              | selects that value | lets go of it                  |
 * | two written alike      | says why not       | lets go of the one that is held |
 * | none                   | says why not       | lets go of the one that is held |
 */
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ChartEmission } from 'vizfootprint/selection';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import { staticPlot } from '../../export/staticSvg.js';
import { chartWarnings } from '../../export/warnings.js';
import type { SelectionView } from '../../index.js';
import { VizNetwork, type NetworkEdgeMark, type VizNetworkProps } from '../VizNetwork.js';
import { columnsOf } from '../../primitives/scales.js';
import { TextScale } from '../../theme/TextScale.js';
import { LEGEND_CHAR } from '../legend/layout.js';
import { edgeKinds } from './edgeKinds.js';
import { kindName, SEVERAL_KINDS } from './kinds.js';
import type { EdgeKindLook, EdgeKindsOptions } from './types.js';

polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(cleanup);

const PLACES = [['flour', 0, 0], ['dough', 4, 0], ['bread', 4, 4], ['toast', 0, 4]] as const;
const nodes = PLACES.map(([id, x, y]) => ({ id, x, y, row: { item: id } }));
const edgeOf = (how: unknown, i: number) => {
  const [from, to] = [PLACES[i % 4]!, PLACES[(i + 1 + Math.floor(i / 4)) % 4]!];
  return { source: from[0], target: to[0], sx: from[1], sy: from[2], tx: to[1], ty: to[2], row: { step: `s${i}`, how } };
};
const held = (...clauses: Partial<SelectionView>[]) => selectionForView(clauses as readonly SelectionView[], 'recipe~steps');
const own = (kind: string, value: unknown) => held({ viewId: 'recipe~steps', field: 'how', kind, value } as never);
const chart = (cells: readonly unknown[], options: Partial<EdgeKindsOptions> = {}, props: Partial<VizNetworkProps> = {}) => (
  <VizNetwork keyField="item" nodes={nodes} edges={cells.map(edgeOf)} edgeKinds={edgeKinds({ field: 'how', ...options })} onEmit={() => {}} {...props} />
);
const lookOf = (el: Element) => ({ light: el.classList.contains('vzf-net-light'), dash: (el.querySelector('path') ?? el as SVGElement).style.strokeDasharray });
const lines = (root: Element) => [...root.querySelectorAll('[data-edge] .vzf-net-edge')];
const entries = (root: Element) => [...root.querySelectorAll('.vzf-net-kinds > g')];
const legend = (root: Element) => new Map(entries(root).map((entry) => [entry.querySelector('text')!.textContent!, lookOf(entry.querySelector('line')!)]));
const frame = (root: Element) => root.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
const spoken = () => document.querySelector('.vzf-live-region')!.textContent!.trim();
const entry = (root: Element, name: string) => entries(root).find((each) => each.querySelector('text')!.textContent === name)!;

function chance(seed: number) {
  let state = seed;
  const upTo = (n: number) => { state = (state * 1103515245 + 12345) % 2147483648; return Math.floor((state / 2147483648) * n); };
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5) => upTo(1000) < share * 1000 };
}
const CELLS = ['hand', 'machine', 'oven', 'night', 'slow', 'fast', 7, true, null, undefined, '', '  ', Number.NaN];

it('gives every line the look its entry shows, whatever is filtered, selected or left out', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const c = chance(seed), why = `seed ${seed}`;
    const table = Array.from({ length: c.upTo(9) }, () => c.pick(CELLS));
    const looks = Object.fromEntries(['hand', 'oven', '7', 'never'].filter(() => c.maybe()).map((name): [string, EdgeKindLook] => [name, {
      ...(c.maybe() && { label: `the ${name}` }), ...(c.maybe() && { line: c.pick(['solid', 'dashed', 'dotted', 'dash-dot'] as const) }), ...(c.maybe() && { light: c.maybe() }) }]));
    const names = [...new Set(table.map(kindName))].filter((name) => name !== undefined);
    const says = (cell: unknown) => { const name = kindName(cell); return name === undefined ? 'no kind given' : looks[name]?.label ?? name; };
    const selected = c.pick([undefined, held({ viewId: 'other', field: 'step', kind: 'point', value: 's1' } as never), own('point', 'hand'), own('match', { values: ['hand', 'oven'], exclude: true })]);
    const { container, rerender } = render(chart(table, { looks, names }, { edgeSelection: selected, directed: c.maybe() }));
    const seen = legend(container);
    expect(new Set(seen.keys()), why).toEqual(new Set(table.map(says)));
    const shown = lines(container);
    expect(shown, why).toHaveLength(table.length);
    table.forEach((cell, i) => {
      expect(lookOf(shown[i]!), `${why}, row ${i}`).toEqual(seen.get(says(cell)));
      expect(lookOf(shown[i]!).light, `${why}, row ${i}`).toBe(looks[kindName(cell) ?? '']?.light ?? false);
    });

    // what is selected or dimmed says so by a class of its own, and never by the look
    rerender(chart(table, { looks, names }));
    expect(lines(container).map(lookOf), why).toEqual(shown.map(lookOf));
    // a host that hands over fewer rows draws the rest as they were
    const kept = table.map((cell, i) => ({ cell, look: lookOf(shown[i]!) })).filter(() => c.maybe());
    rerender(chart(kept.map(({ cell }) => cell), { looks, names }));
    expect(lines(container).map(lookOf), why).toEqual(kept.map(({ look }) => look));
    cleanup();
  }
}, 60_000);

it('answers for a line that stands for several rows, by their places in the list', () => {
  const edges = ['hand', 'oven', 'hand', null].map(edgeOf);
  const read = edgeKinds({ field: 'how', looks: { hand: { label: 'By hand', light: true } } }).read(edges, 1);
  expect(read.under([0, 2])).toEqual({ kind: read.kindOf(0), words: read.wordsOf(0) });
  expect(read.under([2, 1, 3, 0])).toEqual({ kind: SEVERAL_KINDS, words: 'Several kinds: 2 By hand, 1 oven, 1 with no kind' });
});

describe('the legend where a line may stand for several edges', () => {
  const under = (cells: readonly unknown[], several: boolean, options: Partial<EdgeKindsOptions> = {}) => {
    const read = edgeKinds({ field: 'how', emit: () => {}, ...options }).read(cells.map(edgeOf), 1, several);
    const page = read.withLegend(null, { viewBox: '0 0 420 100', width: 420, selection: undefined, apart: true });
    const { container } = render(<>{page.under}</>);
    return { container, read, last: entries(container).at(-1)! };
  };

  it('ends with the line for several kinds, which is two lines and takes no press', () => {
    const { container, last } = under(['hand', 'oven', null], true);
    expect([...legend(container).keys()]).toEqual(['hand', 'oven', 'no kind given', 'several kinds']);
    expect([last.getAttribute('role'), last.getAttribute('aria-label'), last.hasAttribute('tabindex')]).toEqual(['img', 'several kinds', false]);
    const [wide, gap] = [...last.querySelectorAll('line')] as unknown as [Element, Element];
    expect([wide.getAttribute('class'), gap.getAttribute('class')]).toEqual(['vzf-net-edge vzf-net-kind vzf-net-double', 'vzf-net-gap']);
    expect(['x1', 'y1', 'x2', 'y2'].map((at) => gap.getAttribute(at))).toEqual(['x1', 'y1', 'x2', 'y2'].map((at) => wide.getAttribute(at)));
    expect(container.querySelectorAll('.vzf-net-gap')).toHaveLength(1);
  });

  it.each([
    ['every line stands for one edge', ['hand', 'oven'], false, ['hand', 'oven']],
    ['there is one kind', ['hand', 'hand'], true, ['hand']],
    ['every edge has no kind', [null, ''], true, ['no kind given']],
  ])('does not show it when %s', (_, cells, several, names) => {
    expect([...legend(under(cells, several).container).keys()]).toEqual(names);
  });

  it('is thirty entries at most, that line among them', () => {
    const { container } = under([], true, { names: Array.from({ length: 41 }, (_, i) => `step ${i}`) });
    const names = entries(container).map((each) => each.querySelector('text')!.textContent);
    expect([names.length, ...names.slice(-3)]).toEqual([30, 'step 27', 'and 13 more', 'several kinds']);
    expect(entries(container).slice(-2).map((each) => each.getAttribute('aria-label'))).toEqual(['and 13 more kinds', 'several kinds']);
  });

  it('leaves room above a pressed entry when it stands apart, and the drawing gives it up', () => {
    const { container, read, last } = under(['hand', 'oven'], true);
    const top = (each: Element) => Number(/, (.*)\)/.exec(each.getAttribute('transform')!)![1]) + Number(each.querySelector('.vzf-key-hit')?.getAttribute('y') ?? 0);
    expect(top(entries(container)[0]!)).toBe(6);
    const height = Number(container.querySelector('svg')!.getAttribute('height'));
    expect([read.roomIn(420, 300, true), read.roomIn(420, 300, false)]).toEqual([300 - height, 300 - height + 6]);
    expect(top(last)).toBeLessThan(height);
    expect(edgeKinds({ field: 'how' }).read([], 1, true).roomIn(420, 300, true)).toBe(300); // no legend, no room
  });
});

describe('an entry of the legend', () => {
  it('selects its kind with the value the rows hold, lets go at the second press, and the drawing hears nothing of it', () => {
    const emit = vi.fn<(emission: ChartEmission) => void>(), onEmit = vi.fn();
    const show = (selection?: VizNetworkProps['edgeSelection']) => chart(['hand', 7, null, Number.NaN], { emit, looks: { 7: { label: 'By seven' } } }, { edgeSelection: selection, onEmit });
    const { container, rerender } = render(show());
    expect(container.querySelector('.vzf-net-kinds')!.getAttribute('role')).toBe('toolbar');
    expect(entries(container).map((each) => [each.getAttribute('role'), each.getAttribute('aria-label')])).toEqual([
      ['button', 'select By seven'], ['button', 'select hand'], ['img', 'NaN'], ['img', 'no kind given'],
    ]);
    const seven = () => entry(container, 'By seven');
    // at the very place of a node, so a drawing that heard the press would select it
    const [x, y] = /\((.*)\)/.exec(container.querySelector('[data-node="flour"]')!.getAttribute('transform')!)![1]!.split(',').map(Number);
    const at = { clientX: x!, clientY: y!, pointerId: 1, isPrimary: true, button: 0 };
    fireEvent.pointerDown(seven(), at);
    fireEvent.pointerUp(seven(), at);
    fireEvent.click(seven());
    expect(emit.mock.calls).toEqual([[{ rawValue: 7, encoding: { kind: 'point', field: 'how' } }]]);
    expect(onEmit).not.toHaveBeenCalled();

    rerender(show(own('point', 7)));
    expect([seven().getAttribute('aria-pressed'), entry(container, 'hand').getAttribute('aria-pressed')]).toEqual(['true', 'false']);
    expect(lines(container).map((line) => line.classList.contains('vzf-selected'))).toEqual([false, true, false, false]);
    fireEvent.keyDown(seven(), { key: 'Enter' });
    expect(emit.mock.lastCall![0].rawValue).toBeNull();
    expect(onEmit).not.toHaveBeenCalled();
  });

  it('says that a kind is left out, and the lines of that kind say so too', () => {
    const { container } = render(chart(['hand', 'oven', null], { emit: () => {} }, { edgeSelection: own('match', { values: ['hand'], exclude: true }) }));
    expect([entry(container, 'hand').getAttribute('aria-label'), entry(container, 'hand').getAttribute('aria-pressed')]).toEqual(['select hand — excluded', 'false']);
    expect(lines(container).map((line) => [line.classList.contains('vzf-excluded'), line.classList.contains('vzf-selected')])).toEqual([[true, false], [false, false], [false, false]]);
  });

  it('that means two values says so and sends nothing', () => {
    const emit = vi.fn();
    const { container } = render(chart([7, '7'], { emit }));
    fireEvent.click(entry(container, '7'));
    expect(emit).not.toHaveBeenCalled();
    expect(spoken()).toBe('7 stands for 2 different values that are written alike, so it cannot be selected from here.');
  });

  it('that no row here holds now says so and sends nothing, also where no row is left', () => {
    for (const cells of [['hand', 8], []]) {
      const emit = vi.fn();
      const { container } = render(chart(cells, { emit, names: ['7', '8', 'hand'], looks: { 7: { label: 'By seven' } } }));
      fireEvent.click(entry(container, 'By seven'));
      expect(emit).not.toHaveBeenCalled();
      expect(spoken()).toBe('No edge here is of the kind By seven now, so it cannot be selected from here.');
      expect(entry(container, 'By seven').getAttribute('aria-pressed')).toBe('false');
      cleanup();
    }
  });

  it.each([
    ['no row holds it', ['hand']],
    ['no row is left', []],
    ['two values here are written like it', [7, '7']],
  ] as const)('can always be let go of, with the value the selection holds: %s', (_why, cells) => {
    const press = (selection: VizNetworkProps['edgeSelection'], name: string) => {
      const emit = vi.fn<(emission: ChartEmission) => void>();
      const { container } = render(chart(cells, { emit, names: ['7', '8', 'hand', new Date(0).toISOString()] }, { edgeSelection: selection }));
      const pressed = entry(container, name).getAttribute('aria-pressed');
      fireEvent.click(entry(container, name));
      cleanup();
      return [pressed, emit.mock.calls.map(([{ rawValue }]) => rawValue)];
    };
    expect(press(own('point', 7), '7')).toEqual(['true', [null]]);
    expect(press(own('point', new Date(0)), '1970-01-01')).toEqual(['true', [null]]);
    // out of a set that leaves it out, the others stay as they are held
    expect(press(own('match', { values: [7, 8], exclude: true }), '7')).toEqual(['false', [{ values: [8], exclude: true }]]);
  });

  it('sends the value of the rows, also where the selection holds its text', () => {
    const emit = vi.fn<(emission: ChartEmission) => void>();
    const { container } = render(chart([7, 'hand'], { emit }, { edgeSelection: own('match', { values: ['7', 'hand'] }) }));
    fireEvent.click(entry(container, '7'));
    expect(emit.mock.lastCall![0].rawValue).toBe(7);
  });

  it('shows a date that is selected however the record wrote it', () => {
    const day = new Date(Date.UTC(2026, 2, 2)), emit = vi.fn<(emission: ChartEmission) => void>();
    for (const value of [new Date(day), day.toISOString(), '2026-03-02']) {
      const { container } = render(chart([new Date(0), day], { emit }, { edgeSelection: own('point', value) }));
      expect(entries(container).map((each) => each.getAttribute('aria-pressed')), String(value)).toEqual(['false', 'true']);
      fireEvent.click(entry(container, '2026-03-02'));
      expect(emit.mock.lastCall![0].rawValue).toBeNull();
      cleanup();
    }
  });

  it('knows nothing of a selection on another column, though it holds the same value', () => {
    const { container } = render(chart(['s1', 's0'], { emit: () => {} }, { edgeSelection: held({ viewId: 'recipe~steps', field: 'step', kind: 'point', value: 's1' } as never) }));
    expect(entries(container).map((each) => each.getAttribute('aria-pressed'))).toEqual(['false', 'false']);
  });

  it('takes no press without a voice, and is read as a list', () => {
    const { container } = render(chart(['hand', null], { label: 'how it is made' }));
    const band = container.querySelector('.vzf-net-kinds')!;
    expect([band.getAttribute('role'), band.getAttribute('aria-label'), band.querySelector('[role=button]')]).toEqual(['list', 'kinds of edges by how it is made', null]);
  });

  it('is there for thirty kinds and counts the rest; a long name is cut, and whole in what is said', () => {
    const long = 'proved in the cold room for a whole night and then for a second one';
    const { container } = render(chart([long], { emit: () => {}, names: [long, ...Array.from({ length: 40 }, (_, i) => `step ${i}`)] }, { width: 200, height: 160 }));
    const texts = entries(container).map((each) => each.querySelector('text')!.textContent!);
    expect(texts).toHaveLength(30);
    expect(texts.at(-1)).toBe('and 12 more');
    expect(entries(container).at(-1)!.querySelector('line')).toBeNull();
    expect(texts[0]).toMatch(/^proved in .*…$/);
    expect(entries(container)[0]!.getAttribute('aria-label')).toBe(`select ${long}`);
    // the drawing keeps half of the height it was given, and the chart grows by the rest
    expect([Number(container.querySelector('svg svg')!.getAttribute('height')), frame(container)[3]! > 160]).toEqual([80, true]);
  });

  it('is laid out by the room its words take: nothing overlaps, leaves the frame or is cut, at any text scale and width', () => {
    // wide letters take two places, and the stroke before a name has its own room
    const names = ['パン', 'パン屋の仕事', 'by hand', 'by machine', 'overnight', ...Array.from({ length: 45 }, (_, i) => `way ${i}`)];
    for (const [textScale, width] of [[1, 420], [1, 200], [2, 420], [2, 200], [1.5, 260]] as const) {
      const why = `scale ${textScale}, width ${width}`;
      const { container } = render(<TextScale.Provider value={textScale}>{chart(['by hand', null], { names }, { width, height: 160 })}</TextScale.Provider>);
      const wide = (text: string) => columnsOf(text) * LEGEND_CHAR * textScale;
      const boxes = entries(container).map((each) => {
        const [x, y] = /\((.*)\)/.exec(each.getAttribute('transform')!)![1]!.split(',').map(Number) as [number, number];
        const text = each.querySelector('text')!, at = x + Number(text.getAttribute('x'));
        return { x, y, end: at + wide(text.textContent!), foot: y + Number(text.getAttribute('y')) };
      });
      for (const [i, box] of boxes.entries()) {
        const next = boxes[i + 1];
        if (next?.y === box.y) expect(next.x - box.end, why).toBeGreaterThanOrEqual(14 - 0.01);
        else if (next) expect(next.y - box.y, why).toBeCloseTo(14 * textScale);
        expect(box.end, why).toBeLessThanOrEqual(width - 16 + 0.01);
      }
      const rows = [...container.querySelectorAll('.vzf-legend-note tspan')];
      expect(rows.map((row) => row.textContent).join(''), why).toBe('47 kinds and the edges with no kind share the solid line');
      expect(rows.length > 1, why).toBe(wide('47 kinds and the edges with no kind share the solid line') > width - 32);
      const feet = [Math.max(...boxes.map(({ foot }) => foot)), ...rows.map((row) => Number(row.getAttribute('y')))];
      feet.slice(1).forEach((foot, i) => { expect(foot - feet[i]!, why).toBeGreaterThanOrEqual(14 * textScale - 0.01); });
      for (const row of rows) expect(Number(row.getAttribute('x')) + wide(row.textContent!.trim()), why).toBeLessThanOrEqual(width - 16 + 0.01);
      // the letters that hang below the last foot are still inside the frame, and inside the ground of the legend
      const strip = container.querySelector('svg > svg + g')!, top = Number(/,(.*?)\)/.exec(strip.getAttribute('transform')!)![1]);
      const ground = Number(strip.querySelector('rect')!.getAttribute('height'));
      expect(feet.at(-1)! + 3 * textScale, why).toBeLessThanOrEqual(ground);
      expect(top + ground, why).toBeCloseTo(frame(container)[3]!);
      cleanup();
    }
  });

  it('reads as the same sentence where a row ends inside a word', () => {
    // so narrow that rows of one or two letters come back
    for (const [textScale, width] of [[1, 40], [1, 46], [1, 60], [2, 130], [1, 90], [1, 420]] as const) {
      const { container } = render(<TextScale.Provider value={textScale}>{chart(['hand', null], {}, { width })}</TextScale.Provider>);
      expect(container.querySelector('.vzf-legend-note')!.textContent, `scale ${textScale}, width ${width}`).toBe('1 kind and the edges with no kind share the solid line');
      cleanup();
    }
  });

  it('grows its hit box and its stroke with its words', () => {
    const drawing = chart(['hand'], { emit: () => {} }), at = (textScale: number) => <TextScale.Provider value={textScale}>{drawing}</TextScale.Provider>;
    const { container, rerender } = render(at(1));
    const sizes = (textScale: number) => {
      rerender(at(textScale)); // the same chart, whose theme changes
      const [hit, line] = [container.querySelector('.vzf-key-hit')!, entries(container)[0]!.querySelector('line')!];
      return [hit.getAttribute('height'), line.getAttribute('y1'), line.getAttribute('y2')].map(Number);
    };
    expect([sizes(1), sizes(2)]).toEqual([[12, 4.5, 4.5], [24, 8.5, 8.5]]);
  });

  it('keeps its size when the drawing is shown smaller than its pixels', () => {
    const { container } = render(chart(['hand', 'oven'], {}, { node: { shape: () => ({ width: 900, height: 20 }), draw: () => null } }));
    const [left, top, across, tall] = frame(container) as [number, number, number, number], scale = across / 420;
    expect(scale).toBeGreaterThan(1.5);
    const strip = container.querySelector('svg > svg + g')!, inner = container.querySelector('svg svg')!;
    const down = Number(inner.getAttribute('height'));
    expect(strip.getAttribute('transform')).toBe(`translate(${left},${top + down}) scale(${scale})`);
    // it is as large on the screen as 420 pixels of width make it, and the frame has room for it
    expect(Number(strip.querySelector('rect')!.getAttribute('width')) * scale).toBeCloseTo(across);
    expect(Number(strip.querySelector('rect')!.getAttribute('height')) * scale).toBeCloseTo(tall - down);
  });

  it('takes its rows from the height the host gave', () => {
    const { container } = render(chart(['hand', 'oven']));
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 420 340');
    expect(Number(container.querySelector('svg svg')!.getAttribute('height'))).toBeLessThan(340);
  });

  it('says how many kinds share a line, in one sentence for each line', () => {
    const { container } = render(chart(['a', 'b', 'c', 'd', 'e', 'f'], { looks: { c: { line: 'dotted', light: true }, d: { line: 'dotted', light: true } } }));
    expect([...container.querySelectorAll('.vzf-legend-note')].map((note) => note.textContent)).toEqual(['2 kinds share the thin dotted line', '2 kinds share the solid line']);
  });

  it('stands there for edges without a row, and in a frame that has no width yet', () => {
    const { container } = render(chart([], {}, { width: 0, edges: ['hand', 'oven'].map((how, i) => { const { row: _row, ...edge } = edgeOf(how, i); return edge; }) }));
    expect([...legend(container).keys()]).toEqual(['n…']);
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    expect(entries(container)[0]!.getAttribute('aria-label')).toBe('no kind given');
  });

  it('is not there without a kind to show, and the drawing has the whole frame', () => {
    const { container } = render(chart([]));
    expect([container.querySelectorAll('svg').length, container.querySelector('.vzf-net-kinds')]).toEqual([1, null]);
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 420 340');
  });
});

describe('beside the other parts of the chart', () => {
  it('a dash or a colour of the host wins where it answers, and the slot is told the kind', () => {
    const seen: NetworkEdgeMark[] = [];
    const first = ({ row }: { readonly row?: unknown }) => (row as { step: string }).step === 's0';
    const { container, rerender } = render(chart(['oven', 'oven'], { looks: { oven: { line: 'dotted' } } }, { edgeDashOf: (edge) => (first(edge) ? '9 9' : undefined), colorOfEdge: (edge) => (first(edge) ? 'red' : undefined) }));
    expect(lines(container).map((line) => [lookOf(line).dash, (line as SVGElement).style.color])).toEqual([['9 9', 'red'], ['2 3', '']]);
    rerender(chart(['oven', null], { looks: { oven: { line: 'dotted', light: true } } }, { edge: (mark) => { seen.push(mark); return null; } }));
    expect(seen.slice(0, 2).map(({ kind }) => kind)).toEqual([{ name: 'oven', label: 'oven', line: 'dotted', light: true, dash: '2 3' }, { label: 'no kind given', line: 'solid', light: false, dash: '' }]);
  });

  it('empty space lets go of a kind through the voice of the kinds, and of a pressed edge through its own', () => {
    const emit = vi.fn(), press = vi.fn();
    const show = (selection: VizNetworkProps['edgeSelection'], voice: Partial<EdgeKindsOptions> = { emit }) => chart(['hand', 'oven'], voice, { edgeSelection: selection, edgePress: { field: 'step', emit: press }, edges: ['hand', 'oven'].map((how, i) => ({ ...edgeOf(how, i), cell: `s${i}` })) });
    const { container, rerender } = render(show(own('point', 'hand')));
    const letGo = () => { fireEvent.keyDown(container.querySelector('svg')!, { key: 'Delete' }); };
    act(() => container.querySelector('svg')!.focus());
    letGo();
    expect([emit.mock.calls, press.mock.calls]).toEqual([[[{ rawValue: null, encoding: { kind: 'point', field: 'how' } }]], []]);
    rerender(show(held({ viewId: 'recipe~steps', field: 'step', kind: 'point', value: 's1' } as never)));
    letGo();
    expect([emit.mock.calls.length, press.mock.calls]).toEqual([1, [[{ rawValue: null, encoding: { kind: 'point', field: 'step' } }]]]);
    // kinds without a voice cannot let go of anything: the edge's own does
    rerender(show(own('point', 'hand'), {}));
    letGo();
    expect(press).toHaveBeenCalledTimes(2);
  });

  it('is said of a line, counted for the assistant, and named only where values are shared', () => {
    const said = (includeValues: boolean) => {
      const context = createDashboardContext({ includeValues });
      render(<DashboardContextProvider context={context}>{chart(['hand', 'hand', null, 'oven'], { emit: () => {}, label: 'method', looks: { oven: { label: 'In the oven' } } }, { showEdgeLabels: true, edges: ['hand', 'hand', null, 'oven'].map((how, i) => ({ ...edgeOf(how, i), label: i === 3 ? ' ' : `caption ${i}` })) })}</DashboardContextProvider>);
      const read = JSON.stringify(context.read());
      cleanup();
      return read;
    };
    expect(said(true)).toContain('"kind":{"field":"how","label":"method","domain":["In the oven","hand","no kind given"]}');
    for (const share of [true, false]) {
      expect(said(share)).toContain('"edgesPerKind":"1, 2, 1"');
      expect(said(share)).toContain('"select"');
    }
    expect(said(false)).not.toMatch(/In the oven|"hand"|caption 0/);

    const { container } = render(chart(['hand', 'oven', null], {}, { edgeLabelsOnFocus: true, edges: ['hand', 'oven', null].map((how, i) => ({ ...edgeOf(how, i), ...(i < 2 && { label: i ? ' ' : 'knead' }) })) }));
    const svg = container.querySelector('svg')!, live = new Set<string>();
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'Home' });
    for (const key of 'Right Down Right Left Up Right Down Down Right Home Right Down Left Down Down Right Down Left'.split(' ').map((name) => (name === 'Home' ? name : `Arrow${name}`))) { fireEvent.keyDown(svg, { key }); live.add(document.querySelector('.vzf-live-region')!.textContent!); }
    const words = [...live].join('\n');
    expect(words).toContain('Edge between flour and dough. Caption: knead. Kind: hand.');
    expect(words).toMatch(/Edge between (dough and bread|bread and dough)\. Kind: oven\./);
    expect(words).toContain('Edge between bread and toast. No kind given.');
  });

  it('draws and says no caption that nobody could see', () => {
    const { container } = render(chart(['hand', 'oven'], {}, { showEdgeLabels: true, edges: ['knead', '\u200b'].map((label, i) => ({ ...edgeOf('hand', i), label })) }));
    expect([...container.querySelectorAll('.vzf-net-edge-label')].map((text) => text.textContent)).toEqual(['knead']);
  });

  it('is all a person can select where the nodes and the edges take no press', () => {
    const actions = (voice: Partial<EdgeKindsOptions>) => {
      const context = createDashboardContext({ includeValues: true });
      render(<DashboardContextProvider context={context}>{chart(['hand'], voice, { onEmit: undefined } as never)}</DashboardContextProvider>);
      const read = JSON.stringify(context.read());
      cleanup();
      return read;
    };
    expect(actions({ emit: () => {} })).toContain('"actions":["hover","select"]');
    expect(actions({})).toContain('"actions":["hover"]');
  });

  it('keeps its legend in an exported picture', () => {
    const { container } = render(chart(['hand', 'oven'], { looks: { oven: { line: 'dotted' } } }));
    const { drawing } = staticPlot(container, document, new Set());
    const swatches = [...drawing.querySelectorAll('line')].map((line) => [line.nextElementSibling!.textContent, line.style.strokeDasharray]);
    expect(swatches).toEqual([['oven', '2 3'], ['hand', 'none']]);
  });

  it('hands an export the sentence on a shared line whole, whatever rows it takes', () => {
    const { container } = render(chart(['hand', null], {}, { width: 200 }));
    expect(container.querySelectorAll('.vzf-legend-note tspan').length).toBeGreaterThan(1);
    expect(chartWarnings(container).words).toContain('1 kind and the edges with no kind share the solid line');
  });
});
