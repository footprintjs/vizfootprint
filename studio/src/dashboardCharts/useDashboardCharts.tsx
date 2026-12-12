import { useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactElement } from 'react';
import { dashboardChartTools, validateChartRecipe, type ChartRefusal, type ChartSnapshot, type DashboardChartPort, type DashboardChartHost, type PendingChart } from 'vizfootprint/dashboard-charts';
import type { SessionView } from 'vizfootprint-ui';
import { createDashboardChartHistory } from './history.js';
import { dashboardChartCells, type ChartCellOptions } from './cells.js';

export interface DashboardChartsOptions extends Pick<DashboardChartHost, 'recipes' | 'names' | 'namespace'> {
  /** Use the same view as the time bar. Only choose 'local' for a dashboard without history. */
  readonly view: SessionView | 'local';
  /** Advance the revision on every data, grant, cursor or binding change. */
  readonly current: () => Omit<ChartSnapshot, 'visible'> | undefined;
  /** Optional host palette, selection handler and address for each recipe. */
  readonly cell?: ChartCellOptions;
}

export interface DashboardCharts extends Pick<DashboardChartPort, 'tools' | 'instructions'> {
  readonly propose: (name: string, args: unknown) => PendingChart['result'] | ChartRefusal;
  readonly approval: ReactElement | null;
  readonly cells: ReturnType<typeof dashboardChartCells>;
}

type Layout = readonly { id: string; definition: string }[];
interface Lifetime { mounted: boolean; busy: boolean; pending?: PendingChart }
const stale = { status: 'refused', reason: 'Refresh the dashboard before requesting another change.' } as const;

/**
 * Key the Desk by viewer and conversation. A session owns layout commits
 * and replay. Explicit local mode is for a stand-alone grid without a log.
 */
export function useDashboardCharts({ view, current, cell, recipes, names, namespace }: DashboardChartsOptions): DashboardCharts {
  const [layout, setLayout] = useState<Layout>([]);
  const [decision, setDecision] = useState<{ owner: Lifetime; proposal: PendingChart }>();
  const [notice, setNotice] = useState('');
  function readRevision() {
    try { return current()?.revision; } catch { return undefined; }
  }
  const revision = readRevision();
  const session = view === 'local' ? undefined : view;
  const read = () => session?.getState();
  const position = useSyncExternalStore(
    listener => session ? session.subscribe(listener) : () => {}, read, read,
  );
  // Stamp only the validated, normalized fields. A reused id must never
  // transfer an approval to a different measurement.
  const catalog = recipes.map(validateChartRecipe);
  const definitions = new Map(catalog.map(recipe => [recipe.id, JSON.stringify(recipe)]));
  const allowed = layout.filter(item => definitions.get(item.id) === item.definition);
  const menu = JSON.stringify([names, namespace, catalog]);
  const history = useMemo(() => session && createDashboardChartHistory(session, catalog), [session, menu]);
  const visible = history ? history.visible() : allowed.map(item => item.id);
  const owner = useMemo<Lifetime>(() => ({ mounted: false, busy: false }), [revision, menu, layout, view, position]);
  useLayoutEffect(() => {
    owner.mounted = true;
    setDecision(previous => previous?.owner === owner ? previous : undefined);
    if (allowed.length !== layout.length) setLayout(allowed);
    return () => { owner.mounted = false; };
  }, [owner]);
  useLayoutEffect(() => setNotice(''), [revision, menu, view, position]);

  const port = catalog.length && visible ? dashboardChartTools({
    recipes: catalog, names, namespace,
    current() {
      const snapshot = current();
      if (snapshot && snapshot.revision === revision && read() === position) {
        return { revision: snapshot.revision, visible, rowsFor: snapshot.rowsFor.bind(snapshot) };
      }
      return undefined;
    },
    commit(change) {
      if (readRevision() !== change.revision || !owner.mounted || read() !== position) return false;
      if (history) return history.commit(change);
      // Close the menu before React renders the new chart list.
      owner.mounted = false;
      setLayout(change.after.map(id => ({ id, definition: definitions.get(id)! })));
      setDecision(undefined);
      setNotice(change.action === 'add' ? 'Chart added.' : 'Chart removed.');
      return true;
    },
  }) : undefined;

  // Capture this function with the request. A delayed reply must not be
  // resolved against the next viewer, menu or selection.
  function propose(name: string, args: unknown) {
    if (!port || !owner.mounted || owner.pending || owner.busy) return stale;
    owner.busy = true;
    try {
      const proposal = port.prepare(name, args);
      if (proposal.status !== 'ready') return proposal;
      if (!owner.mounted) return stale;
      owner.pending = proposal;
      setDecision({ owner, proposal });
      setNotice('');
      return proposal.result;
    } finally { owner.busy = false; }
  }

  const pending = decision?.owner === owner ? decision.proposal : undefined;
  async function answer(proposal: PendingChart, approved: boolean) {
    if (!owner.mounted || owner.busy || owner.pending !== proposal) return;
    owner.busy = true;
    try {
      const result = approved ? await proposal.approve() : proposal.decline();
      if (!owner.mounted || owner.pending !== proposal) return;
      owner.pending = undefined;
      setDecision(undefined);
      setNotice(result.status === 'declined' ? 'Dashboard unchanged.' : stale.reason);
    } finally { owner.busy = false; }
  }
  const adding = pending?.result.action === 'add';
  const approval = !visible ? <span role="status">Saved chart layout unavailable for these recipes.</span> : pending
    ? <div role="group" aria-label="Proposed chart change">
        <strong>{pending.result.title}</strong>
        <p>{pending.result.why}</p>
        <button type="button" onClick={() => void answer(pending, true)}>{adding ? 'Add chart' : 'Remove chart'}</button>
        <button type="button" onClick={() => void answer(pending, false)}>{adding ? 'Dismiss' : 'Keep chart'}</button>
      </div>
    : notice ? <span role="status">{notice}</span> : null;
  const cells = dashboardChartCells(port?.panels() ?? [], cell);
  return { tools: port?.tools ?? [], instructions: port?.instructions ?? '', propose, approval, cells };
}
