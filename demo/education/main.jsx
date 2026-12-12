import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'vizfootprint-ui/styles.css';
import './page.css';
import { Explorer } from './Explorer.jsx';
import { initial, picture, format } from './measurements.mjs';

function Dashboard() {
  const [state, update] = useState(initial('schools'));
  const data = picture(state);
  const tabs = { schools: 'Schools', graduates: 'Higher education' };
  const move = patch => update({ ...state, ...patch, cursor: (state.cursor ?? 0) + 1 });
  return <>
    <header><div className="bar">
      <div className="brand"><svg aria-hidden="true" width="35" height="32" viewBox="0 0 35 32">
        <path fill="#167365" d="M0 2l15 8v21L0 23z"/><path fill="#d89848" d="M18 10L33 2v21l-15 8z"/>
        <path fill="#65a896" d="M5 0l11 5 10-5-10 9z"/></svg>UAE Education</div>
      <nav aria-label="Dataset">{Object.entries(tabs).map(([tab, title]) =>
        <button key={tab} aria-pressed={state.tab === tab} onClick={() => update(initial(tab))}>{title}</button>)}</nav>
      <a className="origin" href={data.source} target="_blank" rel="noreferrer">View source ↗</a>
    </div></header>
    <main>
      <div className="heading intro"><div><p className="kicker">United Arab Emirates &nbsp; / &nbsp; Open data</p>
        <h1>{data.school ? 'Schools at a glance' : 'Higher education graduates'}</h1></div>
        <span className="scope">{data.school ? 'School Explorer' : '2020 – 2024'} &nbsp;·&nbsp; {data.name}</span>
      </div>
      <section className="metrics" aria-label="Choose chart measure">{Object.entries(data.keys).map(([key, label]) =>
        <button key={key} onClick={() => move({ metric: key })} aria-pressed={key === data.metric}>
          <span>{label}</span><strong>{format(data.values[key])}</strong>
        </button>)}</section>
      <Explorer key={[state.tab, data.field, data.metric].join('-')} data={data} cursor={state.cursor ?? 0}
        select={value => move({ selected: value === data.selected ? null : value })}
        choose={field => move({ field })}/>
      <footer><a href={data.source} target="_blank" rel="noreferrer">{data.scope} ↗</a>
        <span>{data.caveat}</span><span>Built with VizFootprint · Local copy of the published figures</span></footer>
    </main>
  </>;
}
createRoot(document.getElementById('root')).render(<Dashboard/>);
