import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { layerAddress } from 'vizfootprint/def';
import { VizBar } from 'vizfootprint/ui/bar';
import { DashboardContextProvider, createDashboardContext } from 'vizfootprint/ui/context';
import { createVizDashboardAssistant } from 'vizfootprint/ui/pointer';
import { applyDashboardUpdate, applyMeasurementUpdate } from 'vizfootprint/ui/screen';

const actual = layerAddress('wait', 'actual');
const forecast = layerAddress('wait', 'forecast');
const expected = ['trips', actual, forecast];
const context = createDashboardContext();
let epoch = 0;
const assistant = createVizDashboardAssistant(context, {
  revision: () => String(epoch), scope: () => 'local-viewer',
  describeOnly: ['trips'], showCursor: true,
  charts: [
    { viewId: actual, title: 'Observed', field: 'wait', unit: 'min' },
    { viewId: forecast, title: 'Expected', field: 'forecast', unit: 'min' },
  ],
});

let links;
const Comparison = lazy(async () => {
  const { Plot, Layer, Dot, Stem, Glyph, Rule, createRecordLinks } = await import('vizfootprint/ui/compose');
  links = createRecordLinks();
  function Comparison({ data, width, selected }) {
    return <Plot id="wait" title="Waiting time" keyField="id" data={data} screen={assistant.marks}
      domain={[0, 10]} width={width} height={310}>
      <Layer id="actual" category="route" value="wait" title="Observed" unit="min"
        selectedKey={selected} onSelect={key => draw({ selected: key })} recordRef={key => links.bind(actual, key)}>
        <Stem /><Dot />
      </Layer>
      <Layer id="forecast" category="route" value="forecast" title="Expected" unit="min"
        recordRef={key => links.bind(forecast, key)}>
        <Glyph name="diamond">{() => <path d="M0 -7 L7 0 0 7 -7 0Z" fill="currentColor" />}</Glyph>
      </Layer>
      <Rule value={8} label="Target" />
    </Plot>;
  }
  return { default: Comparison };
});

const root = createRoot(document.querySelector('main'));
let state = { width: 360, north: 4, selected: null, forecasts: true };
function draw(update) {
  epoch++;
  state = { ...state, ...update };
  const { width, north, selected } = state;
  const data = [
    { id: 'route-1', route: 'North', wait: north, forecast: 3, trips: 52 },
    { id: 'route-2', route: 'East', wait: 0, forecast: 1, trips: 23 },
    { id: 'route-3', route: 'West', wait: null, forecast: 5, trips: 39 },
    { id: 'route-4', route: 'South', wait: 8, forecast: 7, trips: 12 },
  ];
  if (!state.forecasts) for (const row of data) row.forecast = null;
  flushSync(() => root.render(
    <DashboardContextProvider context={context} expectedCharts={expected} dataVersion="morning">
      <VizBar viewId="trips" field="route" width={width} height={200}
        data={data.map(row => ({ category: row.route, count: row.trips }))} />
      <Suspense fallback={<span role="status">Loading comparison</span>}>
        <Comparison data={data} width={width} selected={selected} />
      </Suspense>
    </DashboardContextProvider>
  ));
}

// This demo's receiver lives in the page. An external receiver would acknowledge
// only after both packets were accepted for this conversation and grant.
let descriptions, picture, turn;
async function receive() {
  try {
    turn = await assistant.prepareWithMeasurements(!!picture);
    descriptions = applyDashboardUpdate(descriptions, turn.packet);
    picture = applyMeasurementUpdate(picture, turn.measurements);
    if (!turn.measurements.ok) throw Error('Measurements refused: ' + turn.measurements.reason);
    if (!turn.current() || !descriptions || !picture) {
      throw Error('Refresh the view before using these measurements.');
    }
    turn.acknowledge();
    return { packet: turn.packet, measurements: turn.measurements, descriptions, picture };
  } catch (error) {
    descriptions = picture = turn = undefined;
    throw error;
  }
}

draw();
window.composition = {
  draw, receive, read: () => context.read(),
  point: request => turn.call('point_at_mark', request),
  close() { root.unmount(); links?.dispose(); assistant.dispose(); },
};
