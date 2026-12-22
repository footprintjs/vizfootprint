// @vitest-environment jsdom
/** The renderer's own part of a network with a direction: which layers get one, what the picker offers, and the slots. */
import { act, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENDERER_PROTOCOL_VERSION, type MountedRenderer, type RenderLayer } from '../types.js';
import { layered } from 'vizfootprint/analysis';
import { autoLayout } from '../../charts/VizNetwork.js';
import { boxNode } from '../../charts/networkBox/boxNode.js';
import { polyfillPointerEvent } from '../pointerEvent.coverage.helpers.js';
import { networkRenderer } from './network.js';
import { layersToPlace, nodeChannelsOf, type NetworkRendererOptions } from './networkData.js';

polyfillPointerEvent();

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
const mounted: MountedRenderer[] = [];
afterEach(() => { act(() => { for (const each of mounted.splice(0)) each.unmount(); }); document.body.replaceChildren(); });

const items = [{ item: 'flour', x: 0, y: 0 }, { item: 'dough', x: 4, y: 0 }];
const steps = [{ step: 's0', uses: 'flour', makes: 'dough', fx: 0, fy: 0, tx: 4, ty: 0 }];
const itemLayer: RenderLayer = { layerId: 'items', table: 'items', rows: items, encodings: { x: 'x', y: 'y', key: 'item' } };
const stepLayer = (channels: Record<string, string>, ends?: RenderLayer['ends']): RenderLayer => ({ layerId: 'steps', table: 'steps', rows: steps, encodings: { sourceX: 'fx', sourceY: 'fy', targetX: 'tx', targetY: 'ty', key: 'step', ...channels }, ...(ends && { ends }) });
const ENDS = { source: 'uses', target: 'makes' }, BOUND = { ...ENDS };

function open(options: NetworkRendererOptions = {}) {
  const el = document.body.appendChild(document.createElement('div')), quiet = { emit() {}, hover() {}, navigate() {}, reencodeRequest() {} };
  let instance!: MountedRenderer;
  act(() => { instance = networkRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'recipe', callbacks: quiet, layers: { items: quiet, steps: quiet } }); });
  mounted.push(instance);
  const show = (...layers: RenderLayer[]) => act(() => { instance.update({ rows: items, encodings: itemLayer.encodings, selection: { clauses: new Map(), selfClauseId: null } as never, hover: null, theme: {}, size: { width: 420, height: 340 }, layers }); });
  return { el, show, choices: () => el.querySelectorAll('option').length, role: () => el.querySelector('svg')!.getAttribute('role') };
}

describe('networkRenderer with a declared direction', () => {
  it('forgets a pick that only a direction offers when the direction goes', () => {
    const { el, show, choices } = open();
    show(itemLayer, stepLayer(BOUND, ENDS));
    const select = () => el.querySelector('select')!;
    act(() => { fireEvent.change(select(), { target: { value: '5' } }); });
    expect([select().value, choices()]).toEqual(['5', 6]);
    show(itemLayer, stepLayer(BOUND));
    expect([select().value, choices(), el.querySelector('svg')!.getAttribute('role')]).toEqual(['0', 4, 'group']);
  });

  it('hands the slots on, and a slot alone chooses the new drawing, also with no layer of edges', () => {
    const { el, show, role } = open({ node: { shape: { r: 8 }, draw: () => <circle className="mine" r={8} /> }, edge: ({ path }) => <path className="mine" d={path} />, edgeKeyField: 'step' });
    show(itemLayer, stepLayer(BOUND));
    expect([role(), el.querySelectorAll('.mine').length, el.querySelector('desc')!.textContent!.includes('click an edge to filter step')]).toEqual(['application', 3, true]);
    show(itemLayer);
    expect([role(), el.querySelectorAll('.mine').length, el.querySelector('desc')!.textContent!.includes('click an edge')]).toEqual(['application', 2, false]);
  });
});

