import { isContextViewId, MAX_CONTEXT_CHARTS, type DashboardUpdate } from './store.js';
import type { ChartDescription, DashboardSnapshot } from './types.js';

const revision = (n: number) => Number.isSafeInteger(n) && n >= 0;
const stamp = (value: unknown) => value === undefined || typeof value === 'string' || Number.isFinite(value);
const cursor = (value: unknown) => value === null || stamp(value);
const chartSlot = (chart: ChartDescription) =>
  isContextViewId(chart?.viewId) && typeof chart.kind === 'string';

function complete(picture: DashboardSnapshot) {
  return stamp(picture.dataVersion) && cursor(picture.cursor) && picture.omittedCharts === 0 && Array.isArray(picture.charts) &&
    picture.charts.length <= MAX_CONTEXT_CHARTS && picture.charts.every(chartSlot);
}

/**
 * Rebuild one authorized chain from JSON. Missing, stale, malformed or incomplete
 * structure requires a new full read. This checks continuity, not permissions or
 * measurement provenance. The host must validate the contents and bind the
 * saved base to this viewer, conversation and dataset before calling.
 */
export function applyDashboardUpdate(
  prior: DashboardSnapshot | undefined,
  packet: DashboardUpdate & { readonly focus?: unknown },
): DashboardSnapshot | undefined {
  if (!revision(packet?.revision)) return;
  if (packet.kind === 'full') {
    if (!complete(packet) || 'base' in packet || 'changed' in packet) return;
    // A host may attach the turn's transient focus. It is not a chart fact.
    const { kind: _, focus: _focus, ...snapshot } = packet;
    return snapshot;
  }
  if (packet.kind !== 'delta' || !prior || !complete(prior) || !revision(packet.base) ||
      'charts' in packet || 'omittedCharts' in packet || 'dataVersion' in packet || !cursor(packet.cursor) ||
      prior.revision !== packet.base || packet.revision < packet.base ||
      !Array.isArray(packet.changed) || packet.changed.length > prior.charts.length) return;
  if (packet.revision === packet.base && (packet.changed.length || packet.cursor !== prior.cursor)) return;
  const charts = prior.charts.slice();
  let last = -1;
  for (const entry of packet.changed) {
    if (!Number.isInteger(entry?.index) || entry.index <= last || entry.index >= charts.length) return;
    const { index, chart } = entry;
    const old = charts[index]!;
    if (!chartSlot(chart) || old.viewId !== chart.viewId || old.kind !== chart.kind) return;
    charts[index] = chart;
    last = index;
  }
  return { ...prior, charts, cursor: packet.cursor, revision: packet.revision };
}
