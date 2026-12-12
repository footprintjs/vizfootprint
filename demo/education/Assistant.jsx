import React, { useRef, useState, useEffect } from 'react';
import { inspect } from './guide.mjs';

export function Assistant({ port, dashboard, data, reveal, cursor }) {
  const [reply, setReply] = useState();
  const [input, setInput] = useState('');
  const generation = useRef(0);
  const base = useRef();
  useEffect(() => () => { generation.current++; }, [data.selected]);
  const ask = async question => {
    if (!question.trim()) return;
    const id = ++generation.current;
    if (/\b(point|show|highlight)\b/i.test(question)) {
      reveal();
      await new Promise(requestAnimationFrame);
    }
    if (generation.current !== id) return;
    const current = dashboard.read();
    const packet = dashboard.forTurn(base.current);
    const response = await inspect(port, question, data.school, active?.target);
    if (generation.current !== id || current !== dashboard.read()) return;
    base.current = current;
    setReply({ ...response, question, packet, cursor });
    setInput('');
  };
  const active = reply?.cursor === cursor ? reply : null;
  const prompts = [data.selected ? 'Show my selection' : 'Show the highest', 'Compare the bars', 'Show the lowest'];
  return <section className="card assistant">
    <div className="heading"><h2><span className="spark" aria-hidden="true">✦</span> Chart guide</h2>
      <span className="badge">Scripted · local</span></div>
    <p aria-live="polite">{active ? active.text : 'Ask about the current chart or pick a question to see the evidence.'}</p>
    <div className="prompts">{prompts.map(q => <button key={q} onClick={() => ask(q)}>{q}</button>)}</div>
    <form onSubmit={event => { event.preventDefault(); ask(input); }}>
      <input aria-label="Question about the chart" placeholder={'Ask about ' + data.label.toLowerCase() + '…'}
        value={input} maxLength={180} onChange={event => setInput(event.target.value)}/>
      <button aria-label="Ask" type="submit">↑</button>
    </form>
    {active && <details><summary>{active.calls.join(' → ')} {active.shown && ' · shown'}</summary>
      <pre>{JSON.stringify(active.packet, null, 2)}</pre></details>}
  </section>;
}
