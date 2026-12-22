// @vitest-environment jsdom
/** The renderer's own part of a network with a direction: which layers get one, what the picker offers, and the slots. */
import { act, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RENDERER_PROTOCOL_VERSION, type MountedRenderer, type RenderLayer } from '../types.js';
import { networkRenderer } from './network.js';
import type { NetworkRendererOptions } from './networkData.js';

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
