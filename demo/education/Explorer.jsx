import { linkLocations } from './geo/emphasis.mjs';
import { AddedPanel } from './additions/Panel.jsx';
import { extraChartPort } from './additions/catalog.mjs';
import { MapCard } from './geo/MapCard.jsx';
import { barLabel, location } from './geo/picture.mjs';
import React, { useLayoutEffect, useRef, useMemo, useState } from 'react';
import { createDashboardContext, DashboardContextProvider, VizBar } from 'vizfootprint-ui';
import { createVizScreenTools, LINGER_MS } from 'vizfootprint-ui/pointer';
import { expectedViews, format, screenVersion } from './measurements.mjs';
import { Assistant } from './Assistant.jsx';
import { Breakdown } from './Breakdown.jsx';

function tools(data, epoch, scope) {
  const { title, fieldName, label, subject } = data;
  const chart = { viewId: 'comparison', title: title + ' · ' + subject, field: fieldName, unit: data.metric === 'total' ? 'graduates' : label.toLowerCase() };
  const charts = [chart];
  if (scope === 'inline') charts.push({ viewId: 'emirate-map', field: fieldName, title: 'Emirate map', unit: chart.unit });
  return {
    port: createVizScreenTools({ charts, glide: true, showCursor: true,
      revision: () => scope === 'dialog' ? null : chart.title + epoch.current }),
    dashboard: createDashboardContext({ metadata: {
      comparison: { title: chart.title, channels: { y: { label, unit: label } } },
    } }),
  };
}

// Only the companion should render on a linked cue. Re-rendering the primary
// VizBar would correctly invalidate the pointer that just landed on it.
function LinkedPanel({ receiver, ...props }) {
  const [active, display] = useState();
  useLayoutEffect(() => {
    display(undefined);
    receiver.current = display;
    return () => { receiver.current = null; };
  }, [receiver, props.state.cursor]);
  return <AddedPanel {...props} active={active}/>;
}

export function Explorer({ save, saved, state, data, select, choose, cursor, changeExtra }) {
  const epoch = useRef(cursor);
  const [mapScope, setScope] = useState('bars');
  const scope = data.map ? mapScope : 'bars';
  const [panel, setPanel] = useState('extra');
  const layout = state.extra && panel !== 'original' ? panel :
    data.map ? (scope === 'inline' ? 'map' : 'compact') : state.extra ? 'original' : 'base';
  const expected = useMemo(() => expectedViews(state, layout), [state.tab, state.extra, layout]);
  const hint = useRef(), links = useRef();
  const receiver = useRef();
  const map = useMemo(() => data.map && scope !== 'dialog' ? linkLocations(data.rows, hint) : null,
    [data.map, cursor, scope, layout]);
  useLayoutEffect(() => {
    let timer;
    function clear() {
      clearTimeout(timer);
      map?.clear();
      receiver.current?.(undefined);
    }
    links.current = {
      clear,
      point(label, region) {
        clear();
        map?.point(label, region);
        if (state.extra) {
          receiver.current?.(label);
          timer = setTimeout(clear, LINGER_MS);
        }
      },
    };
    return () => { clearTimeout(timer); map?.clear(); links.current = null; };
  }, [cursor, map, state.extra]);
  const extras = useMemo(() => extraChartPort(state, change => {
    if (String(epoch.current) !== change.revision) return false;
    changeExtra(change.after[0] ?? null);
    return true;
  }, () => epoch.current === cursor), [cursor]);
  const { port, dashboard } = useMemo(() => tools(data, epoch, scope), [state.tab, data.field, data.metric, scope]);
  useLayoutEffect(() => { epoch.current = cursor; }, [cursor]);
  useLayoutEffect(() => () => port.dispose(), [port]);
  const selected = data.map && data.selected ? barLabel(data.selected) : data.selected;
  const highlight = selected ?? (state.tab === 'graduates' ? '2024' : null);
  const colors = label => label === 'Unlisted' ? '#7b8688' : label === 'Private' ? '#c18135' : label === highlight ? '#0c5048' : '#248877';
  const { students, teachers } = data.values;
  const mapFocus = data.rows.find(r => r.category === selected);
  const caption = data.map ? (mapFocus ?
    data.selected + ' · ' + mapFocus.count + ' of ' + data.values.institutions + ' listings (' +
    (100 * mapFocus.count / data.values.institutions).toFixed(1) + '%)' :
    data.values.located + ' listings grouped by emirate. ' + data.values.unknown + ' have no published emirate.') : data.school ?
    (students / teachers).toFixed(1) + ' students per teacher across ' + (data.selected ? data.selected.toLowerCase() + ' schools' : 'both sectors') :
    format(data.values.total) + ' graduates in ' + data.year + ' · ' + data.subject;
  const companion = data.map ? <MapCard data={data} select={select} setScope={setScope} hint={hint} recordRef={map?.region}
    screen={scope === 'inline' ? port.marks('emirate-map') : undefined}/> : <Breakdown data={data} select={select} choose={choose}/>;
  return <div className="layout">
    <DashboardContextProvider context={dashboard} expectedCharts={expected} cursor={cursor} dataVersion={screenVersion(state, layout)}>
    <section className="card plot">
      <div className="heading"><div><p className="kicker">{data.subject}</p><h2>{data.title}</h2></div>
        <button className="link" onClick={() => select(null)} disabled={!data.selected}>Clear focus</button></div>
      <div className="vzf chart" data-theme="light">
          <VizBar viewId="comparison" field={data.fieldName} recordRef={map?.bar} ariaLabel={data.title} data={data.rows}
            width={510} height={267} selected={selected} colorOf={colors} screen={port.bar('comparison')}
            onEmit={event => {
              if (event.rawValue == null) select(null);
              else if (data.rows.some(r => r.category === event.rawValue)) select(data.map ? location(event.rawValue) : event.rawValue);
            }}/>
      </div>
      <p className="caption">{caption}</p>
    </section>
    {state.extra ? <LinkedPanel receiver={receiver} onLayout={setPanel} state={state} select={select} selected={selected} remove={() => {
      const held = extras.prepare('remove_chart', { id: state.extra });
      if (held.status === 'ready') void held.approve();
    }}>{companion}</LinkedPanel> : companion}
    </DashboardContextProvider>
    <Assistant layout={layout} extras={extras} links={links} save={save} saved={saved} data={data} state={state} cursor={cursor} port={port} dashboard={dashboard}/>
  </div>;
}
