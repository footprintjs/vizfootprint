// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { bindRenderer, RENDERER_PROTOCOL_VERSION } from '../index.js';
import type { ContractGap, Renderer, RendererCallbacks } from '../types.js';

const change = { property: 'sort', value: '' };

function mount(capable: boolean, writer?: RendererCallbacks['onArrange']) {
  const gaps: ContractGap[] = [];
  let heard!: RendererCallbacks;
  let layer!: RendererCallbacks;
  const renderer: Renderer = {
    mount(_el, handshake) {
      heard = handshake.callbacks;
      layer = handshake.layers!.one!;
      heard.onArrange?.(change);
      return {
        hello: { protocolVersion: RENDERER_PROTOCOL_VERSION, capabilities: {
          canArrange: capable, canBrush: false, canPointSelect: false, canHighlight: false,
          canReencode: false, canPanZoom: false, emissionKinds: [],
        } },
        update() {}, unmount() {},
      };
    },
  };
  const callbacks = { emit: vi.fn(), hover: vi.fn(), navigate: vi.fn(), reencodeRequest: vi.fn(),
    ...(writer && { onArrange: writer }) };
  const result = bindRenderer(renderer, document.createElement('div'), {
    viewId: 'items', callbacks, onGap: gap => gaps.push(gap),
    layers: { layerIds: ['one'], callbacksFor: () => callbacks },
  });
  if (!result.ok) throw Error(result.gap.detail);
  return { callbacks, heard, layer, view: result.view, gaps };
}

it('refuses unadvertised arrangements at the gesture, layer and host entry points', () => {
  const writer = vi.fn();
  const { heard, layer, view, gaps } = mount(false, writer);
  heard.onArrange!(change);
  layer.onArrange!(change);
  expect(view.arrange(change)).toMatchObject({ ok: false, gap: { code: 'arrange-unsupported' } });
  expect(gaps.map(gap => gap.target)).toEqual(['items', 'items', 'items~one', 'items']);
  expect(writer).not.toHaveBeenCalled();
  view.unmount();
});

it('forwards while the capable view is bound and closes its retained callback on unmount', () => {
  const writer = vi.fn();
  const { callbacks, heard, view, gaps } = mount(true, writer);
  expect(writer).not.toHaveBeenCalled();
  heard.onArrange!(change);
  expect(view.arrange(change)).toEqual({ ok: true });
  view.unmount();
  heard.onArrange!(change);
  expect(writer.mock.calls).toEqual([[change], [change]]);
  expect(gaps.map(gap => gap.code)).toEqual(['arrange-unsupported', 'arrange-unsupported']);
  heard.hover(null);
  heard.reencodeRequest('x');
  heard.navigate({});
  expect(callbacks.hover).toHaveBeenCalledWith(null);
  expect(callbacks.reencodeRequest).toHaveBeenCalledWith('x');
  expect(callbacks.navigate).toHaveBeenCalledWith({});
});

it('reports a missing host writer on an explicit arrangement request', () => {
  const { view, heard } = mount(true);
  expect(heard.onArrange).toBeUndefined();
  expect(view.arrange(change)).toMatchObject({ ok: false, gap: { code: 'arrange-unavailable' } });
  view.unmount();
});
