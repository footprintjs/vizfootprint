// @vitest-environment jsdom
/**
 * THE NEW DRAWING, held to the classic one wherever both say something, over 300 networks and every mix of the new
 * parts; then what only it does, by hand.
 *
 * | what is asked                             | answer                                                                      |
 * |-------------------------------------------|-----------------------------------------------------------------------------|
 * | which drawing                             | the new one when any new part is used, else the classic one                 |
 * | where a node stands, is it lit, selected  | as in the classic drawing                                                   |
 * | what a press, an added press, a walk send | what the same press sends from the classic drawing                          |
 * | edges to a node that is not on the frame  | not drawn, and counted in the note and in the words                         |
 * | hover, focus, a selection, equal lists    | the picture is not made again, and only marks that change are drawn again   |
 * | a slot or a shape that throws             | that node or edge gets the plain drawing, the chart says so, the host once  |
 *
 * What a slot may answer and which error is said: `slots.test.tsx`. A `domain` smaller than the data: `domain.test.tsx`.
 */
import { StrictMode, type ReactNode } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as interaction from 'vizfootprint/interaction';
import type { ChartEmission } from 'vizfootprint/selection';
import { createDashboardContext, DashboardContextProvider } from '../../chartContext/index.js';
import { locatePort, type LocatePort, type MarkFrame, type MarkScreen } from '../../contract/locate.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { selectionForView } from '../../contract/selection.js';
import type { SelectionView } from '../../index.js';
import { TextScale } from '../../theme/TextScale.js';
import { VizNetwork, type NetworkEdge, type NetworkEdgeMark, type NetworkNode, type NetworkNodeMark, type VizNetworkProps } from '../VizNetwork.js';

vi.mock('vizfootprint/interaction', async (original) => {
  const real = await original<typeof interaction>();
  return { ...real, networkPicture: vi.fn(real.networkPicture) };
});
polyfillPointerEvent();
vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const pictures = () => vi.mocked(interaction.networkPicture).mock.calls.length;
const live = () => document.querySelector('.vzf-live-region')!.textContent;

function chance(seed: number) {
  let state = seed;
  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (n: number): number => Math.floor(next() * n);
  return { upTo, pick: <T,>(list: readonly T[]): T => list[upTo(list.length)]!, maybe: (share = 0.5): boolean => next() < share };
}
type Chance = ReturnType<typeof chance>;

const NAMES = ['flour', 'water', 'dough', 'bread', 'toast', 'jam', 'butter', 'salt'];
type Parts = Pick<VizNetworkProps, 'directed' | 'node' | 'edge' | 'edgeLabelsOnFocus' | 'showEdgeLabels' | 'showNodeLabels'> & { edgePress?: VizNetworkProps['edgePress'] };

/** Nodes on a wide grid, so that no press can mean two of them; edges at random, some to a node that is not there. */
function shop(c: Chance) {
  const numbers = c.maybe(0.4);
  const spots = Array.from({ length: 12 }, (_, i) => ({ x: i % 4, y: Math.floor(i / 4) }));
  const items = NAMES.slice(0, c.upTo(NAMES.length + 1)).map((name, i) => ({ item: numbers ? i + 1 : name, group: c.pick(['raw', 'baked']), ...spots.splice(c.upTo(spots.length), 1)[0]! }));
  const all = [...items, { item: numbers ? 99 : 'elsewhere', x: 1, y: 1 }];
  const steps = Array.from({ length: items.length ? c.upTo(12) : 0 }, (_, i) => ({ step: numbers ? 100 + i : `s${i}`, from: c.pick(all), to: c.maybe(0.9) ? c.pick(items) : c.pick(all) }));
  const nodes = items.map((row): NetworkNode => ({ id: String(row.item), cell: row.item, x: row.x, y: row.y, row, label: `a ${row.item}` }));
  const edges = steps.map(({ step, from, to }): NetworkEdge => ({ source: String(from.item), target: String(to.item), sx: from.x, sy: from.y, tx: to.x, ty: to.y, label: `by ${step}`, row: { step, source: from.item, target: to.item } }));
  const key = () => c.pick(items).item;
  const own = !items.length || c.maybe(0.3) ? [] : [c.maybe() ? { viewId: 'v~items', field: 'item', kind: 'point', value: key() }
    : { viewId: 'v~items', field: 'item', kind: 'match', value: { values: [key(), key()], ...(c.maybe() && { exclude: true }) } }];
  const rows = [...own, ...(c.maybe(0.4) ? [{ viewId: 'shelf', field: 'group', kind: 'point', value: 'raw' }] : [])] as unknown as SelectionView[];
  return { items, nodes, edges, selection: selectionForView(rows, 'v~items'), domain: { x: [0, 3], y: [0, 2] } } as const;
}

const box = ({ shape }: NetworkNodeMark): ReactNode => <rect data-own="" width={'width' in shape ? shape.width : shape.r} height={1} />;
const SHAPES: readonly NonNullable<VizNetworkProps['node']>[] = [
  { shape: { r: 9 }, draw: box }, { shape: { width: 30, height: 16 }, draw: box },
  { shape: (node, { textScale }) => (node.id.length % 2 ? { r: 8 * textScale } : { width: 24, height: 12 }), draw: box },
];
function partsOf(c: Chance): Parts {
  return {
    ...(c.maybe(0.6) && { directed: true }), ...(c.maybe() && { edgePress: { field: 'step', emit() {} } }), ...(c.maybe(0.3) && { node: c.pick(SHAPES) }),
    ...(c.maybe(0.3) && { edge: ({ path }: NetworkEdgeMark) => <path data-own="" d={path} /> }),
    ...(c.maybe(0.3) && { edgeLabelsOnFocus: true }), ...(c.maybe(0.2) && { showEdgeLabels: true }), ...(c.maybe(0.3) && { showNodeLabels: true }),
  };
}

