import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import type { ChartDescriptionInput } from './types.js';
import { describe } from './describe.js';
import { storeFor } from './store.js';

export const Registry = createContext<ReturnType<typeof storeFor> | null>(null);

/** Build only for an enrolled chart. Abandoned renders never reach the registry. */
export function useChartDescription(describeChart: () => ChartDescriptionInput): void {
  const store = useContext(Registry);
  const id = useRef({});
  const description = store && describe(describeChart(), store.options);
  useLayoutEffect(() => {
    if (store && description) store.commit(id.current, description);
  });
  useLayoutEffect(() => {
    const key = id.current;
    return () => store?.detach(key);
  }, [store]);
}
