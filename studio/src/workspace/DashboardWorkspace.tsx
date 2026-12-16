import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { useIsomorphicLayoutEffect } from '../useIsomorphicLayoutEffect.js';
import { Workspace } from './panes/index.js';

export interface OpenSheet {
  readonly id: string;
  /** Opaque storage namespace. The host owns persistence and authorization. */
  readonly namespace: string;
  readonly signal: AbortSignal;
}

export interface SheetResource<T> {
  readonly value: T;
  /** Pause hidden reads without losing history. Only one visible pane is active. */
  visibility?(visible: boolean, active: boolean): void;
  /** Called once on removal, scope change or late resolution after cancellation. */
  dispose(): void;
}

type Panes = ComponentProps<typeof Workspace>;
export type DashboardWorkspaceProps<T> = Omit<Panes, 'renderSheet'> & {
  /** A stable, non-secret workspace ID scoped to viewer, dataset and grant. */
  readonly scope: string;
  /** Each call must construct an independent dashboard, including its stores. */
  readonly openSheet: (sheet: OpenSheet) => Promise<SheetResource<T>>;
  readonly renderDashboard: (value: T, id: string, active: boolean, visible: boolean) => ReactNode;
};

type Mount<T> = Pick<DashboardWorkspaceProps<T>, 'openSheet' | 'renderDashboard'> & {
  id: string;
  namespace: string;
  active: boolean;
  visible: boolean;
};

/** A mount owns the resource, even if its tab disappears during a load. */
function Sheet<T>({ id, namespace, openSheet, renderDashboard, visible, active }: Mount<T>) {
  const [attempt, retry] = useState(0);
  const [resource, setResource] = useState<SheetResource<T> | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let owned: SheetResource<T> | undefined;
    // Let a StrictMode probe leave before constructing a dashboard.
    async function open() {
      await Promise.resolve();
      if (signal.aborted) return;
      try {
        owned = await openSheet({ id, namespace, signal });
      } catch {
        if (!signal.aborted) setResource(null);
        return;
      }
      if (signal.aborted) owned.dispose();
      else setResource(owned);
    }
    void open();
    return () => {
      controller.abort();
      owned?.dispose();
    };
    // openSheet is a constructor, never a render dependency. The namespace is the React key.
  }, [attempt]);
  useIsomorphicLayoutEffect(() => { resource?.visibility?.(visible, active); }, [resource, visible, active]);
  if (resource === null) return <div role="alert">Could not open this sheet.{' '}
    <button type="button" onClick={() => { setResource(undefined); retry(n => n + 1); }}>Retry</button>
  </div>;
  if (!resource) return <p role="status">Opening dashboard…</p>;
  return <>{renderDashboard(resource.value, id, active, visible)}</>;
}

/** Change scope to retire all dashboards. Renames, reordering and splits preserve them. */
export function DashboardWorkspace<T>({ scope, openSheet, renderDashboard, ...panes }: DashboardWorkspaceProps<T>) {
  if (!scope.trim()) throw new Error('A workspace needs a scope');
  return <Workspace {...panes} key={scope} renderSheet={(id, active, visible) => {
    const namespace = JSON.stringify([scope, id]);
    return <Sheet key={namespace} id={id} namespace={namespace} openSheet={openSheet}
      renderDashboard={renderDashboard} active={active} visible={visible} />;
  }} />;
}
