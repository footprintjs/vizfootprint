import React, { useEffect, useRef, useState } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint-ui';
import { createVizScreenTools } from 'vizfootprint-ui/pointer';
import { format } from './measurements.mjs';
import { Assistant } from './Assistant.jsx';
import { Breakdown } from './Breakdown.jsx';

function tools(data) {
  const { title, fieldName, label, subject } = data;
  const chart = { viewId: 'comparison', title: title + ' · ' + subject, field: fieldName, unit: data.metric === 'total' ? 'graduates' : label.toLowerCase() };
  return {
    port: createVizScreenTools({ charts: [chart], revision: () => chart.title }),
    dashboard: createDashboardContext({ metadata: {
      comparison: { title: chart.title, channels: { y: { label, unit: label } } },
    } }),
  };
}

export function Explorer({ data, select, choose, cursor }) {
  const [{ port, dashboard }] = useState(() => tools(data));
  useEffect(() => () => port.dispose(), [port]);
  const plot = useRef(null);
  const reveal = () => plot.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
  const highlight = data.selected ?? (data.school ? null : '2024');
  const colors = label => label === 'Private' ? '#c18135' : label === highlight ? '#0c5048' : '#248877';
  const { students, teachers } = data.values;
  const caption = data.school ?
    (students / teachers).toFixed(1) + ' students per teacher across ' + (data.selected ? data.selected.toLowerCase() + ' schools' : 'both sectors') :
    format(data.values.total) + ' graduates in ' + data.year + ' · ' + data.subject;
  return <div className="layout">
    <section className="card plot">
      <div className="heading"><div><p className="kicker">{data.subject}</p><h2>{data.title}</h2></div>
        <button className="link" onClick={() => select(null)} disabled={!data.selected}>Clear focus</button></div>
      <div ref={plot} className="vzf chart" data-theme="light">
        <DashboardContextProvider context={dashboard} cursor={cursor} dataVersion={1}>
          <VizBar viewId="comparison" field={data.fieldName} ariaLabel={data.title} data={data.rows}
            width={510} height={267} selected={data.selected} colorOf={colors} screen={port.bar('comparison')}
            onEmit={event => {
              if (data.rows.some(r => r.category === event.rawValue)) select(event.rawValue);
            }}/>
        </DashboardContextProvider>
      </div>
      <p className="caption">{caption}</p>
    </section>
    <Breakdown data={data} select={value => { reveal(); select(value); }} choose={field => { reveal(); choose(field); }}/>
    <Assistant data={data} reveal={reveal} cursor={cursor} port={port} dashboard={dashboard}/>
  </div>;
}
