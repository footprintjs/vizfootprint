import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { buildDashboard } from 'vizfootprint/def';
import {
  createDashboardContext, createDashboardHover, createSessionView, DashboardContextProvider,
  histogramMarks, sessionSource, useViewInteractions, VizBar, VizHistogram,
} from 'vizfootprint-ui';
import { createRecordLinks, DataTime } from 'vizfootprint-ui/compose';

const rows = [
  { id: 'a', year: 2024, cost: 2 }, { id: 'b', year: 2024, cost: 6 }, { id: 'c', year: 2024, cost: 10 },
  { id: 'd', year: 2025, cost: 3 }, { id: 'e', year: 2025, cost: 4 }, { id: 'f', year: 2025, cost: 9 },
];
const session = buildDashboard({
  meta: { title: 'Orders' },
  data: { orders: { rows, key: 'id' } }, defaultTable: 'orders',
  actors: { period: { actor: 'user' }, sizes: { actor: 'user' }, details: { actor: 'user' }, total: { actor: 'user' } },
  linkDefault: 'none',
  links: [
    { source: 'period', kind: 'point', target: 'sizes', response: 'filter' },
    { source: 'period', kind: 'point', target: 'details', response: 'filter' },
    { source: 'sizes', kind: 'interval', target: 'details', response: 'filter' },
  ],
}).createSession();
const view = createSessionView(sessionSource(session), { as: 'user' });
const hover = createDashboardHover();
const links = createRecordLinks();
const context = createDashboardContext({ includeHover: false });

function Orders() {
  const [notice, setNotice] = useState('');
  const report = result => setNotice(result.ok ? '' : result.sentence);
  const period = useViewInteractions(view, 'period');
  const sizes = useViewInteractions(view, 'sizes', { hover });
  const details = useViewInteractions(view, 'details', { hover });
  const total = useViewInteractions(view, 'total');
  const { marks } = histogramMarks({ rows, encodings: { x: 'cost' }, buckets: 2, selection: sizes.selection });
  const orders = rows.filter(details.keep).map(r => ({ category: r.id, count: r.cost, rowIds: [r.id] }));
  const allYears = rows.filter(total.keep);
  const counts = [2024, 2025].map(year => ({
    category: String(year), count: allYears.filter(row => row.year === year).length,
  }));
  const cursor = view.getState().cursor;
  return <DashboardContextProvider context={context} cursor={cursor} expectedCharts={['sizes', 'details', 'total']}>
    <DataTime label="Year" value={period.own?.value} periods={[2024, 2025]} revision={cursor}
      onCommit={next => period.select('year', next).then(report)} />
    <span role="status">{notice}</span>
    <VizHistogram viewId="sizes" field="cost" data={marks} hover={sizes.hover}
      selection={sizes.selection} onEmit={e => sizes.onEmit(e).then(report)}
      recordRef={bin => links.bindGroup('sizes', bin.x0, {
        target: 'details', members: bin.rowIds, count: bin.count,
      })} />
    <section aria-label="Matching orders">
      <VizBar viewId="details" field="id" data={orders} hover={details.hover}
        selection={details.selection} recordRef={bar => links.bind('details', bar.rowIds[0])} />
    </section>
    <output>All years · {allYears.length} orders</output>
    <VizBar viewId="total" field="year" data={counts} selection={total.selection} />
  </DashboardContextProvider>;
}

const root = createRoot(document.querySelector('main'));
export async function start() {
  await view.refresh();
  const result = await view.emit('period', { encoding: { kind: 'point', field: 'year' }, rawValue: 2024 });
  if (!result.ok) throw Error(result.sentence);
  root.render(<Orders />);
  return session.cursor();
}
export const steps = () => session.log.records.length;
export const read = context.read;
// The test receiver keeps each update for the next turn within this one grant.
let retained;
export function receive() {
  const packet = context.forTurn(retained);
  retained = context.read();
  return packet;
}
export const seek = id => view.seek(id);
export const pointAtFirstBin = () => links.point('sizes', 2);
export const endPoint = links.endPoint;
export function close() {
  root.unmount();
  links.dispose();
  view.dispose();
}