const placeOf = (mark: Element) => { const [x, y] = /\((.*),(.*)\)/.exec(mark.getAttribute('transform')!)!.slice(1).map(Number); return { clientX: x!, clientY: y! }; };
function press(svg: Element, at: { clientX: number; clientY: number }, keys = {}) {
  fireEvent.pointerDown(svg, { ...at, ...keys, pointerId: 1, isPrimary: true, button: 0 });
  fireEvent.pointerUp(svg, { ...at, ...keys, pointerId: 1, isPrimary: true, button: 0 });
}
const point = (svg: Element, at: { clientX: number; clientY: number }) => fireEvent.pointerMove(svg, { ...at, pointerId: 1, isPrimary: true });
const hold = (text: string | null) => (text ?? '').split(' ');
const PRESSES = [{}, {}, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }];

describe('beside the classic drawing, over 300 networks and mixes of the new parts', () => {
  it('stands, fades, selects and sends the same, and draws each new part when it is asked for and only then', () => {
    let drawnNew = 0, sentSame = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const c = chance(seed), { nodes, edges, selection, domain } = shop(c), parts = partsOf(c), why = `seed ${seed}`;
      const [was, now]: ChartEmission[][] = [[], []];
      const common = (sent: ChartEmission[]): VizNetworkProps => ({
        viewId: 'v', nodes, edges, keyField: 'item', selection, domain, onEmit: (emission) => sent.push(emission), walk: { field: 'source', emit: (emission) => sent.push(emission) },
      });
      const classic = render(<VizNetwork {...common(was!)} />).container.querySelector('svg')!;
      const chart = <VizNetwork {...common(now!)} {...parts} />;
      const svg = render(c.maybe() ? <StrictMode>{chart}</StrictMode> : chart).container.querySelector('svg')!;

      const isNew = Boolean(parts.directed ?? parts.edgePress ?? parts.node ?? parts.edge ?? parts.edgeLabelsOnFocus);
      expect(svg.getAttribute('role'), why).toBe(isNew ? 'application' : 'group');
      if (isNew) {
        drawnNew++;
        const kept = edges.filter(({ source, target }) => [source, target].every((end) => nodes.some(({ id }) => id === end)));
        expect(svg.querySelectorAll('[data-edge]'), why).toHaveLength(kept.length);
        expect(svg.querySelectorAll('[data-edge] [data-own]'), why).toHaveLength(parts.edge ? kept.length : 0);
        expect(svg.querySelectorAll('polygon'), why).toHaveLength(parts.directed && !parts.edge ? kept.length : 0);
        expect(svg.querySelectorAll('[data-node] [data-own]'), why).toHaveLength(parts.node ? nodes.length : 0);
        expect([...svg.querySelectorAll('.vzf-net-edge-label')].map((caption) => caption.textContent), why).toEqual(parts.showEdgeLabels ? kept.map(({ label }) => label) : []);
        expect(svg.querySelectorAll('.vzf-net-node-label'), why).toHaveLength(parts.showNodeLabels ? nodes.length : 0);
        // the whole chart is one tab stop
        expect(svg.parentElement!.querySelectorAll('[tabindex]'), why).toHaveLength(1);
        expect(svg.innerHTML, why).not.toMatch(/NaN|undefined|Infinity/);

        const before = new Map([...classic.querySelectorAll('[data-node]')].map((mark) => [mark.getAttribute('data-node'), mark]));
        for (const mark of svg.querySelectorAll('[data-node]')) {
          const same = before.get(mark.getAttribute('data-node'))!, at = placeOf(mark);
          expect([at.clientX, at.clientY], why).toEqual([Number(same.getAttribute('cx')), Number(same.getAttribute('cy'))]);
          expect(mark.querySelector('.vzf-dim') !== null, why).toBe(hold(same.getAttribute('class')).includes('vzf-dim'));
          if (!parts.node) for (const state of ['vzf-selected', 'vzf-excluded']) expect(mark.querySelector(`.${state}`) !== null, `${why} ${state}`).toBe(hold(same.getAttribute('class')).includes(state));
        }
        if (nodes.length) {
          // under the pointer both leave the same nodes bright
          const over = c.pick(nodes).id, faded = (box: Element) => [...box.querySelectorAll('[data-node]')].filter((mark) => mark.matches('.vzf-dim') || mark.querySelector('.vzf-dim')).map((mark) => mark.getAttribute('data-node'));
          fireEvent.mouseEnter(before.get(over)!);
          point(svg, placeOf(svg.querySelector(`[data-node="${over}"]`)!));
          expect(faded(svg), why).toEqual(faded(classic));
          const { id } = c.pick(nodes), keys = c.pick(PRESSES);
          fireEvent.click(before.get(id)!, keys);
          press(svg, placeOf(svg.querySelector(`[data-node="${id}"]`)!), keys);
          expect(now, why).toEqual(was);
          expect(was, why).toHaveLength(1);
          sentSame++;
        }
      }
      cleanup();
    }
    expect([drawnNew, sentSame].every((n) => n > 200)).toBe(true);
  });
});

