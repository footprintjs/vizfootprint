// @vitest-environment jsdom
/**
 * A DASHBOARD WITHOUT `levels` IS BYTE FOR BYTE WHAT IT WAS before the chart could go inside a box: what is drawn in the
 * new drawing, what is said, what each gesture sent, the record of the session and its revision. Each SHA-256 was taken
 * with the code of before. To see the bytes behind one, print what is hashed.
 */
import { createHash } from 'node:crypto';
import { act, cleanup, createEvent, fireEvent } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { grid, layered } from 'vizfootprint/analysis';
import { layerAddress } from 'vizfootprint/def';
import { ASKS, openShop, PLACES, shopDef } from '../../adapter/shop.fixture.js';
import type { NetworkRendererOptions } from '../../contract/render/networkData.js';
import { networkRenderer } from '../../contract/renderers.js';
import { selectionForView } from '../../contract/selection.js';
import { RENDERER_PROTOCOL_VERSION, type RendererCallbacks, type RenderLayer } from '../../contract/types.js';
import { polyfillPointerEvent } from '../../contract/pointerEvent.coverage.helpers.js';
import { boxNode } from '../networkBox/boxNode.js';
import { autoLayout } from '../VizNetwork.js';

const MIXES: readonly (readonly [options: NetworkRendererOptions, channels: Readonly<Record<string, string>>, sha256: string])[] = [
  [{ node: boxNode(), layout: autoLayout(grid), edgeKeyField: 'ask' }, {}, 'd12fe7f5bbf0d4e383c4e459a1f4706f0a84efc4a22528fad5c647ce724e5011'],
  [{ node: boxNode(), layout: autoLayout(layered), edgeKeyField: 'ask', directed: true, walk: true } as never, { label: 'area', badge: 'dept', accent: 'dept' }, 'a89d89bdf9997fada560d6e6e640f96a0abffff5ab3a74858ea178f25f780f81'],
  [{ layout: autoLayout(layered), edgeKeyField: 'ask', directed: true, showNodeLabels: true } as never, { r: 'size', label: 'dept' }, '710d0e83823cbc5e597f38e93ae6bd91c7b0448bcbdd025aa4b44ad5263cdf5e'],
  [{ node: boxNode({ width: 90 } as never), layout: autoLayout(grid) }, { badge: 'size' }, '405e4882ae897ca7cda332bac65f545a06c72a8e65a9aa6882dbf539f442c5f3'],
];

polyfillPointerEvent();
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const numbers = (text: string) => text.match(/-?[\d.]+/g)!.map(Number) as [number, number];

it.each(MIXES)('draws, says, sends and records the same: mix %#', async (options, channels, sha256) => {
  const def = shopDef({ places: { rows: PLACES, key: 'place' } as never });
  const { session, view } = openShop(def);
  const heard: unknown[] = [];
  const el = document.body.appendChild(document.createElement('div'));
  const landed: Promise<unknown>[] = [];
  const voice = (address: string): RendererCallbacks => ({
    emit(emission) { heard.push([address, emission]); landed.push(view.emit(address, emission)); }, hover() {}, navigate() {}, reencodeRequest() {},
  });
  await act(() => view.refresh());
  const mounted = networkRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'map', callbacks: voice('map'), layers: { places: voice('map~places'), asks: voice('map~asks') } });
  const settle = (change: () => unknown) => act(async () => {
    await change();
    await Promise.all(landed);
    const { selections, links, cleared, views } = view.getState();
    const at = (address: string) => selectionForView(selections, address, 'intersect', links, cleared);
    mounted.update({
      rows: [], encodings: {}, selection: at('map'), hover: null, theme: {}, size: { width: 500, height: 360 },
      layers: views.find(({ viewId }) => viewId === 'map')!.layers!.map(({ layerId, table, ends }): RenderLayer => ({
        layerId, table, rows: layerId === 'places' ? PLACES : ASKS, selection: at(layerAddress('map', layerId)), ...(ends && { ends }),
        encodings: layerId === 'places' ? { key: 'place', ...channels } : { source: 'from', target: 'to' },
      })),
    });
  });
  const seen = () => { heard.push(el.innerHTML, document.querySelector('.vzf-live-region')?.textContent, view.getState().selections); };
  await settle(() => undefined);
  seen();
  const svg = el.querySelector('svg.vzf-net-picture')!;
  let clock = 0;
  const pointer = { pointerId: 1, isPrimary: true, button: 0 };
  const press = (mark: Element, mods: object = {}) => settle(() => {
    clock += 1000;
    const [clientX, clientY] = numbers(mark.getAttribute('transform')!);
    for (const type of ['pointerDown', 'pointerUp'] as const) fireEvent(svg, Object.defineProperty(createEvent[type](svg, { clientX, clientY, ...mods, ...pointer }), 'timeStamp', { value: clock }));
  });
  const nodes = () => [...el.querySelectorAll('[data-node]')];
  for (const [at, mods] of [[0, {}], [2, { shiftKey: true }], [2, {}], [2, {}], [1, { altKey: true }]] as const) { await press(nodes()[at]!, mods); seen(); }
  await act(async () => (svg as SVGSVGElement).focus());
  for (const key of ['ArrowRight', 'Enter', 'ArrowRight', 'Enter', 'ArrowDown', 'End', 'Delete', 'Home', 'Enter', 'Escape']) { await settle(() => fireEvent.keyDown(svg, { key })); seen(); }
  // no line of the record says a moment, a duration or a random name
  heard.push(session.commits('path').map((commit) => JSON.parse(JSON.stringify(commit))), (session as unknown as { revision?: unknown }).revision);
  const text = JSON.stringify(heard);
  expect(createHash('sha256').update(text).digest('hex')).toBe(sha256);
});
