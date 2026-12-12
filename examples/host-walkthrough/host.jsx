// One viewer, one immutable public dataset. The questions and viewer decisions
// are scripted. Chart measurements, approvals and history use the installed APIs.
import { createRoot } from 'react-dom/client';
import { buildDashboard } from 'vizfootprint/def';
import { buildChart, dashboardChartTools } from 'vizfootprint/dashboard-charts';
import { vizAsTools } from 'vizfootprint/agent';
import { openOrderedHistory, readNoteCitation, restoreOrderedHistory } from 'vizfootprint/session';
import { createDashboardContext, DashboardContextProvider, createSessionView, sessionSource } from 'vizfootprint-ui';
import { createVizDashboardAssistant } from 'vizfootprint-ui/pointer';
import { createDashboardChartHistory, DashboardChart } from 'vizfootprint-studio/dashboard-charts';

const rows = [{ id: 'n', desk: 'North', wait: 8 }, { id: 's', desk: 'South', wait: 3 }];
const identity = { stream: 'desks', generation: '1', dataRevision: 'sample-1' };
const create = () => buildDashboard({
  data: { desks: { rows, key: 'id' } }, defaultTable: 'desks',
  actors: { waits: { actor: 'user', label: 'Wait by desk' } },
}).createSession({ recordNoteCitations: true });
const recipes = [{ id: 'waits', title: 'Wait by desk', goal: 'compare', aggregate: 'mean',
  category: { field: 'desk' }, measure: { field: 'wait', unit: 'min' } }];
const journal = openOrderedHistory(create(), identity);
const view = createSessionView(sessionSource(journal.session), { as: 'user' });
await view.refresh();
const layout = createDashboardChartHistory(view, recipes);
let access = 1, epoch = 0;
const stop = view.subscribe(() => { epoch++; });
const revision = () => [identity.dataRevision, access, epoch].join('/');
const charts = dashboardChartTools({
  recipes,
  current: () => ({ revision: revision(), visible: layout.visible(), rowsFor: id => id === 'waits' ? rows : undefined }),
  commit: change => change.revision === revision() && layout.commit(change),
});

const dashboard = createDashboardContext();
const assistant = createVizDashboardAssistant(dashboard, {
  charts: [{ viewId: 'waits', field: 'desk', title: 'Wait by desk', unit: 'min' }],
  revision,
  scope: () => String(access), // The viewer and dataset are fixed in this example.
});
const dialogue = [];
let pending, noteId;

// This scripted receiver gets the prior messages, never the host's approval handles.
function answer({ question, prior, packet, read }) {
  const [high, low] = read.marks.toSorted((a, b) => b.measure - a.measure);
  if (high.measure === low.measure) throw Error('No unique longest wait');
  const last = prior.at(-1);
  if (packet.kind === 'delta' && packet.base !== last?.packet.revision) throw Error('Need full context');
  const selected = read.marks.find(mark => mark.outline === 'selected');
  const text = last ? (selected?.label === last.desk ? 'Yes. ' : 'No. ') + last.text
    : high.label + ' had the longest wait at ' + high.measure + ' min.';
  return { question, packet, text, desk: high.label };
}

async function ask(question) {
  const turn = assistant.prepare(dialogue.length > 0);
  const read = await turn.call('chart_context');
  if (!turn.current() || !read.ok || read.charts[0].omitted || read.marks.length !== 2) throw Error('Refresh the chart');
  const reply = answer({ question, prior: dialogue, packet: turn.packet, read });
  dialogue.push(reply);
  turn.acknowledge();
  render(reply.text);
}

// Keep both functions in the host. Only pending.result can cross a tool boundary.
function propose(adding) {
  pending = adding ? charts.prepare('viz.add_chart', { goal: 'compare' })
    : charts.prepare('viz.remove_chart', { id: 'waits' });
  if (pending.status !== 'ready') throw Error(pending.reason);
  render(pending.result.title);
}
async function decide(approve) {
  const held = pending;
  pending = undefined;
  const result = approve ? await held.approve() : held.decline();
  render(result.status);
}