/** Three nodes in a row and four edges: two alike, one to a node that is not there, one without a key. */
const nodes: NetworkNode[] = ['flour', 'dough', 'bread'].map((id, x) => ({ id, x, y: x % 2, row: { item: id } }));
const edge = (source: string, target: string, step: string | null): NetworkEdge => ({ source, target, sx: 0, sy: 0, tx: 2, ty: 0, label: `${source} to ${target}`, row: { step } });
const edges = [edge('flour', 'dough', 'mix'), edge('flour', 'dough', 'fold'), edge('dough', 'bread', 'bake')];
const chart = (props: Partial<VizNetworkProps>) => <VizNetwork viewId="v" keyField="item" nodes={nodes} edges={edges} directed {...props} />;
const svgOf = (container: Element) => container.querySelector('svg')!;
const middle = (path: string) => { const at = path.match(/-?[\d.]+/g)!.map(Number); const mid = (k: 0 | 1) => (at.length === 4 ? (at[k]! + at[k + 2]!) / 2 : (at[k]! + 2 * at[k + 2]! + at[k + 4]!) / 4); return { clientX: mid(0), clientY: mid(1) }; };
const lineAt = (svg: Element, i: number) => middle(svg.querySelectorAll('[data-edge]')[i]!.querySelector('.vzf-net-edge path, [data-own]')!.getAttribute('d')!);

describe('what makes the picture again', () => {
  it('is a new place, end, key, size or direction, and not a hover, the focus, a selection or an equal list', () => {
    const { container, rerender } = render(chart({}));
    const made = pictures(), svg = svgOf(container);
    point(svg, placeOf(svg.querySelector('[data-node="dough"]')!));
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    fireEvent.pointerLeave(svg);
    rerender(chart({ nodes: nodes.map((node) => ({ ...node, row: { ...node.row } })), edges: edges.map((each) => ({ ...each })) }));
    rerender(chart({ selection: selectionForView([{ viewId: 'v', field: 'item', kind: 'point', value: 'dough' }] as unknown as SelectionView[], 'v') }));
    expect(svg.querySelectorAll('.vzf-net-nodes .vzf-selected')).toHaveLength(1);
    expect(pictures()).toBe(made);
    for (const change of [{ width: 300 }, { width: 300, directed: false, edgeLabelsOnFocus: true }, { nodes: nodes.slice(1) }, { edges: edges.slice(1) }, { nodeRadius: 9 }]) {
      const count = pictures();
      rerender(chart(change));
      expect(pictures(), JSON.stringify(change)).toBe(count + 1);
    }
  });

  it('keeps a date by its moment', () => {
    const days = (hour = 0) => ['2026-03-01', '2026-03-02'].map((day, x): NetworkNode => ({ id: day, cell: new Date(Date.parse(day) + hour), x, y: 0 }));
    const { rerender, container } = render(chart({ nodes: days(), edges: [] }));
    const made = pictures();
    rerender(chart({ nodes: days(), edges: [] }));
    expect(pictures()).toBe(made);
    rerender(chart({ nodes: days(1), edges: [] }));
    expect(pictures()).toBe(made + 1);
    act(() => svgOf(container).focus());
    expect(live()).toContain('2026-03-01');
  });

  it('draws again only the marks whose state changed', () => {
    const drawn: string[] = [];
    const slots: Partial<VizNetworkProps> = {
      node: { shape: { r: 8 }, draw: ({ node, state }) => { drawn.push(node.id); return <circle r={state.pointed ? 9 : 8} />; } },
      edge: ({ edge: { row }, path, state }) => { drawn.push(String(row!['step'])); return <path data-own="" d={path} strokeWidth={state.pointed ? 3 : 1} />; },
    };
    const { container } = render(chart(slots));
    const svg = svgOf(container);
    expect(drawn.splice(0).sort()).toEqual(['bake', 'bread', 'dough', 'flour', 'fold', 'mix']);
    point(svg, lineAt(svg, 2));
    expect(drawn.splice(0)).toEqual(['bake']);
    fireEvent.pointerLeave(svg);
    expect(drawn.splice(0)).toEqual(['bake']);
    // over a node everything it does not touch fades, and that is a change of theirs
    point(svg, placeOf(svg.querySelector('[data-node="flour"]')!));
    expect(drawn.splice(0).sort()).toEqual(['bake', 'bread', 'flour']);
  });
});

describe('the captions of edges', () => {
  const captions = (container: Element) => [...container.querySelectorAll('.vzf-net-edge-label')].map((caption) => caption.textContent);

  it('stand on the one pointed at, on the one the keyboard is on, and on the selected ones', () => {
    const press = { field: 'step', emit: () => {} };
    const { container, rerender } = render(chart({ edgeLabelsOnFocus: true, edgePress: press }));
    const svg = svgOf(container);
    expect(captions(container)).toEqual([]);
    point(svg, lineAt(svg, 2));
    expect(captions(container)).toEqual(['dough to bread']);
    expect(svg.getAttribute('class')).toContain('vzf-net-press');
    fireEvent.pointerLeave(svg);
    expect(captions(container)).toEqual([]);
    act(() => svg.focus());
    fireEvent.keyDown(svg, { key: 'Home' });
    fireEvent.keyDown(svg, { key: 'ArrowRight' });
    expect(captions(container)).toEqual(['dough to bread']);
    act(() => svg.blur());
    const held = selectionForView([{ viewId: 'v', field: 'step', kind: 'match', value: { values: ['mix', 'bake'] } }] as unknown as SelectionView[], 'v');
    rerender(chart({ edgeLabelsOnFocus: true, edgePress: press, edgeSelection: held }));
    expect(captions(container)).toEqual(['flour to dough', 'dough to bread']);
    // without a press an edge is still pointed at, and the pointer does not promise one
    rerender(chart({ edgeLabelsOnFocus: true, edges: [...edges.slice(0, 2), { ...edges[2]!, label: ' ' }] }));
    point(svg, lineAt(svg, 2));
    expect([captions(container), svg.getAttribute('class')!.includes('vzf-net-press')]).toEqual([[], false]);
  });

  it('stand to the side of the middle that has room for them', () => {
    const sides = (props: Partial<VizNetworkProps>) => { const found = [...render(chart({ showEdgeLabels: true, ...props })).container.querySelectorAll('.vzf-net-edge-label')].map((caption) => caption.getAttribute('text-anchor')); cleanup(); return found; };
    const row = ['flour', 'water', 'dough', 'bread'].map((id, x): NetworkNode => ({ id, x, y: 0 }));
    expect(sides({ nodes: row, edges: [edge('flour', 'water', 'a'), edge('water', 'dough', 'b'), edge('dough', 'bread', 'c')] })).toEqual(['start', 'middle', 'end']);
  });

  it('are all there when all are asked for, whatever else is', () => {
    expect(captions(render(chart({ showEdgeLabels: true, edgeLabelsOnFocus: true })).container)).toHaveLength(3);
  });
});

