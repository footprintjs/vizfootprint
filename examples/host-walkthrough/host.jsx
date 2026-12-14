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
const recipe = { id: 'waits', title: 'Wait by desk', goal: 'compare', aggregate: 'mean',
  category: { field: 'desk' }, measure: { field: 'wait', unit: 'min' } };
// An unchanged chart makes a one-chart description delta useful on the next turn.
// It has no selection handler and the host grants no mark reader for it.
const volume = { ...recipe, id: 'tickets', title: 'Tickets by desk',
  measure: { field: 'tickets', unit: 'tickets' } };
const counts = buildChart(volume, [{ desk: 'North', tickets: 12 }, { desk: 'South', tickets: 22 }]);
const { id: viewId, title, category: { field }, measure: { unit } } = recipe;
const create = () => buildDashboard({
  data: { desks: { rows, key: 'id' } }, defaultTable: 'desks',
  actors: { [viewId]: { actor: 'user', label: title } },
}).createSession({ recordNoteCitations: true });

async function openView(session) {
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  return { view, layout: createDashboardChartHistory(view, [recipe]) };
}

const journal = openOrderedHistory(create(), identity);
const { view, layout } = await openView(journal.session);
let access = 1, epoch = 0;
const stop = view.subscribe(() => { epoch++; });
const revision = () => [identity.dataRevision, access, epoch].join('/');
const charts = dashboardChartTools({
  recipes: [recipe],
  current: () => ({ revision: revision(), visible: layout.visible(), rowsFor: id => id === viewId ? rows : undefined }),
  commit: change => change.revision === revision() && layout.commit(change),
});

const dashboard = createDashboardContext();
const assistant = createVizDashboardAssistant(dashboard, {
  charts: [{ viewId, field, title, unit }], describeOnly: [volume.id],
  revision, pointBeforeAnswer: true,
  scope: () => String(access), // The viewer and dataset are fixed in this example.
});
// Show just the chart names from each delivered description in the walkthrough.
function contextLabel(packet) {
  const changed = packet.kind === 'full' ? packet.charts : packet.changed.map(change => change.chart);
  return [packet.kind, ...changed.map(chart => chart.title)].join(' · ');
}

const dialogue = [];
let pending, noteId;

async function ask(question) {
  const last = dialogue.at(-1);
  const turn = assistant.prepare(!!last);
  const { packet } = turn;
  if (packet.kind === 'delta' && packet.base !== last?.packet.revision) throw Error('Need full context');
  const read = await turn.call('chart_context');
  if (!read.ok || read.charts.length !== 1) throw Error('Refresh the chart');
  const top = turn.leaders(read.charts[0].chart);
  if (!top.ok || top.leaders.length !== 1) throw Error('Need one verified longest wait');
  const [{ label: desk, mark }] = top.leaders;
  if (!last) {
    const point = await turn.call('point_at_mark', { snapshot: top.snapshot, mark });
    if (!point.ok || point.display !== 'shown' || !turn.current()) return;
  }
  const selected = read.marks.find(item => item.outline === 'selected');
  const text = last ? (selected?.label === last.desk ? 'Yes. ' : 'No. ') + last.text
    : desk + ' had the longest wait at ' + top.measure + ' ' + top.unit + '.';
  dialogue.push({ question, packet, text, desk });
  turn.acknowledge();
  render(text);
}

// Keep both functions in the host. Only pending.result can cross a tool boundary.
function propose(adding) {
  pending = adding ? charts.prepare('viz.add_chart', { goal: recipe.goal })
    : charts.prepare('viz.remove_chart', { id: viewId });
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
  if (filters[viewId].value !== desk) throw Error('Select the cited desk');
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
  const { view: replay, layout: restored } = await openView(session);
  let grant;
  const resolve = () => readNoteCitation(session, noteId, 0, { as: 'user', currentGrant: () => grant });
  if ((await resolve()).reason !== 'not-authorized') throw Error('Expected refusal without a grant');
  grant = {
    session, reader: 'user', revision: 'sample-policy',
    allows: (id, name) => id === viewId && name === field,
    allowsRows: (id, table, key) => id === viewId && table === 'desks' && key === 'id',
  };
  const hit = await resolve();
  if (!hit.ok || restored.visible().length) throw Error('Expected a cited row and a removed chart');
  await replay.seek(hit.commitId);
  const { filters, notes } = replay.getState();
  if (notes?.length || restored.visible()[0] !== viewId) throw Error('Expected the chart before the note');
  await replay.seek(noteId);
  if (replay.getState().notes.length !== 1 || restored.visible()[0] !== viewId) throw Error('Missing note or chart');
  // The host also permits this viewer to read the original public comparison.
  root.render(<>
    <output>Replayed {filters[viewId].value} · row {hit.rowIds.join(',')} · {viewId}</output>
    <DashboardChart recipe={recipe} data={buildChart(recipe, rows)} />
  </>);
  replay.dispose();
}

const root = createRoot(document.querySelector('main'));
function render(message) {
  const { commits, cursor, filters } = view.getState();
  const selected = filters?.[viewId]?.value;
  const [panel] = charts.panels();
  root.render(<div style={{ maxWidth: 420 }}>
    <output>{message} · {commits.length} {commits.length === 1 ? 'step' : 'steps'}</output>
    {pending ? <>
      <button onClick={() => decide(false)}>Decline</button>
      <button onClick={() => decide(true)}>Approve {pending.result.action}</button>
      {!panel && !noteId && <button onClick={() => { access++; }}>Renew access</button>}
    </> : <button onClick={() => propose(!panel)}>{panel ? 'Propose removal' : 'Propose comparison'}</button>}
    {panel?.data && <DashboardContextProvider context={dashboard} cursor={cursor} dataVersion={identity.dataRevision}>
      <h2>{title} ({unit})</h2>
      <DashboardChart {...panel} layout="plot" width={420} height={220} markScreen={assistant.marks(viewId)}
        selected={selected ?? null} onEmit={async event => { await view.emit(viewId, event); render('Selected'); }} />
      <h2>{volume.title}</h2>
      <DashboardChart recipe={volume} data={counts} layout="plot" width={420} height={160} />
      {!!dialogue.length && <p>{contextLabel(dialogue.at(-1).packet)}</p>}
      {!dialogue.length && <button onClick={() => ask('Which desk had the longest wait?')}>Ask</button>}
      {selected && dialogue.length === 1 && <button onClick={() => ask('Did I choose that desk?')}>Follow up</button>}
      {dialogue.length === 2 && selected === dialogue[0].desk && !noteId && <button onClick={save}>Save finding</button>}
    </DashboardContextProvider>}
    {noteId && !panel && <button onClick={reopen}>Reopen</button>}
  </div>);
}
render('Ready');
