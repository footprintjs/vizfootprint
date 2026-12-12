import { useLayoutEffect, type ReactNode } from 'react';
import { storeFor, type DashboardContext } from './store.js';
import { Registry } from './useChartDescription.js';

/** Scope a group of charts to one live dashboard. Use null to exclude a nested story or preview. */
export function DashboardContextProvider({ context, children, cursor, dataVersion }: {
  readonly context: DashboardContext | null;
  readonly children: ReactNode;
  readonly cursor?: string | number | null;
  readonly dataVersion?: string | number;
}): JSX.Element {
  const store = context && storeFor(context);
  useLayoutEffect(() => {
    store?.setPosition({ cursor, dataVersion });
    return () => store?.setPosition({});
  }, [store, cursor, dataVersion]);
  return <Registry.Provider value={store}>{children}</Registry.Provider>;
}