it('dashes the lines the host asks for, and no other', () => {
  const { container } = render(chart({ edgeDashOf: ({ row }) => (row!['step'] === 'fold' ? '4 2' : undefined) }));
  expect([...container.querySelectorAll<SVGPathElement>('.vzf-net-edge path')].map((line) => line.style.strokeDasharray)).toEqual(['', '4 2', '']);
});

describe('the words', () => {
  const tooltip = (container: Element) => container.querySelector('g > title')?.textContent;

  it('say on the mark pointed at what it is and what a press does', () => {
    const { container, rerender } = render(chart({ onEmit: () => {}, walk: { field: 'source', emit: () => {} }, edgePress: { field: 'step', emit: () => {} }, colorOfNode: () => 'teal', colorOfEdge: () => 'teal', edgeDashOf: () => '4 2' }));
    const svg = svgOf(container);
    expect(tooltip(container)).toBeUndefined();
    point(svg, placeOf(svg.querySelector('[data-node="dough"]')!));
    expect(tooltip(container)).toBe('dough. 2 edges in, 1 out. · click to select or let go · alt-click for its neighbourhood');
    point(svg, lineAt(svg, 2));
    expect(tooltip(container)).toBe('Edge from dough to bread. · click to select or let go');
    expect(svg.querySelector('desc')!.textContent).toBe('view v: click a node to filter item; click it again to clear; alt-click (or alt+Enter) a node to select it and everything it links to; click an edge to filter step');
    rerender(chart({ ends: { source: 'uses', target: 'makes', labels: { source: 'ingredient', target: 'result' } } }));
    point(svg, lineAt(svg, 2));
    expect(tooltip(container)).toBe('Edge from dough to bread.');
    expect(svg.querySelector('desc')!.textContent).toBe('view v: click a node to filter item; click it again to clear');
  });

  it('name a date by its day, wherever a date key has no caption: tooltip, caption, screen and walk', () => {
    const days = ['2026-03-01', '2026-03-02', '2026-03-03'].map((day) => new Date(day));
    const dated = days.map((cell, x): NetworkNode => ({ id: String(cell), cell, x, y: 0, ...(x === 2 && { label: 'the last' }) }));
    const line = (a: number, b: number): NetworkEdge => ({ source: String(days[a]), target: String(days[b]), sx: 0, sy: 0, tx: 1, ty: 0 });
    let onScreen: () => MarkFrame | undefined = () => undefined;
    const walked = (seed: unknown) => selectionForView([{ viewId: 'v~steps', field: 'source', fields: ['source', 'target'], kind: 'neighbourhood', value: { seed, derivation: 'ego', hops: 1, ids: days } }] as unknown as SelectionView[], 'v');
    const given: Partial<VizNetworkProps> = {
      nodes: dated, edges: [line(0, 1), line(1, 2)], showNodeLabels: true, walk: { field: 'source', emit: () => {}, question: { derivation: 'path' } },
      screen: { attach(get) { onScreen = get; return () => {}; } },
    };
    const { container, rerender } = render(chart({ ...given, selection: walked(days[0]) }));
    const svg = svgOf(container);
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 420, 340));
    expect([...svg.querySelectorAll('.vzf-net-node-label')].map((caption) => caption.textContent)).toEqual(['2026-03-01', '2026-03-02', 'the last']);
    point(svg, placeOf(svg.querySelectorAll('[data-node]')[1]!));
    expect(tooltip(container)).toBe('2026-03-02. 1 edge in, 1 out. · alt-click for the path from 2026-03-01');
    rerender(chart({ ...given, showNodeLabels: false, selection: walked('a day that is gone') }));
    expect(tooltip(container)).toContain('for the path from a day that is gone');
    expect((onScreen()!.marks as readonly { label: string }[]).map(({ label }) => label)).toEqual(['2026-03-01', '2026-03-02', '2026-03-03']);
  });

  it('reach the assistant with the counts, the direction in the words of the relation, and what can be done', () => {
    const context = createDashboardContext({ includeValues: true, hoverKeys: true });
    const show = (props: Partial<VizNetworkProps>) => <DashboardContextProvider context={context}>{chart(props)}</DashboardContextProvider>;
    const seen = () => JSON.stringify(context.read());
    const { rerender, container } = render(show({ ends: { source: 'uses', target: 'makes', labels: { source: 'ingredient', target: 'result' } }, edgePress: { field: 'step', emit: () => {} } }));
    expect(seen()).toMatch(/ingredient/);
    expect(seen()).toContain('"actions":["hover","select"]');
    // what the pointer is on is said by its key; over an edge nothing is
    const svg = svgOf(container);
    point(svg, placeOf(svg.querySelector('[data-node="dough"]')!));
    expect(seen()).toContain('"hoveredKeys":["dough"]');
    point(svg, lineAt(svg, 2));
    expect(seen()).not.toContain('"dough"]');
    rerender(show({ walk: { field: 'source', emit: () => {} } }));
    expect(seen()).toContain('"actions":["hover","walk"]');
    rerender(show({ nodes: [], edges: [] }));
    expect(seen()).toContain('"actions":[]');
    rerender(show({ edges: [edge('flour', 'dough', 'mix'), edge('flour', 'dough', 'mix')], edgePress: { field: 'step', emit: () => {} } }));
    expect(seen()).toContain('two edge rows hold');
  });

  it('count what is not drawn: a node with no place, an edge to a node that is not on the frame, an edge with no key', () => {
    const { container } = render(chart({
      nodes: [...nodes, { id: 'jam', x: NaN, y: 0, row: { item: 'jam' } }], edges: [...edges, edge('bread', 'shop', 'sell'), edge('flour', 'bread', null)], edgePress: { field: 'step', emit: () => {} },
    }));
    const said = container.textContent;
    expect(said).toContain('Not drawn: 1 node with no place, 1 edge to a node that is not in the table.');
    // what the drawing shows anyway is not written over it
    expect(said).not.toMatch(/4 nodes|3 nodes and|Each edge points/);
    expect(said).toContain('1 edge has no step, so it cannot be selected.');
    expect(container.querySelectorAll('[data-edge]')).toHaveLength(4);
    cleanup();
    expect(render(chart({ edges: [edge('flour', 'bread', null), edge('flour', 'dough', null), edges[0]!], edgePress: { field: 'step', emit: () => {} } })).container.textContent).toContain('2 edges have no step, so they cannot be selected.');
  });

  it('take a row whose key cell is empty as a node or an end with no key, also when its text spells the empty cell', () => {
    const row = (item: string | null, id: string, x: number): NetworkNode => ({ id, x, y: 0, row: { item } });
    const { container } = render(chart({
      nodes: [row('flour', 'flour', 0), row(null, 'null', 1), row('null', 'null', 2)], className: 'mine', showNodeLabels: true,
      edges: [{ ...edge('flour', 'null', 'mix'), row: { source: 'flour', target: null } }, { ...edge('flour', 'null', 'fold'), row: { source: 'flour', target: 'null' } }],
    }));
    expect(container.textContent).toContain('Not drawn: 1 node with no key, 1 edge with an end missing.');
    expect([container.querySelectorAll('[data-node]').length, container.querySelectorAll('[data-edge]').length]).toEqual([2, 1]);
    expect(svgOf(container).getAttribute('class')).toMatch(/ mine$/);
  });

  it('say why there is no network at all', () => {
    const { container } = render(chart({ edges: [edges[0]!, edges[0]!], edgePress: { field: 'step', emit: () => {} } }));
    expect(container.querySelector('[role=status]')!.textContent).toBe('this network cannot be drawn: two edge rows hold the text "mix" in column "step", and a key names one edge; keep one row for each key');
    expect(container.querySelector('svg')).toBeNull();
  });
});

