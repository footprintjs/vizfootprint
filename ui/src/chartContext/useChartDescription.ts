import { createContext, useContext, useRef } from 'react';
import { layerAddress } from 'vizfootprint/def';
import type { ChartDescription, ChartDescriptionInput } from './types.js';
import { describe } from './describe.js';
import { storeFor } from './store.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

export const Registry = createContext<ReturnType<typeof storeFor> | null>(null);

// The frame remains the DOM and gesture owner. Each layer has its own
// session address for metadata and updates, even when two marks have the same kind.
export const LayerIdentity = createContext<{ viewId: string; layerId: string } | null>(null);

/** Build only for an enrolled chart. Abandoned renders never reach the registry. */
export function useChartDescription(describeChart: (includeValues: boolean) => ChartDescriptionInput): void {
  const store = useContext(Registry);
  const id = useRef({});
  const layer = useContext(LayerIdentity);
  let description: ChartDescription | undefined;
  if (store) {
    const input = describeChart(store.options.includeValues !== false);
    // Resolve the address separately. Spreading the input would evaluate custom accessors.
    const { viewId } = input;
    const address = layer && viewId === layer.viewId ? layerAddress(viewId, layer.layerId) : viewId;
    description = describe(input, store.options, address);
  }
  useIsomorphicLayoutEffect(() => {
    if (store && description) store.commit(id.current, description);
  });
  useIsomorphicLayoutEffect(() => {
    const key = id.current;
    return () => store?.detach(key);
  }, [store]);
}
