// @example Follow a network upstream and downstream, one step or all the way.
import assert from 'node:assert/strict';
import { buildDashboard } from 'vizfootprint/def';

// A small bakery. Each row of `steps` turns one item into another.
const items = ['wheat', 'flour', 'water', 'dough', 'bread', 'pizza', 'toast'].map(item => ({ item }));
const steps = [
  { uses: 'wheat', makes: 'flour' },
  { uses: 'flour', makes: 'dough' },
  { uses: 'water', makes: 'dough' },
  { uses: 'dough', makes: 'bread' },
  { uses: 'dough', makes: 'pizza' },
  { uses: 'bread', makes: 'toast' },
];

const session = buildDashboard({
  data: { items: { rows: items, key: 'item' }, steps: { rows: steps } },
  actors: { recipe: { actor: 'user', label: 'Recipe' } },
  encodings: [{ viewId: 'recipe', chartKind: 'table', channels: ['x'] }],
  capabilities: [{ viewId: 'recipe', canProbe: true, encodings: ['point', 'neighbourhood'] }],
  defaultTable: 'steps',
  relations: [
    { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, label: 'uses', end: 'source' },
    { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, label: 'makes', end: 'target' },
  ],
}).createSession();

const cause = { requestedBy: 'user', computedBy: 'user' };
const select = async ask => {
  const landed = await session.dispatch({ verb: 'select', viewId: 'recipe', cause, ...ask });
  assert.equal(landed.ok, true);
  const rows = await session.selectedRows('steps');
  return rows.map(row => `${row.uses} > ${row.makes}`);
};

const answers = {
  // All the way: a walk, by name.
  'leads to dough': await select({ field: 'uses', seed: 'dough', walk: { derivation: 'upstream' } }),
  'dough leads to': await select({ field: 'uses', seed: 'dough', walk: { derivation: 'downstream' } }),
  // One step: a point on the column at that end.
  'makes dough': await select({ field: 'makes', value: 'dough' }),
  'uses dough': await select({ field: 'uses', value: 'dough' }),
};

assert.deepEqual(answers, {
  'leads to dough': ['wheat > flour', 'flour > dough', 'water > dough'],
  'dough leads to': ['dough > bread', 'dough > pizza', 'bread > toast'],
  'makes dough': ['flour > dough', 'water > dough'],
  'uses dough': ['dough > bread', 'dough > pizza'],
});
console.log(JSON.stringify(answers));