describe('a gesture on an edge', () => {
  it('sends its key in the edges voice, adds with Shift, and says so when it has none', () => {
    const [sent, ofNodes]: ChartEmission[][] = [[], []];
    const { container } = render(chart({ edges: [edges[0]!, edge('dough', 'bread', null)], onEmit: (emission) => ofNodes!.push(emission), edgePress: { field: 'step', emit: (emission) => sent!.push(emission) } }));
    const svg = svgOf(container);
    press(svg, lineAt(svg, 0));
    press(svg, lineAt(svg, 0), { shiftKey: true });
    expect(sent).toEqual([{ rawValue: 'mix', encoding: { kind: 'point', field: 'step' } }, { rawValue: { values: ['mix'] }, encoding: { kind: 'match', field: 'step' } }]);
    press(svg, lineAt(svg, 1));
    expect(sent).toHaveLength(2);
    expect(live()).toContain('This edge has no step, so it cannot be selected.');
    press(svg, { clientX: 3, clientY: 3 }, { shiftKey: true });
    expect([sent, ofNodes]).toEqual([expect.objectContaining({ length: 2 }), []]);
  });

  it('counts from 11 px beside the line, and no further than 12', () => {
    const sent: ChartEmission[] = [];
    const { container } = render(chart({ nodes: [{ id: 'flour', x: 0, y: 0 }, { id: 'bread', x: 9, y: 0 }], edges: [edge('flour', 'bread', 'mix')], edgePress: { field: 'step', emit: (emission) => sent.push(emission) } }));
    const { clientX, clientY } = lineAt(svgOf(container), 0);
    press(svgOf(container), { clientX, clientY: clientY + 13 });
    expect(sent).toHaveLength(0);
    press(svgOf(container), { clientX, clientY: clientY + 11 });
    expect(sent).toHaveLength(1);
  });

  it('starts a set of its own when the edges hold a selection on another column, and an added press on nothing lets nothing go', () => {
    const sent: ChartEmission[] = [];
    const held = selectionForView([{ viewId: 'v', field: 'minutes', kind: 'point', value: 5 }] as unknown as SelectionView[], 'v');
    const { container } = render(chart({ edgeSelection: held, edgePress: { field: 'step', emit: (emission) => sent.push(emission) } }));
    const svg = svgOf(container);
    press(svg, lineAt(svg, 2), { shiftKey: true });
    press(svg, { clientX: 3, clientY: 3 }, { shiftKey: true });
    expect(sent).toEqual([{ rawValue: { values: ['bake'] }, encoding: { kind: 'match', field: 'step' } }]);
    press(svg, { clientX: 3, clientY: 3 });
    expect(sent.slice(1)).toEqual([{ rawValue: null, encoding: { kind: 'point', field: 'step' } }]);
  });

  it('takes one out of a set that leaves edges out, and draws those as left out', () => {
    const sent: ChartEmission[] = [];
    const held = selectionForView([{ viewId: 'v', field: 'step', kind: 'match', value: { values: ['mix'], exclude: true } }] as unknown as SelectionView[], 'v');
    const { container } = render(chart({ edgeSelection: held, edgePress: { field: 'step', emit: (emission) => sent.push(emission) } }));
    const svg = svgOf(container);
    expect([...svg.querySelectorAll('.vzf-net-edge')].map((line) => line.getAttribute('class'))).toEqual(['vzf-net-edge vzf-excluded', 'vzf-net-edge', 'vzf-net-edge']);
    press(svg, lineAt(svg, 2), { shiftKey: true });
    expect(sent).toEqual([{ rawValue: { values: ['mix', 'bake'], exclude: true }, encoding: { kind: 'match', field: 'step' } }]);
  });

  it('draws no edge as selected for a list that is left out by an end: nobody picked all the others', () => {
    const { container, rerender } = render(chart({}));
    const marked = (value: object) => {
      rerender(chart({ edgeSelection: selectionForView([{ viewId: 'v', field: 'source', kind: 'match', value }] as unknown as SelectionView[], 'v') }));
      return [...svgOf(container).querySelectorAll('.vzf-net-edge')].map((line) => line.classList.contains('vzf-selected'));
    };
    expect(marked({ values: ['flour'] })).toEqual([true, true, false]);
    expect(marked({ values: ['flour'], exclude: true })).toEqual([false, false, false]);
  });

  it('sends nothing for a node when the chart has no voice', () => {
    const { container } = render(chart({}));
    const svg = svgOf(container);
    press(svg, placeOf(svg.querySelector('[data-node="dough"]')!));
    press(svg, placeOf(svg.querySelector('[data-node="dough"]')!), { altKey: true });
    expect(svg.querySelectorAll('.vzf-selected')).toHaveLength(0);
  });
});

