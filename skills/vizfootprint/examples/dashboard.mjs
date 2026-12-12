// Browser module. Create once per authorized viewer and conversation.
// Supply a new nonempty revision for each grant, dataset or view change,
// or null to deny. Unmount and dispose on scope change.
import { createElement as h } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint-ui';
import { createVizScreenTools, vizScreenInstructions } from 'vizfootprint-ui/pointer';
import { conversation } from './turns.mjs';

const charts = [
  { viewId: 'queues', field: 'queue', title: 'Wait by queue', unit: 'ms' },
  { viewId: 'regions', field: 'region', title: 'Wait by region', unit: 'ms' },
];

export function mountAssistant(revision) {
  // Only these two sample charts and their selections are shared.
  const metadata = Object.fromEntries(charts.map(({ viewId, title, unit }) =>
    [viewId, { title, channels: { y: { label: 'Wait', unit } } }]));
  const dashboard = createDashboardContext({ metadata });
  let active, lastGrant, closed = false;
  const turns = conversation(dashboard);
  const port = createVizScreenTools({ charts, revision });

  function Board({ rows, cursor, version, selected = {}, onEmit }) {
    return h(DashboardContextProvider, { context: dashboard, cursor, dataVersion: version },
      ...charts.map(({ viewId, field, title, unit }) => h(VizBar, {
        key: viewId, viewId, field, width: 280, height: 168, ariaLabel: title + ' (' + unit + ')',
        screen: port.bar(viewId), data: rows[viewId],
        selected: selected[viewId] ?? null, onEmit: onEmit && (action => onEmit(viewId, action)),
      })));
  }

  function prepare(retained) {
    const grant = revision();
    if (closed || !grant) { turns.reset(); throw Error('View unavailable'); }
    const { packet, acknowledge } = turns.prepare(retained && grant === lastGrant);
    lastGrant = grant;
    const ticket = active = {};
    const current = () => !closed && ticket === active && revision() === grant && dashboard.read().revision === packet.revision;
    return {
      packet, current,
      system: vizScreenInstructions(),
      tools: port.tools(),
      async call(name, args) {
        const stale = { ok: false, reason: 'refresh_context' };
        if (!current()) return stale;
        const answer = await port.call(name, args);
        return current() ? answer : stale;
      },
      acknowledge() { if (current()) acknowledge(); },
    };
  }

  return { Board, prepare, dispose() { closed = true; turns.reset(); port.dispose(); } };
}