async function save() {
  const notes = vizAsTools(journal.session, { notes: { model: 'scripted' } });
  const { cursor, filters } = view.getState();
  const { desk, text } = dialogue[0];
  if (filters.waits.value !== desk) throw Error('Select the cited desk');
  const saved = await notes.call('viz.note', {
    text, refs: [{ span: [0, desk.length], commit: cursor }],
  });
  if (!saved.ok) throw Error('Could not save note');
  await view.refresh();
  noteId = view.getState().cursor;
  render('Saved');
}

async function reopen() {
  const { body, sha256 } = await journal.checkpoint();
  stop();
  assistant.dispose();
  view.dispose();
  const { session } = await restoreOrderedHistory(create, identity, body, sha256);
  const replay = createSessionView(sessionSource(session), { as: 'user' });
  await replay.refresh();
  const restored = createDashboardChartHistory(replay, recipes);
  let grant;
  const resolve = () => readNoteCitation(session, noteId, 0, { as: 'user', currentGrant: () => grant });
  if ((await resolve()).reason !== 'not-authorized') throw Error('Expected refusal without a grant');
  grant = {
    session, reader: 'user', revision: 'sample-policy',
    allows: (id, field) => id === 'waits' && field === 'desk',
    allowsRows: (id, table, key) => id === 'waits' && table === 'desks' && key === 'id',
  };
  const hit = await resolve();
  if (!hit.ok || restored.visible().length) throw Error('Expected a cited row and a removed chart');
  await replay.seek(hit.commitId);
  const { filters, notes } = replay.getState();
  if (notes?.length || restored.visible()[0] !== 'waits') throw Error('Expected the chart before the note');
  await replay.seek(noteId);
  if (replay.getState().notes.length !== 1) throw Error('Missing note');
  // The host also permits this viewer to read the original public comparison.
  const recipe = recipes.find(item => item.id === restored.visible()[0]);
  root.render(<>
    <output>Replayed {filters.waits.value} · row {hit.rowIds.join(',')} · {recipe.id}</output>
    <DashboardChart recipe={recipe} data={buildChart(recipe, rows)} />
  </>);
  replay.dispose();
}

const root = createRoot(document.querySelector('main'));
function render(message) {
  const { commits, cursor, filters } = view.getState();
  const selected = filters?.waits?.value;
  const [panel] = charts.panels();
  root.render(<>
    <output>{message} · {commits.length} {commits.length === 1 ? 'step' : 'steps'}</output>
    {pending ? <>
      <button onClick={() => decide(false)}>Decline</button>
      <button onClick={() => decide(true)}>Approve {pending.result.action}</button>
      {!panel && !noteId && <button onClick={() => { access++; }}>Renew access</button>}
    </> : <button onClick={() => propose(!panel)}>{panel ? 'Propose removal' : 'Propose comparison'}</button>}
    {panel?.data && <DashboardContextProvider context={dashboard} cursor={cursor} dataVersion={identity.dataRevision}>
      <h2>{panel.recipe.title} (min)</h2>
      <DashboardChart {...panel} layout="plot" width={420} height={220} markScreen={assistant.marks('waits')}
        selected={selected ?? null} onEmit={async event => { await view.emit('waits', event); render('Selected'); }} />
      {!dialogue.length && <button onClick={() => ask('Which desk had the longest wait?')}>Ask</button>}
      {selected && dialogue.length === 1 && <button onClick={() => ask('Did I choose that desk?')}>Follow up</button>}
      {dialogue.length === 2 && selected === dialogue[0].desk && !noteId && <button onClick={save}>Save finding</button>}
    </DashboardContextProvider>}
    {noteId && !panel && <button onClick={reopen}>Reopen</button>}
  </>);
}
render('Ready');
