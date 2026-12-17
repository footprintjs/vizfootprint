import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  VizBar, VizBoxPlot, VizHeatmap, VizHistogram, VizLine, VizMap, VizNetwork,
  VizScatter, VizTable, selectionForView, createDashboardContext, DashboardContextProvider,
} from 'vizfootprint/ui';
import { createChartAccess, ChartAccess } from 'vizfootprint/ui/accessibility';
import { IconArray, Headline } from 'vizfootprint/ui/infographic';

const geo = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature', properties: { name: 'North' },
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
  }],
};
const bars = [{ category: 'North', count: 8 }, { category: 'West', count: 0 }];

function Overview(props) {
  const [context] = useState(createDashboardContext);
  const [access] = useState(() => createChartAccess(context, { viewId: props.viewId, unit: 'orders' }));
  const [orders, update] = useState(8);
  return <DashboardContextProvider context={context}>
    <VizBar {...props} field="desk" ariaLabel="Orders by desk" markScreen={access.screen}
      data={[{ category: 'North', count: orders }, { category: 'West', count: 3 }]} />
    <ChartAccess access={access} announce />
    <button className="vzf-btn" type="button" onClick={() => update(n => n + 1)}>Add an order to North</button>
  </DashboardContextProvider>;
}

function figureSelection({ viewId, selection, onEmit }) {
  return {
    id: viewId, selectedKey: selection.clauses.get(viewId)?.value,
    onSelect: rawValue => onEmit({ rawValue, encoding: { kind: 'point', field: 'id' } }),
  };
}

function ChangingValue(props) {
  const [value, show] = useState(8);
  return <>
    <Headline {...figureSelection(props)} label="Wait" field="wait" unit="minutes"
      recordKey="North" value={value} callout="Pilot desk only." />
    <button className="vzf-btn" type="button" onClick={() => show(null)}>Withdraw value</button>
  </>;
}

const examples = {
  Icons: p => <IconArray {...figureSelection(p)} label="Occupied" field="seats" unit="seats"
    recordKey={7} value={7} total={12} callout="North wing only." />,
  Overview: p => <Overview {...p} />,
  Bar: p => <VizBar {...p} field="desk" data={bars} />,
  Empty: p => <VizBar {...p} field="desk" data={[]} />,
  // Deliberately malformed JS input. A missing count must stay distinct from zero.
  Missing: p => <VizBar {...p} field="desk" data={[...bars, { category: 'East', count: null }]} />,
  Box: p => <VizBoxPlot {...p} xField="desk" yField="minutes" data={[
    { category: 'North', count: 9, whiskerLo: 1, q1: 3, median: 4, q3: 6, whiskerHi: 8, outliers: [] },
  ]} />,
  Heatmap: p => <VizHeatmap {...p} xField="minutes" yField="desk"
    data={[{ y: 'North', x0: 2, x1: 5, count: 8 }]} />,
  Histogram: p => <VizHistogram {...p} field="minutes"
    data={[{ x0: 0, x1: 5, count: 8 }, { x0: 5, x1: 10, count: 3 }]} />,
  Line: p => <VizLine {...p} encoding={{ x: 'day', y: 'minutes', color: 'desk' }} selectSeries legend={false}
    data={['North', 'West'].flatMap((series, i) => [1, 2].map(at => ({ at, series, value: at + i })))} />,
  Map: p => <VizMap {...p} geo={geo} regionField="region" data={[{ region: 'North', value: 8 }]} />,
  Network: p => <VizNetwork {...p} keyField="desk" ariaLabel="Routes between desks"
    nodes={[{ id: 'North', x: 0, y: 0 }, { id: 'West', x: 1, y: 1 }]}
    edges={[{ source: 'North', target: 'West', sx: 0, sy: 0, tx: 1, ty: 1 }]} />,
  Scatter: p => <VizScatter {...p} labelField="desk" data={[
    { id: 'a', x: 1, y: 4, row: { desk: 'North' } },
    { id: 'b', x: 1, y: 4, row: { desk: 'West' } },
  ]} />,
  Table: p => <VizTable {...p} width={264} ariaLabel="Wait by desk" columns={['id', 'minutes']}
    data={[{ id: 'North', minutes: 8 }, { id: 'West', minutes: 3 }]} />,
  Headline: () => <Headline id="wait" label="Wait" field="wait" unit="minutes"
    recordKey="North" value={8} comparison={{ label: 'target', value: 20, unit: 'hours' }} />,
  Unavailable: p => <ChangingValue {...p} />,
};

function Example({ name }) {
  const [events, setEvents] = useState([]);
  const last = events.at(-1);
  const clauses = last?.rawValue == null ? [] : [{ ...last.encoding, viewId: name, value: last.rawValue }];
  const chart = examples[name]({
    viewId: name, selection: selectionForView(clauses, name),
    onEmit: event => setEvents(list => [...list, event]),
  });
  return <>
    <div>{chart}</div>
    <footer>
      <button className="vzf-btn" type="button" onClick={() => setEvents([])}>Clear history</button>
      <strong>Selections received</strong>
      <pre>{JSON.stringify(events.map(e => e.rawValue))}</pre>
    </footer>
  </>;
}

function Page() {
  const [name, choose] = useState('Icons');
  return <>
    <header>
      <strong className="vzf-section-head">VizFootprint</strong>
      <h1>Chart accessibility checks</h1>
      <p>Choose an example and press Tab. On interactive marks, Enter selects and Space clears.</p>
    </header>
    <label>Example<select aria-describedby="task" value={name} onChange={event => choose(event.target.value)}>
      {Object.keys(examples).map(option => <option key={option}>{option}</option>)}
    </select></label>
    <p id="task">{TASKS[name]}</p>
    <Example key={name} name={name} />
  </>;
}
createRoot(document.querySelector('main')).render(<Page />);
