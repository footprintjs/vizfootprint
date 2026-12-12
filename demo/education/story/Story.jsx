import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { DashboardContextProvider, VizBar } from 'vizfootprint-ui';
import { schoolSource } from '../schools.mjs';
import { graduateSource } from '../graduates.mjs';
import { mapSource } from '../geo/institutions.mjs';
import { location as emirate } from '../geo/picture.mjs';
import { Comparison, comparisonEvidence } from '../additions/Panel.jsx';
import { Emirates } from '../geo/MapCard.jsx';
import { Pages } from './Pages.jsx';
import './Story.css';

const sources = {
  schools: ['Sector', 'School Explorer · Year unspecified', schoolSource],
  graduates: ['Year', 'UAE.Stat · 2020–2024', graduateSource],
  map: ['Emirate', 'Ministry HEI map · October 2026', mapSource],
};

// The words come from the delivered response. Link only complete, unambiguous
// labels that the assistant also identified in the saved chart.
function quote(text, labels, link) {
  if (!labels.length) return text;
  const escaped = labels.map(label => label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const words = new RegExp('(?<![\\p{L}\\p{N}])(' + escaped.join('|') + ')(?![\\p{L}\\p{N}])', 'iu');
  return text.split(words).map((part, i) => i % 2
    ? <button key={i} {...link(labels.find(name => name.toLowerCase() === part.toLowerCase()))}>{part}</button>
    : part);
}

function SavedMap({ selected, active }) {
  const frame = useRef();
  useLayoutEffect(() => {
    for (const region of frame.current.querySelectorAll('[data-region]')) {
      if (region.dataset.region === emirate(active)) region.setAttribute('data-education-cue', 'viewer');
      else region.removeAttribute('data-education-cue');
    }
  }, [active]);
  return <div ref={frame} className="story-geo" inert="">
    <Emirates selected={selected}/>
  </div>;
}

function Finding({ turn, print = false }) {
  const [active, focus] = useState();
  const timer = useRef();
  useLayoutEffect(() => () => clearTimeout(timer.current), []);
  const { bars, question, text, targets, scope } = turn;
  const [field, credit, href] = sources[turn.state.tab];
  const data = bars.map(({ label, measure }) => ({ category: label, count: measure }));
  const selected = bars.find(bar => bar.selected)?.label;
  const extra = turn.state.extra;
  const evidence = useMemo(() => extra ? comparisonEvidence(turn.state) : undefined, [turn.state]);
  const cited = [...new Set(targets)].filter(label => label && (!extra || evidence?.rows.has(label)) && bars.filter(bar =>
    bar.label.toLowerCase() === label.toLowerCase()).length === 1 && bars.some(bar => bar.label === label));
  const names = new Map(cited.map(label => [label, label]));
  if (turn.state.tab === 'map') {
    for (const label of cited) {
      const full = emirate(label);
      if (full) names.set(full, label);
    }
  }
  function color(name) {
    if (active) return active === name ? '#a75414' : '#acc7c2';
    return !cited.length || cited.includes(name) ? '#137267' : '#acc7c2';
  }
  function show(label) {
    clearTimeout(timer.current);
    focus(label);
  }
  function replay(index = 0) {
    show(cited[index]);
    if (index < cited.length) timer.current = setTimeout(() => replay(index + 1), 1350);
  }
  const link = label => ({
    'data-lit': active === label,
    onFocus: () => show(label), onBlur: () => show(),
    onPointerEnter: () => show(label), onPointerLeave: () => show(),
    onClick: () => show(label),
  });
  const marks = !!cited.length && <div className="story-marks">
    {cited.map(label => {
      const words = label + ' · ' + (extra ? evidence.describe(label)
        : bars.find(bar => bar.label === label).measure.toLocaleString('en-US'));
      return print ? <span key={label}>{words}</span> : <button key={label} {...link(label)}>{words}</button>;
    })}
    {!print && <button className="story-play" onClick={() => replay()}>▶ Replay</button>}
  </div>;
  return <article className="story-finding">
    <div className="story-copy">
      <div className="story-tag">{extra ? credit : scope}</div>
      {turn.state.tab === 'map' && !print && <SavedMap selected={turn.state.selected} active={active}/> }
      <h3>{question}</h3>
      <blockquote>{print ? text : quote(text, [...names.keys()], name => link(names.get(name)))}</blockquote>
    </div>
    <figure>
      {extra && <Comparison state={turn.state} evidence={evidence} selected={selected} active={active}>{marks}</Comparison>}
      {!extra && <div role="img" aria-label={[scope, ...bars.map(b => b.label + ' ' + b.measure)].join(', ')}>
        <div className="vzf" data-theme="light" inert="">
          <VizBar viewId={'saved-' + turn.id} field={field} data={data} width={420} height={255}
            selected={selected ?? null} colorOf={color} ariaLabel={scope}/>
        </div>
      </div>}
      <figcaption>
        {selected && <div>Saved selection · <strong>{selected}</strong></div>}
        {!extra && marks}
        {turn.state.tab === 'map' && <span>RAK = Ras Al Khaimah · UAQ = Umm Al Quwain · Unlisted = emirate unspecified</span>}
        <a href={href} rel="noreferrer" target="_blank">{credit} ↗</a>
      </figcaption>
    </figure>
  </article>;
}

export function Story({ turns, restore, close, remove }) {
  const dialog = useRef();
  const [index, select] = useState(0);
  const [mode, layout] = useState('slides');
  const [wide, expand] = useState(__SAVED_FINDINGS__.length > 0);
  const [printing, setPrinting] = useState(false);
  const position = Math.min(index, turns.length - 1);
  const turn = turns[position];
  const actions = turn && <>
    <button className="story-remove" onClick={() => remove(turn.id)}>Remove</button>
    <button className="story-restore" onClick={() => restore(turn.state)}>Open live view</button>
  </>;
  useLayoutEffect(() => {
    if (turn) dialog.current.querySelector('.story-page')?.focus({ preventScroll: true });
  }, [mode, wide]);

  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    node.querySelector('.story-page')?.focus({ preventScroll: true });
    const prepare = () => flushSync(() => setPrinting(true));
    const finish = () => setPrinting(false);
    window.addEventListener('beforeprint', prepare);
    window.addEventListener('afterprint', finish);
    return () => {
      window.removeEventListener('beforeprint', prepare);
      window.removeEventListener('afterprint', finish);
      node.close();
    };
  }, []);

  // Detached snapshots must never join the current dashboard description.
  return createPortal(<DashboardContextProvider context={null}>
    <dialog ref={dialog} className="edu-story" data-wide={wide} data-mode={mode} aria-label="Education story"
      onCancel={event => { event.preventDefault(); close(); }}>
      <div className="story-head">
        <h2>Education story</h2>
        {turn && <>
          <div className="story-mode" role="group" aria-label="Story layout">
            <button aria-pressed={mode === 'slides'} onClick={() => layout('slides')}>Slides</button>
            <button aria-pressed={mode === 'read'} onClick={() => layout('read')}>Read</button>
          </div>
          <button onClick={() => expand(!wide)}>{wide ? 'Window' : 'Full page'}</button>
          <button onClick={() => window.print()}>Print report</button>
        </>}
        <button onClick={close} aria-label="Close story" className="story-close">×</button>
      </div>
      <Pages mode={mode} turns={turns} index={position} select={select} render={item => <Finding turn={item}/>} actions={actions}/>
    </dialog>
    {printing && !!turn && <div className="story-report">
      <h1>UAE Education</h1>
      {turns.map((item, i) => <section key={item.id}>
        <h2>Step {i + 1} of {turns.length}</h2><Finding turn={item} print/>
      </section>)}
    </div>}
  </DashboardContextProvider>, document.body);
}
