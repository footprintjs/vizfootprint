// Run in an app that installed the archive and nothing else. A page that calculates nothing needs no engine.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import manifest from 'vizfootprint/package.json' with { type: 'json' };
import { buildDashboard, openSession, vizAsTools } from 'vizfootprint';
import { serializeLog } from 'vizfootprint/log';

const missing = name => ({ code: 'ERR_MODULE_NOT_FOUND', message: new RegExp("Cannot find package '" + name + "'") });
await assert.rejects(import('footprintjs'), missing('footprintjs'));

// Only the door with the calculations asks for the engine. These others ask for an add-on of their own.
const addOns = ['./mcp', './mosaic', './ui', './studio', './vega-lite'];
const doors = Object.keys(manifest.exports).filter(door => !/\.(css|json)$/.test(door) && !addOns.some(name => door === name || door.startsWith(name + '/')));
assert(doors.length > 20, 'Few doors were tried: ' + doors.length);
for (const door of doors) {
  const opened = import('vizfootprint' + door.slice(1));
  if (door === './calculations') await assert.rejects(opened, missing('footprintjs'));
  else await opened;
}
// The same doors for the type check that follows, so that both read one list.
writeFileSync('plain.mts', doors.filter(door => door !== './calculations')
  .map((door, i) => 'import * as P' + i + " from 'vizfootprint" + door.slice(1) + "';").join('\n'));

const def = {
  data: { desks: { key: 'id', rows: [{ id: 'n', desk: 'North', wait: 8 }, { id: 's', desk: 'South', wait: 3 }] } },
  defaultTable: 'desks', actors: { queues: { actor: 'user' }, waits: { actor: 'user' } },
};
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'who waits longest?' };
const session = buildDashboard(def).createSession();
const pick = async value => {
  const act = await session.dispatch({ verb: 'select', viewId: 'queues', field: 'desk', value, cause });
  assert.equal(act.ok, true);
  return act.commit.id;
};
const seen = async () => (await session.viewQuery({ viewId: 'waits', columns: ['desk'] })).rows.map(row => row.desk);

// Pick, go back and pick something else. Both ways stay.
const north = await pick('North');
const south = await pick('South');
await session.seek(north);
assert.deepEqual(await seen(), ['North']);
await pick('South');
assert.equal(session.branches().length, 2);
await session.seek(south);
assert.deepEqual(await seen(), ['South']);

// An assistant writes a note and asks where a chart comes from. A calculation that the page did not bring is refused by name.
const tools = vizAsTools(session, { notes: { model: 'example' } });
const note = await tools.call('viz.note', { text: 'South waits three minutes.', refs: [{ span: [0, 5], commit: south }] });
assert.equal(note.ok, true);
const why = await tools.call('viz.why', { target: { kind: 'chart', viewId: 'waits' } });
assert.equal(why.ok, true);
const twice = await session.dispatch({ verb: 'analyze', analysisId: 'twice', def: { builtin: 'formula', table: 'desks', name: 'twice', expression: 'wait * 2' }, cause });
assert.equal(twice.ok, false);
assert.match(twice.rejection.detail, /did not bring the "formula" calculation/);

// Saved and opened again, with every step.
const opened = openSession(def);
assert.equal(opened.ok, true);
await opened.session.replay(serializeLog(session.log.records));
assert.equal(opened.session.log.records.length, session.log.records.length);
assert.deepEqual(opened.session.gaps(), []);
console.log('PASS — ' + (doors.length - 1) + ' doors opened and a session ran without the engine.');
