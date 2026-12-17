import { useMemo, useState, useSyncExternalStore, type ReactElement } from 'react';
import { CHART_REFUSALS, dashboardChartTools, validateChartRecipe, type ChartRefusal, type ChartSnapshot, type DashboardChartPort, type DashboardChartHost, type PendingChart } from 'vizfootprint/dashboard-charts';
import type { SessionView } from 'vizfootprint/ui';
import { useIsomorphicLayoutEffect } from '../useIsomorphicLayoutEffect.js';
import { DashboardChartApproval, type ChartApproval, type ChartDecision } from './approval.js';
import { createDashboardChartHistory } from './history.js';
import { dashboardChartCells, type ChartCellOptions } from './cells.js';

export interface DashboardChartsOptions extends Pick<DashboardChartHost, 'recipes' | 'names' | 'namespace'> {
  /** Use the same view as the time bar. Only choose 'local' for a dashboard without history. */
  readonly view: SessionView | 'local';
  /** Advance the revision on every data, grant, cursor or binding change. */
  readonly current: () => Omit<ChartSnapshot, 'visible'> | undefined;
  /** Optional host palette, selection handler and address for each recipe. */
  readonly cell?: ChartCellOptions;
  /** Bound to the original proposal. Only an acknowledged host commit counts as applied. */
  readonly onDecision?: (decision: ChartDecision) => void;
}

export interface DashboardCharts extends Pick<DashboardChartPort, 'tools' | 'instructions'> {
  readonly propose: (name: string, args: unknown) => PendingChart['result'] | ChartRefusal;
  readonly pending: ChartApproval | null;
  readonly approval: ReactElement | null;
  readonly cells: ReturnType<typeof dashboardChartCells>;
}

type Layout = readonly { id: string; definition: string }[];
interface Lifetime { mounted: boolean; busy: boolean; pending?: PendingChart }
const stale = Object.freeze({ status: 'refused', reason: CHART_REFUSALS.refresh } as const);

interface Decision {
  owner: Lifetime;
  pending: ChartApproval;
  report: (status: ChartDecision['status']) => void;
}

/**
 * Key the Desk by viewer and conversation. A session owns layout commits
 * and replay. Explicit local mode is for a stand-alone grid without a log.
 */
export function useDashboardCharts({ view, current, cell, recipes, names, namespace, onDecision }: DashboardChartsOptions): DashboardCharts {
  const [layout, setLayout] = useState<Layout>([]);
  const [decision, setDecision] = useState<Decision>();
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
  useIsomorphicLayoutEffect(() => {
    owner.mounted = true;
    if (decision && decision.owner !== owner) {
      setDecision(undefined);
      // An outstanding write must still report its own outcome, even if
      // the write itself advanced the position and retired this menu.
      if (decision.owner.pending) {
        decision.owner.pending = undefined;
        decision.report('expired');
      }
    }
    if (allowed.length !== layout.length) setLayout(allowed);
    return () => { owner.mounted = false; };
  }, [owner]);
  useIsomorphicLayoutEffect(() => setNotice(''), [revision, menu, view, position]);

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
      const { result } = proposal;
      function report(status: ChartDecision['status']) {
        try { onDecision?.({ id: result.id, action: result.action, status }); }
        catch { /* Observation cannot reverse the host's decision. */ }
      }
      const pending = Object.freeze({
        result, approve: () => answer(proposal, true, report), decline: () => answer(proposal, false, report),
      });
      setDecision({ owner, pending, report });
      report('awaiting-viewer');
      setNotice('');
      return proposal.result;
    } finally { owner.busy = false; }
  }

  const pending = decision?.owner === owner ? decision.pending : null;
  async function answer(proposal: PendingChart, approved: boolean, report: Decision['report']) {
    if (!owner.mounted || owner.busy || owner.pending !== proposal) return;
    owner.busy = true;
    owner.pending = undefined;
    try {
      const result = approved ? await proposal.approve() : proposal.decline();
      report(result.status === 'refused' ? 'expired' : result.status);
      if (!owner.mounted) return;
      setDecision(undefined);
      setNotice(result.status === 'declined' ? 'Dashboard unchanged.' :
        result.status === 'unknown' ? result.reason : stale.reason);
    } finally { owner.busy = false; }
  }
  const unavailable = !visible;
  const approval = useMemo(() => unavailable
    ? <span role="status">Saved chart layout unavailable for these recipes.</span>
    : pending ? <DashboardChartApproval pending={pending} />
    : notice ? <span role="status">{notice}</span> : null, [unavailable, pending, notice]);
  const cells = dashboardChartCells(port?.panels() ?? [], cell);
  return { tools: port?.tools ?? [], instructions: port?.instructions ?? '', propose, pending, approval, cells };
}
