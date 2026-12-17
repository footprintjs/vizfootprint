import { useContext, type JSX, type ReactNode } from 'react';
import { storeFor, type DashboardContext } from './store.js';
import { Registry } from './useChartDescription.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

function useCoverage(store: ReturnType<typeof storeFor> | null, addresses?: readonly string[]) {
  useIsomorphicLayoutEffect(() => {
    if (store && addresses?.length) return store.expectCharts(addresses);
  }, [store, addresses]);
}

/**
 * Require one available description at each view or layer address. Declare
 * the current data layers above their loading and error boundaries.
 */
export function useExpectedCharts(addresses: readonly string[]): void {
  useCoverage(useContext(Registry), addresses);
}

/** Join an existing position from a separate React root. This mount owns only its charts. */
export function DashboardContextScope({ context, children }: {
  readonly context: DashboardContext;
  readonly children: ReactNode;
}): JSX.Element {
  return <Registry.Provider value={storeFor(context)}>{children}</Registry.Provider>;
}

/** Scope a group of charts to one live dashboard. Use null to exclude a nested story or preview. */
export function DashboardContextProvider({ context, children, cursor, dataVersion, expectedCharts }: {
  readonly context: DashboardContext | null;
  readonly children: ReactNode;
  readonly cursor?: string | number | null;
  readonly dataVersion?: string | number;
  /** Live views or full layer addresses. Missing descriptions increase omittedCharts. */
  readonly expectedCharts?: readonly string[];
}): JSX.Element {
  const store = context && storeFor(context);
  useCoverage(store, expectedCharts);
  useIsomorphicLayoutEffect(() => {
    store?.setPosition({ cursor, dataVersion });
    return () => store?.setPosition({});
  }, [store, cursor, dataVersion]);
  return <Registry.Provider value={store}>{children}</Registry.Provider>;
}
