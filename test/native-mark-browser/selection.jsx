import { createRoot } from 'react-dom/client';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource, VizBar, VizLine } from 'vizfootprint-ui';
import { placementOf, whereOnPage } from 'vizfootprint-ui/pointer';
import { Desk } from 'vizfootprint-studio/desk';

const rows = [2, 5, 3].map((value, i) => ({
  room: 'ABC'[i], date: new Date(Date.UTC(2026, 2, 7, 10 + i, 20, 30)).toISOString(), value,
}));
const session = buildDashboard({
  meta: { title: 'Hourly visits' },
  data: { visits: { source: { format: 'rows', via: 'inline', at: rows } } },
  defaultTable: 'visits',
  actors: { rooms: { actor: 'user', label: 'Rooms' }, trend: { actor: 'user', label: 'Hourly visits' } },
  encodings: [
    { viewId: 'rooms', chartKind: 'bar', channels: ['category'], initial: { category: 'room' } },
    { viewId: 'trend', chartKind: 'line', channels: ['x', 'y'], initial: { x: 'date', y: 'value' } },
  ],
}).createSession();
const view = createSessionView(sessionSource(session), { as: 'user' });
const bars = rows.map(row => ({ category: row.room, count: row.value }));
const charts = () => [
  { id: 'rooms', render: size => <VizBar {...size} field="room" data={bars} onEmit={e => view.emit('rooms', e)} /> },
  { id: 'trend', render: size => <VizLine {...size} dateField="date" data={rows} onEmit={e => view.emit('trend', e)} /> },
];
createRoot(document.querySelector('main')).render(<Desk view={view} charts={charts} />);

// Exercise the public pointer resolver, including horizontal reveal on a phone.
window.clearTarget = (clear) => {
  const target = placementOf({ verb: 'select', viewId: 'selections:clear', clear }, () => undefined);
  if (!target.placed) throw new Error(target.words);
  const hit = whereOnPage()(target.placement, 'first');
  if (!hit.found) throw new Error(hit.says);
  return document.elementFromPoint(hit.to.x, hit.to.y)?.closest('button')?.dataset.vzf;
};
