import { rendererTextScale, TextScale } from '../../theme/TextScale.js';
import { mountContexts } from '../../chartContext/store.js';
import { chartRegistry } from '../../chartContext/chartRegistry.js';
import { Registry } from '../../chartContext/useChartDescription.js';
import type { JSX, CSSProperties } from 'react';
import { paintReceiptRef } from '../paintReceipt.js';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import {
  RENDERER_PROTOCOL_VERSION,
  type HostHandshake,
  type Renderer,
  type RendererCapabilities,
  type RenderState,
} from '../types.js';

/** The bridge spec: declared capabilities + a pure state→element function. */
export interface ReactRendererSpec {
  readonly capabilities: RendererCapabilities;
  render(state: RenderState, handshake: HostHandshake): JSX.Element;
}

/**
 * Wrap a React element function as a contract {@link Renderer}. Any React
 * chart can join the protocol through this one bridge; the ten first-party
 * factories below are its reference uses.
 */
export function reactRenderer(spec: ReactRendererSpec): Renderer {
  return {
    mount(el, handshake) {
      const root = createRoot(el as HTMLElement);
      const context = mountContexts.get(handshake);
      const registry = context ? chartRegistry(context) : null;
      return {
        hello: {
          protocolVersion: RENDERER_PROTOCOL_VERSION,
          capabilities: spec.capabilities,
          transforms: [], // the host owns all aggregation/decimation — declared, not implied
        },
        update(state) {
          // synchronous render: the host's next line sees the settled DOM
          flushSync(() => {
            root.render(
              <div ref={paintReceiptRef(el)} className="vzf" style={state.theme as CSSProperties}>
                <TextScale.Provider value={rendererTextScale(state.theme)}>
                  <Registry.Provider value={registry}>{spec.render(state, handshake)}</Registry.Provider>
                </TextScale.Provider>
              </div>,
            );
          });
        },
        unmount() {
          root.unmount();
        },
      };
    },
  };
}
