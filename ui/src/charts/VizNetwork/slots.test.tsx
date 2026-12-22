// @vitest-environment jsdom
/**
 * WHAT A HOST'S OWN DRAWING OR SHAPE CAN DO WRONG, and that the chart stands and tells the truth about it.
 *
 * | the host's function                        | the chart                                                     |
 * |--------------------------------------------|---------------------------------------------------------------|
 * | answers something React cannot draw        | draws that mark plain, says how many, tells the host the first |
 * | answers a shape with getters, or a place   | takes the sizes and nothing else                              |
 * | throws for a node that is not drawn        | was never asked                                               |
 * | throws where a layout finds the places     | was asked for every node with a key, and says each cause once  |
 * | throws another error for each mark         | says and hands on the first of those that still stand         |
 * | throws a new error each time it is asked   | keeps the first one it threw, and hands that on once          |
 */
import { createElement, StrictMode, type ReactNode } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layered, type NetworkLayout } from 'vizfootprint/analysis';
import { autoLayout, VizNetwork, type NetworkNode, type NetworkNodeMark, type VizNetworkProps } from '../VizNetwork.js';

const told: unknown[] = [];
beforeEach(() => {
  vi.stubGlobal('reportError', (error: unknown) => told.push(error));
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); told.length = 0; });

const nodes: NetworkNode[] = ['flour', 'dough', 'bread'].map((id, x) => ({ id, x, y: x % 2, row: { item: id } }));
const edges = [['flour', 'dough'], ['dough', 'bread']].map(([source, target]) => ({ source: source!, target: target!, sx: 0, sy: 0, tx: 2, ty: 0 }));
const chart = (props: Partial<VizNetworkProps>) => <VizNetwork viewId="v" keyField="item" nodes={nodes} edges={edges} directed {...props} />;
const places = (container: Element) => [...container.querySelectorAll('[data-node]')].map((mark) => mark.getAttribute('transform'));
const dot = () => <circle data-own="" r={8} />;

const UNDRAWABLE: readonly (readonly [string, () => unknown])[] = [
  ['an object', () => ({})], ['a date', () => new Date(0)], ['a list with an object', () => [{}]], ['an element of no component', () => createElement(undefined as never)],
];

describe.each(UNDRAWABLE)('a drawing that answers %s', (_what, answer) => {
  it.each([[false], [true]])('is replaced by the plain one, for nodes and for edges, in strict mode: %s', (strict) => {
    const show = (props: Partial<VizNetworkProps>) => render(strict ? <StrictMode>{chart(props)}</StrictMode> : chart(props)).container;
    const draw = answer as () => ReactNode;
    const ofNodes = show({ node: { shape: { r: 6 }, draw } });
    expect([ofNodes.querySelectorAll('.vzf-dot').length, ofNodes.querySelectorAll('.vzf-net-edge').length]).toEqual([3, 2]);
    expect(ofNodes.textContent).toContain('3 nodes have the plain drawing, because their own threw');
    cleanup();
    const ofEdges = show({ edge: draw });
    expect([ofEdges.querySelectorAll('.vzf-dot').length, ofEdges.querySelectorAll('.vzf-net-edge').length]).toEqual([3, 2]);
    expect(ofEdges.textContent).toContain('2 edges have the plain drawing, because their own threw');
  });
});

describe('a shape', () => {
  it('is read by its sizes only: a measured rectangle keeps the node in its place, and getters are sizes too', () => {
    const plain = render(chart({ node: { shape: { width: 40, height: 20 }, draw: dot } })).container.innerHTML;
    cleanup();
    class Measured { get x() { return 0; } get y() { return 0; } get width() { return 40; } get height() { return 20; } }
    for (const shape of [new Measured(), { x: 0, y: 0, width: 40, height: 20 }]) {
      for (const given of [shape, () => shape]) {
        expect(render(chart({ node: { shape: given, draw: dot } })).container.innerHTML).toBe(plain);
        cleanup();
      }
    }
    class Round { get x() { return 0; } get r() { return 9; } }
    const round = places(render(chart({ node: { shape: new Round(), draw: dot } })).container);
    cleanup();
    expect(round).toEqual(places(render(chart({})).container));
  });

  it('is asked only for the nodes that are drawn, so the note counts no other', () => {
    const asked: string[] = [];
    const shape = ({ id }: NetworkNode) => { asked.push(id); if (id === 'jam' || id === 'null') throw new Error('not measured'); return { r: 8 }; };
    const more: NetworkNode[] = [...nodes, { id: 'jam', x: NaN, y: 0, row: { item: 'jam' } }, { id: 'null', x: 1, y: 1, row: { item: null } }];
    const { container } = render(chart({ nodes: more, node: { shape, draw: dot } }));
    expect(container.querySelectorAll('[data-own]')).toHaveLength(3);
    expect(container.textContent).toContain('Not drawn: 1 node with no key, 1 node with no place.');
    expect(container.textContent).not.toContain('plain drawing');
    expect([[...new Set(asked)], told]).toEqual([['flour', 'dough', 'bread'], []]);
  });
});

