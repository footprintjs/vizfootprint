import React from 'react';
import { fields, graduates } from './graduates.mjs';
import { format, percent } from './measurements.mjs';
import { schools, sectors } from './schools.mjs';

function Sectors({ data, select }) {
  return <>
    <p className="kicker">Share of the total</p><h2>Public and private</h2>
    <div className="legend">{sectors.map(({ sector }) =>
      <button key={sector} aria-pressed={data.selected === sector} onClick={() => select(sector)}>
        <i className={sector}/>{sector}
      </button>)}</div>
    {Object.entries(data.keys).map(([key, name]) => {
      const total = schools()[key];
      return <div className="share" key={key}>
        <div><b>{name}</b><span>{format(total)}</span></div>
        <div className="split" aria-label={name}>{sectors.map(row =>
          <button key={row.sector} className={row.sector} style={{ flex: row[key] }}
            aria-label={row.sector + ' ' + name + ' ' + percent(row[key], total)}
            title={format(row[key])} onClick={() => select(row.sector)}>{percent(row[key], total)}</button>
        )}</div>
      </div>;
    })}
    <p className="explain">Each row uses its own total. Select a segment to focus on that sector.</p>
  </>;
}

function Study({ data, choose }) {
  const rank = fields.map(f => ({ ...f, value: graduates(data.year, f.id)[data.metric] }))
    .sort((a, b) => b.value - a.value);
  return <>
    <p className="kicker">{data.name} · {data.label}</p>
    <div className="heading"><h2>Fields of study</h2><button className="link" onClick={() => choose('all')}>All fields</button></div>
    <div className="ranking">{rank.map(f => <button key={f.id} title={f.name} aria-label={f.name + ' ' + format(f.value)}
      aria-pressed={data.field === f.id} onClick={() => choose(f.id)}>
      <span>{f.short}</span><span className="track"><i style={{ width: percent(f.value, rank[0].value) }}/></span>
      <b>{format(f.value)}</b></button>)}</div>
  </>;
}

export function Breakdown({ data, select, choose }) {
  return <section className="card breakdown">{data.school ?
    <Sectors data={data} select={select}/> : <Study data={data} choose={choose}/>}</section>;
}
