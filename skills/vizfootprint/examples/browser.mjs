import { createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import 'vizfootprint-ui/styles.css';
import { mountAssistant } from './dashboard.mjs';
import { connect } from './chat.mjs';
import { scripted, show, change, start } from './model.mjs';

const byId = id => document.getElementById(id);
const rows = {
  queues: [{ category: 'Blue', count: 18 }, { category: 'Gold', count: 6 }],
  regions: [{ category: 'West', count: 14 }, { category: 'East', count: 10 }],
};
const root = createRoot(byId('charts'));
let app, ask, cursor, prior, sequence = 0;
const json = obj => JSON.stringify(obj, null, 2);
function draw(selected = {}) {
  flushSync(() => root.render(h(app.Board, {
    rows, version: 1, cursor, selected, onEmit(view, event) {
      cursor++;
      draw({ [view]: event.rawValue });
      run(change);
    },
  })));
}

async function run(question) {
  const id = ++sequence;
  byId('point').disabled = true;
  byId('status').textContent = '';
  try {
    const { answer, packet, results, priorTurns } = await ask(question);
    if (id !== sequence) return;
    const bytes = new TextEncoder().encode(JSON.stringify(packet)).length;
    const trace = results.map(r => r.name).join(' → ');
    byId('question').textContent = question;
    byId('answer').textContent = answer;
    byId('summary').textContent = packet.kind + ' · ' + bytes + ' bytes · ' + trace;
    byId('packet').textContent = json({ priorTurns, packet, results });
    byId('point').disabled = !cursor;
    if (!cursor) prior = results[0].result;
    byId('stale').disabled = !cursor || !prior?.ok;
  } catch (error) {
    if (id === sequence) byId('status').textContent = error.message;
  }
}

function restart() {
  app?.dispose();
  cursor = 0;
  const grant = () => 'local-example';
  app = mountAssistant(grant);
  ask = connect(app, scripted, grant);
  draw();
  run(start);
}
byId('point').onclick = () => run(show);
byId('reset').onclick = restart;
byId('stale').onclick = async () => {
  const test = app.prepare(false);
  const args = { snapshot: prior.snapshot, mark: prior.marks[0].mark };
  const answer = await test.call('point_at_mark', args);
  byId('status').textContent = answer.ok ? 'Unexpected point' : 'Old pointer refused · ' + answer.reason;
};
restart();
