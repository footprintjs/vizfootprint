import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { ChartFrame, DashboardContextProvider, VizBar, VizFrame, VizLine, createDashboardContext } from 'vizfootprint/ui';
import { createVizScreenTools } from 'vizfootprint/ui/pointer';

const host = document.querySelector('main');
const root = createRoot(host);
const dashboard = createDashboardContext();
const tools = createVizScreenTools({
  charts: [{ viewId: 'sales', field: 'region', title: 'Sales', unit: 'units' }],
  revision: () => 'same-viewer',
});

const events = [];
const sales = {
  layerId: 'units', kind: 'bar',
  render: layout => <VizBar {...layout} viewId="sales" field="region" markScreen={tools.marks('sales')} onEmit={event => events.push(event)}
    data={[{ category: 'East', count: 4 }, { category: 'West', count: 7 }]} />,
};
const draw = frame => flushSync(() => root.render(<DashboardContextProvider context={dashboard}>
  <ChartFrame>{size => <VizFrame {...size} {...frame} />}</ChartFrame>
</DashboardContextProvider>));
draw({ viewId: 'regions', layers: [sales] });

function weatherLayer(layerId, field, unit, high) {
  return {
    layerId, kind: 'line', ownY: true, yChannel: { field, unit },
    render: layout => <VizLine {...layout} viewId={layerId} valueField={field} dateField="day"
      fieldLabels={[{ field, unit }]} data={[{ at: 1, value: high / 2 }, { at: 2, value: high }]} />,
  };
}
const weather = independent => draw({
  viewId: 'weather', guide: 'per-layer', x: { scale: 'quantitative', label: 'Day' },
  words: independent ? 'Two scales. Left is temperature, right is rainfall. Heights are not comparable across them.' : undefined,
  domain: { x: [1, 2], y: independent ? undefined : [0, 30] },
  layers: [
    weatherLayer('temp', 'temperature', '°C', 20),
    independent ? weatherLayer('rain', 'rainfall', 'mm', 100) : weatherLayer('feels', 'apparent', '°C', 25),
  ],
});

const decoration = {
  layerId: 'shade',
  render: ({ width, height }) => <svg width={width} height={height} aria-hidden="true">
    <rect width={width} height={height} fill="orange" opacity={0.25} />
    <path d={`M 0 0 H ${width} V ${height} H 0 Z`} fill="transparent" style={{ pointerEvents: 'auto' }} />
  </svg>,
};

window.frameExample = {
  read: dashboard.read,
  weather,
  turn: dashboard.forTurn,
  events,
  decorate: on => {
    events.length = 0;
    draw({ viewId: 'regions', layers: [sales], overlay: on ? decoration : undefined });
  },
  measures: () => tools.call('chart_context', {}),
  point: ({ snapshot, marks }) => tools.call('point_at_mark', { snapshot, mark: marks[1].mark }),
};