describe('networkRenderer with a layout', () => {
  const plain: RenderLayer = { layerId: 'items', table: 'items', rows: items.map(({ item }) => ({ item, name: `The ${item}`, kind: 'raw' })), encodings: { key: 'item', label: 'name', subtitle: 'kind' }, fieldLabels: [{ field: 'kind', label: 'Kind of thing' }] };
  const lines = (channels: Record<string, string>, ends?: RenderLayer['ends']): RenderLayer => ({ layerId: 'steps', table: 'steps', rows: steps.map(({ step, uses, makes }) => ({ step, uses, makes })), encodings: { key: 'step', ...channels }, ...(ends && { ends }) });
  const options: NetworkRendererOptions = { node: boxNode(), layout: autoLayout(layered) };
  const names = (el: Element) => [...el.querySelectorAll('.vzf-net-box-name')].map((name) => name.textContent);
  const heads = (el: Element) => el.querySelectorAll('.vzf-net-edge polygon').length;

  it('needs no position in either layer, and knows the edges by an end they bind or declare, whichever layer comes first', () => {
    for (const edges of [lines(BOUND, ENDS), lines({ source: 'uses' }, ENDS), lines({ target: 'makes' }, ENDS), lines({}, ENDS), lines({ source: 'makes', target: 'uses' }, ENDS), stepLayer(BOUND, ENDS)]) {
      for (const layers of [[plain, edges], [edges, plain]]) {
        const { el, show, role } = open(options);
        show(...layers);
        expect([role(), names(el), heads(el)], JSON.stringify(edges.encodings)).toEqual(['application', ['The flour', 'The dough'], 1]);
        expect(el.textContent).not.toContain('Not drawn');
        // from top to bottom, along the declared direction
        const [flour, dough] = [...el.querySelectorAll('[data-node]')].map((mark) => Number(/,(.*)\)/.exec(mark.getAttribute('transform')!)![1]));
        expect(flour).toBeLessThan(dough!);
      }
    }
    const { el, show } = open(options);
    show(plain, lines(BOUND));
    expect([el.querySelectorAll('[data-edge]').length, heads(el)]).toEqual([1, 0]);
  });

  it('draws the nodes alone, also when no layer is given, and circles where no box is asked for', () => {
    const { el, show } = open(options);
    show(plain);
    expect([names(el), el.querySelectorAll('[data-edge]').length]).toEqual([['The flour', 'The dough'], 0]);
    show();
    expect(names(el)).toEqual(['flour', 'dough']);
    const circles = open({ layout: autoLayout(layered) });
    circles.show(plain, lines(BOUND, ENDS));
    expect([circles.el.querySelectorAll('.vzf-dot').length, heads(circles.el)]).toEqual([2, 1]);
  });

  it('says that nothing names the edges of two layers, in either order, and draws neither table for the other', () => {
    for (const layers of [[plain, lines({})], [lines({}), plain]]) {
      const { el, show } = open(options);
      show(...layers);
      expect([el.querySelectorAll('[role=status]').length, el.querySelector('svg')]).toEqual([1, null]);
      expect(el.textContent).toMatch(/^this network has two layers, (items and steps|steps and items), and nothing says which one holds the edges\. Bind the `source` and `target` channels/);
    }
  });

  it('never takes a second layer of edges for the nodes', () => {
    const [bound, declared] = [lines(BOUND, ENDS), lines({}, ENDS)];
    expect(layersToPlace([bound, { ...bound, layerId: 'more' }, plain])).toEqual({ edges: bound, nodes: plain });
    expect(layersToPlace([bound, { ...bound, layerId: 'more' }])).toEqual({ edges: bound, nodes: undefined });
    expect(layersToPlace([plain, declared])).toEqual({ edges: declared, nodes: plain });
  });

  it('names the columns by what the table calls them, and says the bound label', () => {
    const { el, show } = open(options);
    show(plain, lines(BOUND, ENDS));
    const box = el.querySelector('[data-node="flour"]')!, [clientX, clientY] = /\((.*)\)/.exec(box.getAttribute('transform')!)![1]!.split(',').map(Number);
    fireEvent.pointerMove(el.querySelector('svg')!, { clientX, clientY, pointerId: 1, isPrimary: true });
    expect(el.querySelector('g > title')!.textContent).toMatch(/^The flour · raw\./);
    expect(nodeChannelsOf(plain.encodings, plain.fieldLabels)).toEqual({ label: { field: 'name', label: 'name' }, subtitle: { field: 'kind', label: 'Kind of thing' } });
    expect(nodeChannelsOf(itemLayer.encodings, undefined)).toBeUndefined();
  });

  it('leaves the classic chart as it was when a layer binds one of the five columns', () => {
    const draw = (more: Record<string, string>) => { const { el, show } = open(); show({ ...itemLayer, encodings: { ...itemLayer.encodings, ...more } }, stepLayer(BOUND)); return el.innerHTML; };
    expect(draw({ label: 'x', subtitle: 'y', status: 'x', tone: 'x', badge: 'y' })).toBe(draw({}));
  });
});
