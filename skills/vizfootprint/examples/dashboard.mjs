// Browser module. Create once per authorized viewer and conversation.
// Revision follows the current picture. The private scope stays the same
// across gestures for one viewer, conversation, grant and dataset. Either
// callback can return null to deny. Unmount and dispose on scope change.
import { createElement as h } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint/ui';
import { createVizDashboardAssistant } from 'vizfootprint/ui/pointer';

const charts = [
  { viewId: 'queues', field: 'queue', title: 'Wait by queue', unit: 'ms' },
  { viewId: 'regions', field: 'region', title: 'Wait by region', unit: 'ms' },
];

export function mountAssistant(revision, scope) {
  // Only these two sample charts and their selections are shared.
  const metadata = Object.fromEntries(charts.map(({ viewId, title, unit }) =>
    [viewId, { title, channels: { y: { label: 'Wait', unit } } }]));
  // A shared hover is part of the view, so moving the mouse would end the turn.
  const dashboard = createDashboardContext({ metadata, includeHover: false });
  const assistant = createVizDashboardAssistant(dashboard, { charts, revision, scope });

  function Board({ rows, cursor, version, selected = {}, onEmit }) {
    return h(DashboardContextProvider, { context: dashboard, cursor, dataVersion: version },
      ...charts.map(({ viewId, field, title, unit }) => h(VizBar, {
        key: viewId, viewId, field, width: 280, height: 168, ariaLabel: title + ' (' + unit + ')',
        screen: assistant.bar(viewId), data: rows[viewId],
        selected: selected[viewId] ?? null, onEmit: onEmit && (action => onEmit(viewId, action)),
      })));
  }

  return { Board, ...assistant };
}