describe('a selection the gesture did not make', () => {
  const own = (...clauses: readonly object[]) => selectionForView(clauses as unknown as SelectionView[], 'v');
  const item = (value: unknown, kind: 'point' | 'match' = 'point') => ({ rawValue: value, encoding: { kind, field: 'item' } });

  it('on another column of the nodes is never mixed into a press, and marks no node as left out', () => {
    const sent: ChartEmission[] = [];
    const onEmit = (emission: ChartEmission) => sent.push(emission);
    const { container, rerender } = render(chart({ onEmit, selection: own({ viewId: 'v', field: 'group', kind: 'match', value: { values: ['raw', 'flour'] } }) }));
    const svg = svgOf(container), at = (id: string) => placeOf(svg.querySelector(`[data-node="${id}"]`)!);
    press(svg, at('dough'), { shiftKey: true });
    rerender(chart({ onEmit, selection: own({ viewId: 'v', field: 'group', kind: 'point', value: 'flour' }) }));
    press(svg, at('flour'));
    expect(sent).toEqual([item({ values: ['dough'] }, 'match'), item('flour')]);
    rerender(chart({ onEmit, selection: own({ viewId: 'v', field: 'group', kind: 'match', value: { values: ['flour'], exclude: true } }) }));
    expect(svg.querySelectorAll('.vzf-excluded')).toHaveLength(0);
    press(svg, at('flour'));
    expect(sent.at(-1)).toEqual(item('flour'));
  });

  const walk = (viewId: string) => ({ viewId, field: 'source \u2194 target', fields: ['source', 'target'], kind: 'neighbourhood', value: { seed: 'flour', derivation: 'ego', hops: 1, ids: ['flour', 'dough'] } });
  const cleared = { rawValue: null, encoding: { kind: 'neighbourhood', field: 'source' } };

  it('is a walk: Delete lets go of it with one emission, wherever the host lets the drawing read it', () => {
    const folds: Partial<VizNetworkProps>[] = [
      { selection: own(walk('v~steps')) }, // one fold: the walk is another address's
      { selection: own(walk('v')) }, // one address for everything
      { selection: own(walk('v~steps')), edgeSelection: selectionForView([walk('v~steps')] as unknown as SelectionView[], 'v~steps') },
    ];
    for (const fold of folds) {
      const sent: ChartEmission[] = [], voice = (emission: ChartEmission) => { sent.push(emission); };
      const { container } = render(chart({ ...fold, onEmit: voice, walk: { field: 'source', emit: voice }, edgePress: { field: 'step', emit: voice } }));
      const svg = svgOf(container);
      expect(svg.querySelectorAll('.vzf-net-nodes .vzf-dim')).toHaveLength(1);
      act(() => svg.focus());
      fireEvent.keyDown(svg, { key: 'Delete' });
      press(svg, { clientX: 3, clientY: 3 });
      expect(sent).toEqual([cleared, cleared]);
      cleanup();
    }
  });

  it('is a walk somebody else holds: the edges have a fold of their own and nothing in it, so there is nothing to let go of', () => {
    const sent: ChartEmission[] = [], voice = (emission: ChartEmission) => { sent.push(emission); };
    const { container } = render(chart({ selection: own(walk('shelf')), edgeSelection: own(), onEmit: voice, walk: { field: 'source', emit: voice } }));
    press(svgOf(container), { clientX: 3, clientY: 3 });
    expect(sent).toEqual([]);
  });
});

