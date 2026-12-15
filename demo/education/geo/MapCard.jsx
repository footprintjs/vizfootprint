import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VizMap } from 'vizfootprint-ui';
import { geo, attribution, source } from './boundaries.mjs';
import { institutions, mapSource } from './institutions.mjs';
import { unspecified as missing } from './picture.mjs';
import { records as directory } from './records.mjs';
import './MapCard.css';

const counts = geo.features.map(({ properties: { name: region } }) => ({
  region, value: institutions[region].length,
}));

const mapped = counts.reduce((n, row) => n + row.value, 0);
const wide = globalThis.matchMedia?.('(min-width:760px) and (min-height:531px)');
function observe(refresh) {
  wide?.addEventListener('change', refresh);
  return () => wide?.removeEventListener('change', refresh);
}

export function Emirates({ selected, select, screen, recordRef }) {
  return <div className="vzf geo-plot" data-theme="light">
    <VizMap geo={geo} data={counts} viewId="emirate-map" regionField="Emirate" recordRef={recordRef} valueLabel="listings" screen={screen}
      ariaLabel="Higher education listings by emirate" width={360} height={316}
      selected={selected === missing ? null : selected} onEmit={select && (({ rawValue }) => select(rawValue ?? null))}/>
  </div>;
}

function Directory({ selected, select }) {
  const [query, search] = useState('');
  useLayoutEffect(() => search(''), [selected]);
  const term = query.trim().toLowerCase();
  const rows = directory.filter(({ name, area, arabic }) => (!selected || selected === area) &&
    [name, arabic].some(text => text?.toLowerCase().includes(term)));
  return <div className="geo-directory">
    <select aria-label="Filter by emirate" value={selected ?? ''} onChange={e => select(e.target.value || null)}>
      <option value="">All listings ({directory.length})</option>
      {Object.entries(institutions).map(([area, list]) =>
        <option value={area} key={area}>{area} ({list.length})</option>)}
    </select>
    <input type="search" aria-label="Search institution names" placeholder="Search English or Arabic names"
      value={query} onChange={e => search(e.target.value)}/>
    <p role="status">{rows.length} {rows.length === 1 ? 'listing' : 'listings'} · {selected ?? 'All groups'}</p>
    <ul key={JSON.stringify([selected, term])} tabIndex={0} aria-label="Institutions">
      {rows.map(({ area, name, arabic, address, branches, region }) => <li key={name}>
        <details>
          <summary>{name}{!selected && <small>{area}</small>}</summary>
          {arabic && <p lang="ar" dir="rtl">{arabic}</p>}
          {region && <p>Region · {region}</p>}
          <p>{address ?? 'No address shown in this snapshot.'}</p>
          {branches && <p>Branches · {branches}</p>}
        </details>
      </li>)}
    </ul>
  </div>;
}

export function MapCard({ data: { selected }, select, screen, setScope, hint, recordRef }) {
  const dialog = useRef();
  const inline = useSyncExternalStore(observe, () => wide?.matches ?? false, () => false);
  const [expanded, expand] = useState(false);
  useLayoutEffect(() => {
    if (expanded) dialog.current.showModal();
    else dialog.current.close();
  }, [expanded]);
  // Only the inline map belongs to the guide. The directory dialog takes
  // exclusive focus. A compact or unmounted card leaves the bars alone.
  useLayoutEffect(() => {
    setScope(expanded ? 'dialog' : inline ? 'inline' : 'bars');
    return () => setScope('bars');
  }, [expanded, inline, setScope]);
  const summary = selected ? selected + ' · ' + institutions[selected].length :
    mapped + ' by emirate · ' + institutions[missing].length + ' unspecified';
  const overview = <span className="geo-overview"><span className="geo-base">{summary}</span><span className="geo-hint" role="status" ref={hint}/></span>;
  const credit = <a href={source} target="_blank" rel="noreferrer">{attribution} ↗</a>;
  // Mount exactly one chart. A hidden copy would publish a duplicate to the dashboard context.
  const map = <Emirates selected={selected} select={select} recordRef={expanded ? undefined : recordRef} screen={expanded ? undefined : screen}/>;
  return <section className="card breakdown geo-card">
    <div className="geo-head">
      {inline ? <h2>Emirate map</h2> : overview}
      <button type="button" aria-haspopup="dialog" onClick={() => expand(true)}>Open full map</button>
    </div>
    {inline && !expanded && map}
    {inline && <div className="geo-meta">{overview}{credit}</div>}
    <dialog ref={dialog} className="geo-dialog" aria-label="Emirate map and institutions" onCancel={() => expand(false)}>
      {expanded && <>
        <div className="geo-head"><strong>Map and institutions</strong>
          <button type="button" onClick={() => expand(false)}>Close</button></div>
        <div className="geo-body">
          <div className="geo-detail">{map}<p>{mapped} by emirate · {institutions[missing].length} with no emirate specified</p></div>
          <Directory selected={selected} select={select}/>
        </div>
        <div className="geo-meta">
          <a href={mapSource} target="_blank" rel="noreferrer">Ministry listings ↗</a>{credit}
        </div>
      </>}
    </dialog>
  </section>;
}
