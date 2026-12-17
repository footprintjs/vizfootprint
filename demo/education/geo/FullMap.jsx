import React, { useEffect, useLayoutEffect, useState } from 'react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, DashboardContextProvider, matchEmission, pointEmission, sessionSource, useSessionView } from 'vizfootprint/ui';
import { GeoMap } from 'vizfootprint/ui/geo';
import { institutions } from './institutions.mjs';
import { areaChoice, areas } from './selection.mjs';

const id = 'directory-map';
const field = 'Emirate';
const rows = Object.entries(institutions).map(([Emirate, list]) => ({ Emirate, total: list.length }));

function openView() {
  const dashboard = buildDashboard({
    meta: { title: 'UAE institutions' }, data: { counts: { key: field, rows } }, defaultTable: 'counts',
    actors: { [id]: { actor: 'user' } },
    encodings: [{ viewId: id, chartKind: 'map', channels: ['region'], initial: { region: field } }],
  });
  return createSessionView(sessionSource(dashboard.createSession()), { as: 'user' });
}

// The camera and its history belong to this dialog. Only a changed
// selection (including a Back or Forward step) updates the dashboard.
export default function FullMap({ geo, counts, selected, select, Directory, caption }) {
  const [view] = useState(openView);
  const [opening] = useState(selected);
  const [ready, setReady] = useState(false);
  const [notice, report] = useState('');
  const state = useSessionView(view);
  const step = state.activePathIds.indexOf(state.cursor) + 1;
  const result = outcome => report(outcome.ok ? '' : outcome.sentence);

  useEffect(() => {
    let closed = false;
    async function start() {
      await view.refresh();
      if (closed) return;
      const first = opening?.values ? matchEmission(field, areas(opening)) : pointEmission(field, opening);
      const outcome = await view.emit(id, first, 'Open full map');
      if (!closed) outcome.ok ? setReady(true) : result(outcome);
    }
    start().catch(() => report('Could not open the map session.'));
    return () => { closed = true; view.dispose(); };
  }, [opening, view]);

  useLayoutEffect(() => {
    if (!ready) return;
    const held = state.selections.find(clause => clause.viewId === id);
    const next = held ? areaChoice({ encoding: { kind: held.kind }, rawValue: held.value }, { map: true }) : null;
    if (JSON.stringify(areas(next)) !== JSON.stringify(areas(selected))) select(next);
  }, [ready, state, selected, select]);

  if (!ready) return <p role="status">{notice || 'Opening map…'}</p>;
  return <DashboardContextProvider context={null}>
    <div className="geo-detail vzf" data-theme="light">
      <GeoMap view={view} viewId={id} geo={geo} data={counts} regionField={field} valueLabel="listings"
        ariaLabel="Higher education listings by emirate" width={490} height={335}/>
      <div className="geo-history">
        <button disabled={step <= 1} onClick={() => view.stepBack().then(result)}>Back</button>
        <output data-map-cursor={state.cursor}>Map step {step} of {state.activePathIds.length}</output>
        <button disabled={step === state.activePathIds.length} onClick={() => view.stepForward().then(result)}>Forward</button>
      </div>
      {notice && <p role="alert">{notice}</p>}
      <p>{caption}. Zoom and pan leave the directory unchanged.</p>
    </div>
    <Directory selected={selected} select={area => view.emit(id, pointEmission(field, area)).then(result)}/>
  </DashboardContextProvider>;
}
