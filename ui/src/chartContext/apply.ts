import { isContextViewId, MAX_CONTEXT_CHARTS } from './store.js';
import type { ChartDescription, DashboardSnapshot, DashboardUpdate } from './snapshot.js';

const revision = (n: number) => Number.isSafeInteger(n) && n >= 0;
const stamp = (value: unknown) => value === undefined || typeof value === 'string' || Number.isFinite(value);
const cursor = (value: unknown) => value === null || stamp(value);
const chartSlot = (chart: ChartDescription) =>
  isContextViewId(chart?.viewId) && typeof chart.kind === 'string';

function valid(picture: DashboardSnapshot, allowPartial = false) {
  return stamp(picture.dataVersion) && cursor(picture.cursor) &&
    Array.isArray(picture.charts) &&
    (picture.omittedCharts === 0 || (allowPartial && revision(picture.omittedCharts) &&
      picture.omittedCharts + picture.charts.length <= Number.MAX_SAFE_INTEGER)) &&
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
  /** Accept a partial full packet for descriptions only. It cannot seed a delta. */
  options?: { readonly allowPartial?: boolean },
): DashboardSnapshot | undefined {
  if (!revision(packet?.revision)) return;
  if (packet.kind === 'full') {
    if (!valid(packet, options?.allowPartial === true) || 'base' in packet || 'changed' in packet) return;
    // A host may attach the turn's transient focus. It is not a chart fact.
    const { kind: _, focus: _focus, ...snapshot } = packet;
    return snapshot;
  }
  if (packet.kind !== 'delta' || !prior || !valid(prior) || !revision(packet.base) ||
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