describe('the host draws', () => {
  it('a throwing drawing or shape as the plain one, says how many, tells the host once, and tries again with another', () => {
    const told: unknown[] = [];
    vi.stubGlobal('reportError', (error: unknown) => told.push(error));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const Broken = ({ node }: { readonly node: NetworkNode }): ReactNode => { throw new Error(`no price for ${node.id}`); };
    const paint = ({ node }: NetworkNodeMark): ReactNode => { if (node.id === 'flour') throw new Error('no picture'); return node.id === 'dough' ? <Broken node={node} /> : <circle data-own="" r={8} />; };
    const { container, rerender } = render(chart({ node: { shape: { r: 8 }, draw: paint }, edge: () => { throw new Error('no line'); } }));
    const own = () => container.querySelectorAll('[data-own]').length;
    expect([own(), container.querySelectorAll('.vzf-dot').length, container.querySelectorAll('.vzf-net-edge').length]).toEqual([1, 2, 3]);
    expect(container.textContent).toMatch(/2 nodes have the plain drawing, because their own threw "?no (picture|price for dough)/);
    expect(container.textContent).toMatch(/3 edges have the plain drawing, because their own threw "?no line/);
    const fromChart = () => told.filter((error) => /no (picture|price|line)/.test(String(error)));
    expect(fromChart().length).toBeGreaterThanOrEqual(2);
    const once = fromChart().length;
    act(() => svgOf(container).focus());
    expect(fromChart()).toHaveLength(once);
    rerender(chart({ node: { shape: { r: 8 }, draw: () => <circle data-own="" r={8} /> } }));
    expect([own(), container.textContent!.includes('plain drawing')]).toEqual([3, false]);
    // a new node is another try, with the same drawing
    const picky = { shape: { r: 8 }, draw: ({ node }: NetworkNodeMark) => <Price node={node} /> };
    const Price = ({ node }: { readonly node: NetworkNode }): ReactNode => { if (!node.category) throw new Error('no price'); return <circle data-own="" r={8} />; };
    rerender(chart({ node: picky }));
    expect(own()).toBe(0);
    rerender(chart({ node: picky, nodes: nodes.map((node, i) => (i ? node : { ...node, category: 'raw' })) }));
    expect([own(), container.querySelectorAll('.vzf-dot').length]).toEqual([1, 2]);
    // the shape: one that throws, and one that is no size, is that node's own trouble
    rerender(chart({ node: { shape: ({ id }) => { if (id === 'flour') throw new Error('not measured'); return { r: 8 }; }, draw: () => <circle data-own="" r={8} /> } }));
    expect([own(), container.querySelectorAll('.vzf-dot').length]).toEqual([2, 1]);
    expect(container.textContent).toMatch(/1 node has the plain drawing, because its own threw "?not measured/);
    for (const shape of [{ r: 0 }, { r: NaN }, { width: 10, height: 10_001 }, { width: -1, height: 5 }]) {
      rerender(chart({ node: { shape, draw: () => <circle data-own="" r={8} /> } }));
      expect([own(), container.textContent!.includes('a size is above 0 and at most 10000')]).toEqual([0, true]);
    }
    vi.stubGlobal('reportError', undefined);
  });

  it('gets the mark, its place, its state and the size of the text, and takes its press on the whole shape', () => {
    const marks: NetworkNodeMark[] = [], sent: ChartEmission[] = [];
    const { container } = render(<TextScale.Provider value={1.5}>{chart({ onEmit: (emission) => sent.push(emission), node: { shape: (_node, { textScale }) => ({ width: 60 * textScale, height: 20 }), draw: (mark) => { marks.push(mark); return null; } } })}</TextScale.Provider>);
    const svg = svgOf(container);
    expect(marks[1]).toEqual({ node: nodes[1], x: expect.any(Number), y: expect.any(Number), shape: expect.objectContaining({ width: 90, height: 20 }), edgeCount: 3, edgesIn: 2, edgesOut: 1, textScale: 1.5, channels: {},
      state: { selected: false, excluded: false, reached: false, pointed: false, focused: false, dimmed: false } });
    const at = placeOf(svg.querySelector('[data-node="flour"]')!);
    press(svg, { clientX: at.clientX - 40, clientY: at.clientY });
    expect(sent).toEqual([{ rawValue: 'flour', encoding: { kind: 'point', field: 'item' } }]);
    expect(svg.querySelectorAll('.vzf-net-ring')).toHaveLength(0);
    act(() => svg.focus());
    expect(svg.querySelectorAll('.vzf-net-ring')).toHaveLength(1);
    expect(svg.querySelector('rect.vzf-net-ring')!.getAttribute('width')).toBe('96');
  });
});

describe('under the pointer and the keyboard', () => {
  it('a node keeps every line that touches it bright, in and out, and a line fades nothing', () => {
    const { container } = render(chart({ edges: [...edges, edge('flour', 'bread', 'sell')] }));
    const svg = svgOf(container), dim = () => [...svg.querySelectorAll('[data-edge]')].flatMap((line, i) => (line.querySelector('.vzf-dim') ? [i] : []));
    point(svg, placeOf(svg.querySelector('[data-node="dough"]')!));
    expect(dim()).toEqual([3]);
    point(svg, lineAt(svg, 2));
    expect(dim()).toEqual([]);
    // the node the keyboard is on does the same, and yields to the pointer
    fireEvent.pointerLeave(svg);
    act(() => svg.focus());
    expect(dim()).toEqual([3]);
    point(svg, placeOf(svg.querySelector('[data-node="flour"]')!));
    expect(dim()).toEqual([2]);
  });
});

describe('the frame', () => {
  const view = (props: Partial<VizNetworkProps>) => { const text = svgOf(render(chart(props)).container).getAttribute('viewBox')!; cleanup(); return text; };

  it('is the box of the chart, or a larger one of the same proportions when a mark reaches past it', () => {
    expect(view({ edgeLabelsOnFocus: true })).toBe('0 0 420 340');
    expect(view({ width: 0, height: 0 })).toBe('0 0 0 0');
    const [x, , w, h] = view({ node: { shape: { width: 200, height: 40 }, draw: () => null } }).split(' ').map(Number);
    expect(x).toBeLessThan(0);
    expect(w).toBeGreaterThan(420);
    expect(w! / h!).toBeCloseTo(420 / 340, 3);
    // the ring of the keyboard has its room too: 3 px outside the node, and 2 px wide
    const { container } = render(chart({ node: { shape: { r: 60 }, draw: () => null } }));
    const left = Math.min(...[...container.querySelectorAll('[data-node]')].map((mark) => placeOf(mark).clientX)) - 65;
    expect(Number(svgOf(container).getAttribute('viewBox')!.split(' ')[0])).toBeLessThanOrEqual(left + 0.01);
    cleanup();
    // around a box too, and there to each side by its own half
    const wide = svgOf(render(chart({ edges: [], node: { shape: { width: 120, height: 8 }, draw: () => null } })).container);
    const [flour, bread] = [wide.querySelector('[data-node="flour"]')!, wide.querySelector('[data-node="bread"]')!].map((mark) => placeOf(mark).clientX);
    const [from, , across] = wide.getAttribute('viewBox')!.split(' ').map(Number);
    expect([from, from! + across!]).toEqual([expect.closeTo(flour! - 65, 1), expect.closeTo(bread! + 65, 1)]);
    cleanup();
    const tall = svgOf(render(chart({ edges: [], node: { shape: { width: 8, height: 200 }, draw: () => null } })).container);
    const rows = [...tall.querySelectorAll('[data-node]')].map((mark) => placeOf(mark).clientY);
    const [, above, , down] = tall.getAttribute('viewBox')!.split(' ').map(Number);
    expect([above, above! + down!]).toEqual([expect.closeTo(Math.min(...rows) - 105, 1), expect.closeTo(Math.max(...rows) + 105, 1)]);
  });

  it('leads a line around a box in its way, and straight on under a dot', () => {
    const row = ['flour', 'dough', 'bread'].map((id, x): NetworkNode => ({ id, x, y: 0 }));
    const line = (props: Partial<VizNetworkProps>) => { const d = render(chart({ nodes: row, edges: [edge('flour', 'bread', 'mix')], ...props })).container.querySelector('.vzf-net-edge path')!.getAttribute('d')!; cleanup(); return d.match(/-?[\d.]+/g)!.length; };
    expect(line({})).toBe(4);
    expect(line({ node: { shape: { width: 60, height: 30 }, draw: () => null } })).toBeGreaterThan(4);
  });

  it('is drawn on a server, a throwing drawing too', () => {
    const html = renderToString(chart({ node: { shape: { r: 8 }, draw: () => { throw new Error('no picture'); } } }));
    expect(html.match(/vzf-dot/g)).toHaveLength(3);
    expect(html).toContain('role="application"');
  });

  it('answers where a node and an edge are, and which nodes are on screen, also after a port is changed', () => {
    const [ofNodes, ofEdges] = [locatePort(), locatePort()];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 420, 340));
    const why = (port: LocatePort, id: string) => { const place = port.locate({ kind: 'mark', mark: { by: 'row', id } }); return place.found || place.reason; };
    let onScreen: () => MarkFrame | undefined = () => undefined;
    const reader: MarkScreen = { attach(get) { onScreen = get; return () => {}; } };
    const props = { showNodeLabels: true, locate: ofNodes, screen: reader, edgePress: { field: 'step', emit: () => {}, locate: ofEdges } };
    const { container, rerender } = render(chart(props));
    expect(why(ofNodes, 'dough')).toBe(true);
    expect(why(ofEdges, 'bake')).toBe(true);
    const read = () => (onScreen()!.marks as readonly { label: string }[]).map(({ label }) => label);
    const facts = () => (onScreen()!.marks as readonly { measure: number; outline: unknown }[]).map(({ measure, outline }) => [measure, outline]);
    expect(facts()).toEqual([[2, 'none'], [3, 'none'], [1, 'none']]);
    expect(read()).toEqual(['flour', 'dough', 'bread']);
    expect(why(ofNodes, 'cake')).toBe('no-mark');
    const next = locatePort();
    rerender(chart({ ...props, locate: next }));
    expect(why(next, 'dough')).toBe(true);
    rerender(chart({ ...props, locate: next, selection: selectionForView([{ viewId: 'v', field: 'item', kind: 'match', value: { values: ['dough'], exclude: true } }] as unknown as SelectionView[], 'v') }));
    expect(why(next, 'dough')).toBe(true);
    expect(why(ofNodes, 'dough')).toBe('not-mounted');
    expect(container.querySelectorAll('.vzf-excluded')).toHaveLength(1);
    expect(facts()).toEqual([[2, 'none'], [3, 'excluded'], [1, 'none']]);
    rerender(chart({ ...props, nodes: [{ ...nodes[0]!, label: ' ' }, { ...nodes[1]!, label: 'Dough' }, nodes[2]!] }));
    expect([read(), [...container.querySelectorAll('.vzf-net-node-label')].map((caption) => caption.textContent)]).toEqual([['flour', 'Dough', 'bread'], ['Dough', 'bread']]);
    rerender(chart({ ...props, showNodeLabels: false }));
    expect(read()).toHaveLength(3);
  });

  it('follows a new list of nodes without a mark of the old one', () => {
    const { container, rerender } = render(chart({}));
    const svg = svgOf(container);
    point(svg, placeOf(svg.querySelector('[data-node="bread"]')!));
    rerender(chart({ nodes: nodes.slice(0, 1), edges: [] }));
    expect(container.querySelector('g > title')).toBeNull();
    point(svg, placeOf(svg.querySelector('[data-node="flour"]')!));
    expect(container.querySelector('g > title')!.textContent).toBe('flour. 0 edges in, 0 out.');
    rerender(chart({ edges: edges.slice(0, 1) }));
    point(svg, lineAt(svg, 0));
    rerender(chart({ edges: [] }));
    expect(container.querySelector('g > title')).toBeNull();
  });
});
