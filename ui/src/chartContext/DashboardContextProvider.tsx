import { useSyncExternalStore, useContext, type JSX, type ReactNode } from 'react';
import type { DashboardContext } from './store.js';
import { chartRegistry } from './chartRegistry.js';
import { Registry } from './useChartDescription.js';
import { useIsomorphicLayoutEffect } from '../primitives/useIsomorphicLayoutEffect.js';

function useCoverage(store: ReturnType<typeof chartRegistry>, addresses?: readonly string[]) {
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
  return <Registry.Provider value={chartRegistry(context)}>{children}</Registry.Provider>;
}

/** Scope a group of charts to one live dashboard. Use null to exclude a nested story or preview. */
export function DashboardContextProvider({ context, children, cursor, session, dataVersion, expectedCharts }: {
  readonly context: DashboardContext | null;
  readonly children: ReactNode;
  /** Follow the authorized session cursor automatically. */
  readonly session?: { subscribe(fn: () => void): () => void; getState(): {readonly cursor: string | null} };
  readonly cursor?: string | number | null;
  readonly dataVersion?: string | number;
  /** Live views or full layer addresses. Missing descriptions increase omittedCharts. */
  readonly expectedCharts?: readonly string[];
}): JSX.Element {
  const store = context && chartRegistry(context);
  const read = () => session?.getState().cursor;
  const position = useSyncExternalStore(session?.subscribe ?? idle, read, read);
  useCoverage(store, expectedCharts);
  useIsomorphicLayoutEffect(() => {
    store?.setPosition({ cursor: session ? position : cursor, dataVersion });
    return () => store?.setPosition({});
  }, [store, session, position, cursor, dataVersion]);
  return <Registry.Provider value={store}>{children}</Registry.Provider>;
}

const idle = () => () => {};
