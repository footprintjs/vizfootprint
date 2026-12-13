import { flushSync } from 'react-dom';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { ChartReview } from './additions/Review.jsx';
import { askTurn, point } from './conversation.mjs';

const live = __LIVE_EDUCATION__;
const errors = {
  409: 'This conversation expired. Start a new chat to continue.',
  422: 'The chart changed. Please ask again from its current view.',
  429: 'Please wait a moment before asking again.',
  504: 'The request timed out. Please try again.',
  unavailable: 'I could not read the current chart. Try again after it is visible.',
};

export function Assistant({ layout, extras, links, port, dashboard, data, state, cursor, save, saved }) {
  const [turns, setTurns] = useState([]);
  const [input, setInput] = useState('');
  const [waiting, setWaiting] = useState('');
  const [notice, setNotice] = useState('');
  const [cue, setCue] = useState('');
  const transcript = useRef();
  const sequence = useRef(0);
  const task = useRef();
  const base = useRef();
  const shown = useRef();
  const last = turns.at(-1);
  const prompts = live ? [data.selected ? 'What’s selected?' : 'Which leads?', 'How do they compare?', 'Which is lowest?'] :
    [data.selected ? 'Show my selection' : 'Show the highest', 'Compare the bars', 'Show the lowest'];

  useLayoutEffect(() => {
    if (task.current) {
      setNotice(task.current.waiting ? 'Chart changed. Ask again to use the new view.' : '');
      setWaiting('');
      setCue('');
      task.current = null;
    }
    return () => task.current?.controller.abort();
  }, [cursor, port, layout]);

  useLayoutEffect(() => {
    const box = transcript.current;
    const latest = !notice && !waiting && box.querySelector('.bubble.bot:last-child p');
    // On a short screen show the start of the answer, not just the last control.
    box.scrollTop = latest ? Math.max(0, box.scrollTop + latest.getBoundingClientRect().top
      - box.getBoundingClientRect().top - 6) : box.scrollHeight;
  }, [turns, waiting, notice]);

  function reset() {
    links.current?.clear();
    task.current?.controller.abort();
    task.current = base.current = null;
    shown.current = undefined;
    setTurns([]); setWaiting(''); setNotice(''); setCue(''); setInput('');
    void port.call('chart_context', {});
  }

  async function ask(value) {
    const question = value.trim();
    if (waiting || !question) return;
    // Clearing a linked highlight publishes a new comparison frame. Capture
    // the screen only after that transient frame is gone.
    flushSync(() => links.current?.clear());
    task.current?.controller.abort();
    const controller = new AbortController();
    const signal = controller.signal;
    const request = task.current = { controller, waiting: true };
    const current = dashboard.read();
    const valid = () => !signal.aborted && task.current === request && current === dashboard.read();
    setNotice(''); setCue(''); setWaiting(question); setInput('');
    try {
      const retained = base.current?.dashboard === dashboard ? base.current.current : undefined;
      base.current = null; // A failed, interrupted or unacknowledged turn requires a fresh full read.
      const result = await askTurn({ dashboard, layout, retained, valid, port, state, question, last, shown: shown.current, signal, live });
      if (!valid()) throw Error('422');
      base.current = (!live || result.retained === current.revision) ? { current, dashboard } : null;
      const turn = { ...result, id: 'live-' + (++sequence.current), question, cursor, state, scope: data.subject + ' · ' + data.label };
      shown.current = undefined;
      request.waiting = false;
      setWaiting('');
      setTurns(live ? [...turns.slice(-19), turn] : [turn]);
      if (turn.points.length) {
        const ok = await point({ points: turn.points, port, valid,
          landed: (i, region) => links.current?.point(turn.targets[i], region) });
        if (valid()) {
          // A pair is one request. Never confirm it from just the first landing.
          if (ok) shown.current = turn.pointerReceipt;
          setCue(ok ? 'shown' : 'could not display');
        }
      }
    } catch (error) {
      if (task.current !== request || signal.aborted) return;
      setWaiting('');
      setInput(question);
      setNotice(errors[error.message] ?? 'The chart guide could not complete this request. Please try again.');
    }
  }

  return <section className="card assistant">
    <div className="heading"><h2><span className="spark" aria-hidden="true">✦</span> Chart guide</h2>
      <span className="badge">{live ? 'Claude Haiku' : 'Scripted · local'}</span>
      <button className="new-chat link" onClick={reset}>New chat</button></div>
    <div className="transcript" ref={transcript} role="log" aria-label="Dashboard conversation" aria-live="polite">
      {!turns.length && !waiting && !notice && <div className="bubble bot"><p>Ask a question, change the chart and ask a follow-up.</p>
        {live && <div className="context">AgentFootprint sends your question, recent conversation and chart data to Claude.</div>}</div>}
      {turns.map(turn => <React.Fragment key={turn.id}>
        {live && <div className="bubble user">{turn.question}</div>}
        <div className="bubble bot">
          {live && <div className="context">{turn.scope}{turn.directoryEvidence && ' · DuckDB'}</div>}
          <p>{turn.text}</p>
          <details><summary>{turn.calls.join(' → ')}{last === turn && cue ? ' · ' + cue : ''}</summary>
            <pre>{JSON.stringify({ chart: turn.packet, bars: turn.bars, targets: turn.targets, directory: turn.directoryEvidence }, null, 2)}</pre>
          </details>
          {turn.proposal && <ChartReview turn={turn} port={extras} latest={last === turn && cursor === turn.cursor && !waiting}/>}
          {save && !turn.proposal && (saved.some(item => item.id === turn.id)
            ? <span className="context">Saved to story</span>
            : <button className="replay" onClick={() => save(turn)}>Save to story</button>)}
        </div>
      </React.Fragment>)}
      {waiting && <><div className="bubble user">{waiting}</div><div className="bubble bot">Reading the chart…</div></>}
      {notice && <div className="bubble bot">{notice}</div>}
    </div>
    <div className="prompts">{prompts.map(q => <button key={q} disabled={!!waiting} onClick={() => ask(q)}>{q}</button>)}</div>
    <form onSubmit={event => { event.preventDefault(); ask(input); }}>
      <input aria-label="Question about the chart" placeholder={'Ask about ' + data.label.toLowerCase() + '…'}
        value={input} maxLength={600} onChange={event => setInput(event.target.value)}/>
      <button aria-label="Ask" disabled={!!waiting || !input.trim()} type="submit">↑</button>
    </form>
  </section>;
}
