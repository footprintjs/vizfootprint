// @example Go inside a box of a network, and see another table follow.
import assert from 'node:assert/strict';
import { buildDashboard } from 'vizfootprint/def';
import { networkInside } from 'vizfootprint/ui/binding';
import { createSessionView, sessionSource } from 'vizfootprint/ui/session';

// A small shop. `area` and `dept` say what a thing is inside of. The van is in none.
const things = [
  { thing: 'door', area: 'Front', dept: null },
  { thing: 'till', area: 'Front', dept: null },
  { thing: 'oven', area: 'Back', dept: 'Bakery' },
  { thing: 'mixer', area: 'Back', dept: 'Bakery' },
  { thing: 'shelf', area: 'Back', dept: null },
  { thing: 'van', area: null, dept: null },
];
const asks = [['door', 'till'], ['till', 'oven'], ['till', 'shelf'], ['mixer', 'oven'], ['oven', 'shelf'], ['shelf', 'van']]
  .map(([from, to], at) => ({ ask: at + 1, from, to }));
const faults = [
  { fault: 'The door sticks', thing: 'door' },
  { fault: 'Too hot', thing: 'oven' },
  { fault: 'Loud', thing: 'mixer' },
  { fault: 'Light is out', thing: 'shelf' },
];

const session = buildDashboard({
  data: {
    things: { rows: things, key: 'thing', levels: ['area', 'dept'] },
    asks: { rows: asks, key: 'ask' },
    faults: { rows: faults, key: 'fault' },
  },
  defaultTable: 'things',
  actors: { shop: { actor: 'user' }, faults: { actor: 'user' } },
  encodings: [
    { viewId: 'shop', chartKind: 'network', channels: ['x', 'y'], layers: [
      { layerId: 'things', table: 'things', chartKind: 'point', channels: ['x', 'y'] },
      { layerId: 'asks', table: 'asks', chartKind: 'line', channels: ['x', 'y'] },
    ] },
    { viewId: 'faults', chartKind: 'table', channels: ['x'], layers: [{ layerId: 'list', table: 'faults', chartKind: 'table', channels: ['x'] }] },
  ],
  relations: [
    { from: { table: 'asks', column: 'from' }, to: { table: 'things', column: 'thing' }, end: 'source' },
    { from: { table: 'asks', column: 'to' }, to: { table: 'things', column: 'thing' }, end: 'target' },
    { from: { table: 'faults', column: 'thing' }, to: { table: 'things', column: 'thing' } },
  ],
}).createSession();

const view = createSessionView(sessionSource(session), { as: 'user' });
const inside = networkInside(session, view, { views: { nodes: 'shop~things', edges: 'shop~asks' } });
await view.refresh();

/** The open map once its rows are there, and the faults the other chart shows. */
async function look() {
  while (inside.getState().status === 'loading') await new Promise(done => setTimeout(done, 1));
  const now = inside.getState();
  assert.equal(now.status, 'ready', now.rejected);
  const { path, nodes } = now.map;
  const listed = await session.viewQuery({ viewId: 'faults~list' });
  return { path, here: nodes.filter(node => !node.beside).map(node => node.key), beside: nodes.filter(node => node.beside).map(node => node.key), faults: listed.rows.map(row => row.fault) };
}

const answers = { outside: await look() };

// A step inside is one ordinary select, on the column of the box.
const open = (field, rawValue) => view.emit('shop~things', { rawValue, encoding: { kind: 'point', field } });
assert.deepEqual(await open('area', 'Back'), { ok: true });
answers.back = await look();
assert.deepEqual(await open('dept', 'Bakery'), { ok: true });
answers.bakery = await look();
assert.deepEqual(answers, {
  outside: { path: [], here: ['Front', 'Back', 'van'], beside: [], faults: ['The door sticks', 'Too hot', 'Loud', 'Light is out'] },
  back: { path: ['Back'], here: ['Bakery', 'shelf'], beside: ['Front', 'van'], faults: ['Too hot', 'Loud', 'Light is out'] },
  bakery: { path: ['Back', 'Bakery'], here: ['oven', 'mixer'], beside: ['Front', 'shelf'], faults: ['Too hot', 'Loud'] },
});

// The open map is worked out from that select, so a step back leaves the bakery.
await view.stepBack();
assert.deepEqual(await look(), answers.back);
inside.dispose();
console.log(JSON.stringify(answers));