describe('a shape, where a layout finds the places', () => {
  // no node has a position yet, and the last one has no key
  const loose: NetworkNode[] = [...nodes, { id: 'null', x: 1, y: 1, row: { item: null } }].map((node) => ({ ...node, x: NaN, y: NaN }));
  const said = (container: Element) => [...container.querySelectorAll('.vzf-net-notes text, .vzf-chart-refusal')].map(({ textContent }) => textContent).join(' ');
  const draw = (shape: (node: NetworkNode) => { readonly r: number }, layout: NetworkLayout = layered) =>
    render(chart({ nodes: loose, node: { shape, draw: dot }, layout: autoLayout(layout) })).container;

  it('is asked for every node that has a key and for no other, and the layout gets its size', () => {
    const asked: string[] = [], sizes: unknown[] = [];
    const container = draw(({ id }) => { asked.push(id); return { r: 8 + asked.length }; }, { name: 'counted', place: (input) => { sizes.push(...input.nodes.map(({ width }) => width)); return layered.place(input); } });
    expect([asked, sizes]).toEqual([['flour', 'dough', 'bread'], [18, 20, 22]]);
    expect(container.querySelectorAll('[data-own]')).toHaveLength(3);
    expect(said(container)).toContain('Not drawn: 1 node with no key.');
  });

  it('that throws is said once, also when the layout has no place for its node or no map at all', () => {
    const shape = ({ id }: NetworkNode) => { if (id === 'bread') throw new Error('not measured'); return { r: 8 }; };
    expect(said(draw(shape)).match(/not measured/g)).toHaveLength(1);
    expect(told).toHaveLength(1);
    cleanup();
    const without = said(draw(shape, { name: 'short', place: (input) => layered.place(input).map((place, i) => (i === 2 ? null : place)) }));
    expect(without).toContain('1 node with no place');
    expect(without).not.toContain('plain drawing');
    cleanup();
    const none = draw(shape, { name: 'spiral', place: () => { throw new Error('too many turns'); } });
    expect(none.textContent).toBe('this network cannot be drawn: the layout "spiral" stopped: too many turns');
    expect(none.querySelectorAll('[role=status]')).toHaveLength(1);
  });
});

describe('when each mark throws an error of its own', () => {
  const fails = (...ids: readonly string[]) => ({ shape: { r: 8 }, draw: ({ node }: NetworkNodeMark) => { if (ids.includes(node.id)) throw new Error(`bad ${node.id}`); return dot(); } });

  it('the first is the one that is said and handed on, for nodes and for edges, and it is handed on once', () => {
    const edge: VizNetworkProps['edge'] = ({ edge: { source } }) => { throw new Error(`no line from ${source}`); };
    const { container, rerender } = render(chart({ node: fails('flour', 'dough', 'bread'), edge }));
    expect(container.textContent).toMatch(/3 nodes have the plain drawing, because their own threw "?bad flour/);
    expect(container.textContent).toMatch(/2 edges have the plain drawing, because their own threw "?no line from flour/);
    expect(told.map((error) => (error as Error).message)).toEqual(['bad flour', 'no line from flour']);
    rerender(chart({ node: fails('flour', 'dough', 'bread'), edge, width: 300 }));
    expect(told).toHaveLength(2);
  });

  it('a hover, which asks a drawing again, changes nothing: not which one is first, and not how often the host is told', () => {
    let asked = 0;
    const draw = ({ node }: NetworkNodeMark) => { asked += 1; throw new Error(`bad ${node.id}, try ${asked}`); };
    const { container } = render(chart({ node: { shape: { r: 8 }, draw } }));
    const svg = container.querySelector('svg')!;
    for (const key of ['End', 'Home', 'End', 'Home']) fireEvent.keyDown(svg, { key });
    expect(asked).toBeGreaterThan(nodes.length);
    expect(container.textContent).toContain('bad flour, try 1');
    expect(told.map((error) => (error as Error).message)).toEqual(['bad flour, try 1']);
  });

  it('a mark that draws again takes out its own error and no other one', () => {
    const draw = ({ node }: NetworkNodeMark) => { if (!node.category) throw new Error(`bad ${node.id}`); return dot(); };
    const node = { shape: { r: 8 }, draw };
    const mended = (...ids: readonly string[]) => chart({ node, nodes: nodes.map((each) => (ids.includes(each.id) ? { ...each, category: 'raw' } : each)) });
    const { container, rerender } = render(mended());
    rerender(mended('bread'));
    expect(container.textContent).toMatch(/2 nodes have the plain drawing, because their own threw "?bad flour/);
    rerender(mended('bread', 'flour'));
    expect(container.textContent).toMatch(/1 node has the plain drawing, because its own threw "?bad dough/);
    expect(told.map((error) => (error as Error).message)).toEqual(['bad flour', 'bad dough']);
  });

  it('a mark that draws again takes its error with it, also an error that equals nothing', () => {
    const bad = new Map<string, unknown>([['flour', NaN], ['bread', new Error('bad bread')]]);
    const draw = ({ node }: NetworkNodeMark) => { if (!node.category) { const error = bad.get(node.id); if (error !== undefined) throw error; } return dot(); };
    const node = { shape: { r: 8 }, draw };
    const { container, rerender } = render(chart({ node }));
    expect(container.textContent).toContain('2 nodes have the plain drawing, because their own threw "NaN"');
    rerender(chart({ node, nodes: nodes.map((each) => (each.id === 'flour' ? { ...each, category: 'raw' } : each)) }));
    expect(container.textContent).toMatch(/1 node has the plain drawing, because its own threw "?bad bread/);
  });
});
