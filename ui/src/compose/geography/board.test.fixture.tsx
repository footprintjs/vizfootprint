import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { VizBar, VizMap, createDashboardContext, DashboardContextProvider, TimeTravelBar, useTimeTravel, useViewInteractions,
  type SessionView, type GeoFeatureCollection } from '../../index.js';
import { createVizDashboardAssistant } from '../../pointer/index.js';
import { DataTime } from '../index.js';
import { begin, citations, identity, observations, reopen, save } from './history.test.fixture.js';

const geo: GeoFeatureCollection = {
  type: 'FeatureCollection',
  features: ['North', 'West'].map((name, x) => ({
    type: 'Feature', properties: { name },
    geometry: { type: 'Polygon', coordinates: [[[x, 0], [x + 1, 0], [x + 1, 1], [x, 1], [x, 0]]] },
  })),
};

const root = createRoot(document.querySelector('main')!);
let board: Awaited<ReturnType<typeof begin>>;
let reader: ReturnType<typeof citations>;
let allowed = true;
let pending: Promise<unknown> | undefined;
const session = () => board.history.session;
export const cursor = () => session().cursor();
export const steps = () => session().log.records.length;

function bind(views: string[]) {
  const context = createDashboardContext();
  const scope = JSON.stringify([identity.dataRevision, views]);
  const assistant = createVizDashboardAssistant(context, {
    revision: cursor, scope: () => scope,
    charts: views.map(viewId => ({ viewId, field: 'region', title: viewId, unit: 'sites' })),
  });
  return { context, assistant, views, scope };
}
let screen: ReturnType<typeof bind>;

function Dashboard({ view, showMap }: { view: SessionView; showMap: boolean }) {
  const period = useViewInteractions(view, 'period');
  const map = useViewInteractions(view, 'map');
  const bars = useViewInteractions(view, 'bars');
  const history = useTimeTravel(view);
  const { context, assistant, views, scope } = screen;
  return (
    <DashboardContextProvider context={context} cursor={view.getState().cursor} dataVersion={identity.dataRevision} expectedCharts={views}>
      <DataTime label="Year" periods={[2024, 2025]} value={Number(period.own!.value)} revision={scope}
        onCommit={y => { pending = period.select('year', y); }}/>
      <TimeTravelBar {...history} onSeek={id => { pending = history.onSeek(id); }}/>
      <div style={{ display: 'flex', width: 800 }}>
        {showMap && <VizMap viewId="map" regionField="region" geo={geo} valueLabel="sites" selection={map.selection}
          screen={assistant.marks('map')} data={observations.filter(map.keep).map(r => ({ region: r.region, value: r.count }))}
          onEmit={e => { pending = map.onEmit(e); }}/>}
        <VizBar viewId="bars" field="region" markScreen={assistant.marks('bars')} selection={bars.selection}
          data={observations.filter(bars.keep).map(r => ({ category: r.region, count: r.count }))}/>
      </div>
    </DashboardContextProvider>
  );
}

export async function refresh() {
  await pending;
  const { view } = board;
  await view.refresh();
  const state = view.getState();
  const year = state.selections.find(s => s.viewId === 'period')!.value;
  const showMap = allowed && state.layouts?.['regions']?.['map'] !== 'removed';
  if (!screen || showMap !== screen.views.includes('map')) {
    screen?.assistant.dispose();
    screen = bind(showMap ? ['map', 'bars'] : ['bars']);
  }
  flushSync(() => root.render(<Dashboard view={view} showMap={showMap}/>));
  const trend = await session().viewQuery({ viewId: 'trend' });
  if (!trend.ok) throw Error(trend.rejected);
  return { steps: steps(), year, trend: trend.count };
}

export async function start() {
  board = await begin();
  return refresh();
}
export async function bookmark(region: string) {
  const note = await save(session(), region);
  await refresh();
  return note;
}
export async function remove() {
  await board.view.setLayoutNote({ scope: 'regions', prop: 'map', value: 'removed', words: 'Remove the regional map' });
  return refresh();
}
export async function restore() {
  flushSync(() => root.render(null));
  screen.assistant.dispose();
  board = await reopen(board);
  reader = citations(session());
  allowed = false;
  screen = bind(['bars']);
  return refresh();
}
export function permitMap() {
  reader.permit();
  allowed = true;
  return refresh();
}
export function withdraw() {
  reader.retire();
  allowed = false;
  return refresh();
}
export const read = (note: string) => reader.read(note);

let point: () => Promise<unknown>;
export async function measure() {
  const turn = await screen.assistant.prepareWithMeasurements();
  const picture = turn.measurements;
  if (!picture.ok || picture.kind !== 'full') throw Error(JSON.stringify(picture));
  const { snapshot, marks } = picture;
  // The fixture titles are the synthetic view IDs. Resolve a fresh opaque handle every turn.
  const requested = screen.views.includes('map') ? 'map' : 'bars';
  const chart = picture.charts.find(layer => layer.title === requested)!.chart;
  const target = marks.find(m => m.chart === chart && m.label === 'North')!;
  point = () => turn.call('point_at_mark', { snapshot, mark: target.mark });
  for (const layer of picture.charts) {
    const query = await session().viewQuery({ viewId: layer.title });
    const displayed = marks.filter(m => m.chart === layer.chart);
    if (!query.ok || query.cursor !== cursor() || query.count !== displayed.length ||
      displayed.some(m => !query.rows.some(row => row.region === m.label && row.count === m.measure))) {
      throw Error('Rendered values disagree with session query');
    }
  }
  return { titles: picture.charts.map(c => c.title), marks: marks.map(({ label, measure, outline }) => [label, measure, outline]) };
}
export async function show() {
  const result = await point();
  const ring = document.querySelector('.vzf-pointer-highlight:not([hidden])')?.getBoundingClientRect();
  const hit = ring && document.elementFromPoint(ring.x + ring.width / 2, ring.y + ring.height / 2);
  return { result, hit: hit?.getAttribute('data-region') ?? hit?.closest('[role="button"]')?.getAttribute('aria-label') };
}
