// @vitest-environment jsdom
/**
 * WHAT A HOST'S OWN DRAWING OR SHAPE CAN DO WRONG, and that the chart stands and tells the truth about it.
 *
 * | the host's function                        | the chart                                                     |
 * |--------------------------------------------|---------------------------------------------------------------|
 * | answers something React cannot draw        | draws that mark plain, says how many, tells the host the first |
 * | answers a shape with getters, or a place   | takes the sizes and nothing else                              |
 * | throws for a node that is not drawn        | was never asked                                               |
 * | throws another error for each mark         | says and hands on the first of those that still stand         |
 */
import { createElement, StrictMode, type ReactNode } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VizNetwork, type NetworkNode, type NetworkNodeMark, type VizNetworkProps } from '../VizNetwork.js';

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
