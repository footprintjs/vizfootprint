/**
 * WHAT A ROLLUP COSTS, through a real session: a dashboard, a declared
 * relation, one act. Bundled by `run.mjs`, prints one JSON object.
 */
import { cpus } from 'node:os';
import { rollup } from '../../src/calculations/index.js';
import { buildDashboard } from '../../src/def/index.js';
import { mulberry32 } from '../layout/gen.js';
import { spin, stats, timeOnce } from '../layout/measure.js';

const SHAPES = [
  { loans: 10_000, books: 1_000, measures: 6 },
  { loans: 100_000, books: 1_000, measures: 6 },
  { loans: 100_000, books: 1_000, measures: 1 },
  { loans: 100_000, books: 50_000, measures: 6 },
];
const REPS = 7;
const MEASURES = (['count', 'countDistinct', 'sum', 'mean', 'min', 'max'] as const).map((op) => ({ as: op, expr: { op, args: [{ col: 'days' }] } }));
const round = (ms: number): number => Math.round(ms * 10) / 10;

/** A library: `loans` rows, each naming a book. One in ten names a book the library does not have. */
function library({ loans, books, measures }: (typeof SHAPES)[number]) {
  const random = mulberry32(7);
  const book = (): string => (random() < 0.1 ? 'sold' : `b${Math.floor(random() * books)}`);
  return buildDashboard({
    meta: { title: 'a library' },
    data: {
      books: { rows: Array.from({ length: books }, (_, at) => ({ id: `b${at}` })), key: 'id' },
      loans: { rows: Array.from({ length: loans }, () => ({ days: Math.floor(random() * 60), book: book() })) },
    },
    relations: [{ from: { table: 'loans', column: 'book' }, to: { table: 'books', column: 'id' } }],
    actors: {},
    defaultTable: 'books',
    analyses: { lent: { builtin: 'rollup', table: 'books', from: 'loans', measures: MEASURES.slice(0, measures) } },
  }, { analyses: [rollup] });
}

async function measure(shape: (typeof SHAPES)[number]) {
  const dashboard = library(shape);
  const wall: number[] = [];
  let tied = 0;
  for (let rep = 0; rep <= REPS; rep += 1) {
    const session = dashboard.createSession();
    const before = performance.now();
    const act = await session.declareAnalysis('lent');
    if (rep > 0) wall.push(performance.now() - before); // the first is the warm-up, thrown away
    if (act.gap !== undefined) throw new Error(act.gap.detail);
    const { output } = act.result as { output: { tied: { counted: number } } };
    tied = output.tied.counted;
  }
  return { ...shape, tied, medianMs: round(stats(wall).median), maxMs: round(Math.max(...wall)) };
}

const read = timeOnce(() => spin(40)).ms;
const rows: Awaited<ReturnType<typeof measure>>[] = [];
for (const shape of SHAPES) rows.push(await measure(shape));
const clock = Math.abs(read - 40) < 8;
/** Ten times the rows must cost more than twice the time, or the clock is not timing the act. */
const grows = rows[1]!.medianMs > 2 * rows[0]!.medianMs;
console.log(JSON.stringify({ node: process.version, platform: `${process.platform} ${process.arch}`, cpu: cpus()[0]?.model ?? 'unknown', reps: REPS, controls: { clockAskedMs: 40, clockReadMs: round(read), clock, grows, live: clock && grows }, rows }));
