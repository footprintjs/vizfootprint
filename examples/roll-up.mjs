// @example Put on each book how many loans point at it, and how long they were, from another table.
import assert from 'node:assert/strict';
import { rollup } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';

const books = [{ id: 'atlas' }, { id: 'novel' }, { id: 'poems' }];
const loans = [
  { book: 'atlas', days: 3 },
  { book: 'atlas', days: 5 },
  { book: 'novel', days: 14 },
  { book: 'sold', days: 1 }, // a book the shelves no longer hold
];

const session = buildDashboard({
  data: { books: { rows: books, key: 'id' }, loans: { rows: loans } },
  actors: {},
  encodings: [],
  defaultTable: 'books',
  // The relation is the permission to read the loans, and it says which loan is whose.
  relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
  analyses: {
    lent: {
      builtin: 'rollup',
      table: 'books',
      from: 'loans',
      measures: [
        { as: 'loans', expr: { op: 'count', args: [{ col: 'book' }] } },
        { as: 'days', expr: { op: 'sum', args: [{ col: 'days' }] } },
      ],
    },
  },
}, { analyses: [rollup] }).createSession();

const { result } = await session.declareAnalysis('lent');
// One loan is tied to no book here, and the act says so.
assert.deepEqual(result.output.tied, { total: 4, counted: 3, skipped: 1 });

const { rows } = await session.viewQuery({ columns: ['id', 'loans', 'days'], limit: 10 });
assert.deepEqual(rows, [
  { id: 'atlas', loans: 2, days: 8 },
  { id: 'novel', loans: 1, days: 14 },
  { id: 'poems', loans: 0, days: null }, // nobody took it: a count of 0, and no days to add up
]);
console.table(rows);
