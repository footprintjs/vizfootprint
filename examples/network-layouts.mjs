// @example Lay a network out from top to bottom, on shelves and by distance, each in its own columns.
import assert from 'node:assert/strict';
import { layout } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';

// A small bakery. `shelf` and `slot` say where an item is kept. Toast is made to order and has no shelf.
const items = [
  { item: 'flour', shelf: 0, slot: 0 },
  { item: 'water', shelf: 0, slot: 1 },
  { item: 'dough', shelf: 1, slot: 0 },
  { item: 'bread', shelf: 2, slot: 0 },
  { item: 'toast', shelf: null, slot: null },
];
const steps = [
  { uses: 'flour', makes: 'dough' },
  { uses: 'water', makes: 'dough' },
  { uses: 'dough', makes: 'bread' },
  { uses: 'bread', makes: 'toast' },
];

const places = { builtin: 'layout', table: 'items', key: 'item', edges: 'steps' };
const session = buildDashboard({
  data: { items: { rows: items, key: 'item' }, steps: { rows: steps } },
  actors: {},
  encodings: [],
  defaultTable: 'items',
  relations: [
    { from: { table: 'steps', column: 'uses' }, to: { table: 'items', column: 'item' }, end: 'source' },
    { from: { table: 'steps', column: 'makes' }, to: { table: 'items', column: 'item' }, end: 'target' },
  ],
  analyses: {
    recipe: { ...places, algo: 'layered', width: 100, height: 40, xColumn: 'recipe_x', yColumn: 'recipe_y' },
    pantry: { ...places, algo: 'grid', row: 'shelf', column: 'slot', width: 100, height: 40, xColumn: 'pantry_x', yColumn: 'pantry_y' },
    // No `from` and `to` anywhere: the relations name the two edge columns.
    nearness: { ...places, algo: 'stress', xColumn: 'near_x', yColumn: 'near_y' },
  },
}, { analyses: [layout] }).createSession();

for (const name of ['recipe', 'pantry', 'nearness']) assert.equal((await session.declareAnalysis(name)).gap, undefined);

const { rows } = await session.viewQuery({ columns: ['item', 'recipe_x', 'recipe_y', 'pantry_x', 'pantry_y', 'near_x', 'near_y'], limit: 10 });
const map = (x, y) => Object.fromEntries(rows.map(row => [row.item, row[x] === null ? null : [row[x], row[y]]]));

// Each position is the middle of a box. A larger y is drawn higher up.
const answers = { recipe: map('recipe_x', 'recipe_y'), pantry: map('pantry_x', 'pantry_y') };
assert.deepEqual(answers, {
  recipe: { flour: [50, -20], water: [198, -20], dough: [124, -140], bread: [124, -260], toast: [124, -380] },
  pantry: { flour: [50, -20], water: [198, -20], dough: [50, -108], bread: [50, -196], toast: null },
});

// `stress` counts in steps along the edges: toast is one step from bread and three from flour.
const near = map('near_x', 'near_y');
const apart = (a, b) => Math.hypot(near[a][0] - near[b][0], near[a][1] - near[b][1]);
assert.ok(apart('toast', 'bread') < apart('toast', 'flour'));
console.log(JSON.stringify(answers));
