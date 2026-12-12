import React, { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VizBar } from 'vizfootprint-ui';
import { extraChartPort } from './catalog.mjs';
import { location } from '../geo/picture.mjs';
import './panel.css';

// Use the approved recipe, not the main chart's totals. A source row is
// one observation even when its value is a count of thousands of people.
export function comparisonEvidence(state) {
  const data = extraChartPort(state).panels()[0]?.data;
  if (!data) return;
  const { bars, group, groups, measure } = data;
  const items = bars.map((bar, i) => ({
    ...bar, count: Number(bar.count.toFixed(group ? 0 : 2)), rowIds: [String(i)],
  }));
  const rows = new Map();
  for (const item of items) {
    if (!rows.has(item.category)) rows.set(item.category, new Map());
    rows.get(item.category).set(item.group, item);
  }
  const columns = group ? groups : [undefined];
  const percent = measure.unit === '%';
  const format = bar => {
    if (!bar) return 'Unavailable';
    if (group) return bar.count.toLocaleString('en-US');
    return bar.count.toFixed(2) + (percent ? '%' : '');
  };
  const describe = key => {
    const row = rows.get(key);
    if (!row) return;
    if (group) return columns.map(name => format(row.get(name)) + ' ' + name.toLowerCase()).join(' · ') + ' graduates';
    return format(row.get(undefined)) + (percent ? ' of listings' : ' ' + measure.unit);
  };
  return { data, items, rows, columns, describe, format };
}

export function Comparison({ state, selected, select, active, children, evidence = comparisonEvidence(state) }) {
  if (!evidence) return <p>Comparison unavailable for this view.</p>;
  const { data, items, rows, columns, format } = evidence;
  const { category, group, measure, title } = data;
  const highlighted = rows.get(active);
  const hover = highlighted && { hovered: new Set([...highlighted.values()].flatMap(bar => bar.rowIds)) };
  return <div className="edu-comparison">
    <h3>{title}</h3>
    {/* A saved plot has no actions. Keep its complete table available to readers. */}
    <div className="vzf" data-theme="light" inert={select ? undefined : ''}>
      <VizBar viewId="extra" data={items} ariaLabel={title} field={category.field} groupField={group?.field}
        width={group ? 540 : 560} height={group ? 276 : 231} selected={selected} hover={hover}
        onEmit={select && (event => select(state.tab === 'map' ? location(event.rawValue) ?? null : event.rawValue ?? null))}/>
    </div>
    {children}
    <table aria-label={title}>
      <thead><tr><th scope="col">{category.label}</th>
        {columns.map(name => <th key={name ?? measure.field} scope="col">{name ?? measure.label}</th>)}
      </tr></thead>
      <tbody>{[...rows].map(([key, row]) => <tr key={key} data-year={group ? key : undefined} data-active={active === key}>
        <th scope="row">{state.tab === 'map' ? location(key) ?? key : key}</th>
        {columns.map(name => <td key={name ?? measure.field}>{format(row.get(name))}</td>)}
      </tr>)}</tbody>
    </table>
    <small>{group ? 'Graduates · same scale for both groups' : measure.unit + ' · rounded to two decimals'}</small>
  </div>;
}

const wide = globalThis.matchMedia?.('(min-width:1040px) and (min-height:531px)');
function observe(refresh) {
  wide?.addEventListener('change', refresh);
  return () => wide?.removeEventListener('change', refresh);
}

export function AddedPanel({ state, select, selected, active, remove, children, onLayout }) {
  const [expanded, setExpanded] = useState(false);
  const desktop = useSyncExternalStore(observe, () => wide?.matches ?? false, () => false);
  const [original, toggle] = useState(false);
  const dialog = useRef();
  useLayoutEffect(() => {
    if (expanded && !desktop) dialog.current.showModal();
    else dialog.current.close();
  }, [expanded, desktop]);
  useLayoutEffect(() => {
    onLayout?.(desktop ? (original ? 'original' : 'extra') : 'compact');
  }, [desktop, original, onLayout]);
  const plot = <Comparison state={state} selected={selected} select={select} active={active}/>;
  const tools = <div className="heading"><strong>Added chart</strong>
    <button className="link" onClick={() => toggle(!original)}>{original ? 'Comparison' : 'Original view'}</button>
    <button className="link" onClick={remove}>Remove</button></div>;
  return <>
    <section className="card extra-card">
      {desktop && <div className="extra-large">{tools}{original ? children : plot}</div>}
      <div className="extra-compact"><button className="link" onClick={() => setExpanded(true)}>Open added chart</button>
        <button className="link" onClick={remove}>Remove</button></div>
    </section>
    <dialog ref={dialog} aria-label="Added comparison" className="extra-dialog" onClose={() => setExpanded(false)}>
      <button className="link" onClick={() => dialog.current.close()}>Close</button>
      {expanded && !desktop && plot}
    </dialog>
  </>;
}
