import { useCallback, useContext, useRef } from 'react';
import { layerAddress } from 'vizfootprint/def';
import { describe } from '../../chartContext/describe.js';
import { Registry } from '../../chartContext/useChartDescription.js';
import type { ChartDescriptionInput } from '../../chartContext/types.js';
import type { LayerMount } from './types.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

/** Copy only the port's own data. An adapter's accessibility prose is never a fallback. */
function inputFor(layer: LayerMount, viewId: string, includeValues: boolean): ChartDescriptionInput | undefined {
  const chart = { viewId, kind: 'custom' as const, channels: {} };
  try {
    if (layer.summary === undefined) return;
    const source = layer.summary();
    const field = (name: string) => {
      const descriptor = Object.getOwnPropertyDescriptor(source, name);
      if (descriptor && !('value' in descriptor)) throw Error('Expected a data field');
      return descriptor?.value;
    };
    const marks = field('marks');
    const omitted = field('omitted');
    const partial = field('partial');
    if (Number.isSafeInteger(marks) && marks >= 0 && Number.isSafeInteger(omitted) && omitted >= 0 &&
        (partial === undefined || partial === true)) {
      return { ...chart, marks, omitted, partial, details: includeValues ? field('details') : undefined };
    }
  } catch {
    // A broken description cannot invalidate a successful drawing or keep an earlier summary alive.
  }
  return { ...chart, unavailable: 'Layer description unavailable', partial: true };
}

/** The layer keeps its registration across paints. Only its own unmount releases it. */
export function useLayerSummary(viewId: string, layerId: string) {
  const store = useContext(Registry);
  const slot = useRef({});
  useIsomorphicLayoutEffect(() => {
    const key = slot.current;
    return () => store?.detach(key);
  }, [store]);
  const includeValues = store?.options.includeValues !== false;
  // The bridge rebinds a reader when its dashboard or address changes, even for the same draw.
  const publish = useCallback((layer: LayerMount) => {
    if (!store) return;
    const input = inputFor(layer, layerAddress(viewId, layerId), includeValues);
    if (input) store.commit(slot.current, describe(input, store.options));
    else store.detach(slot.current);
  }, [store, viewId, layerId, includeValues]);
  return { publish, includeValues };
}
