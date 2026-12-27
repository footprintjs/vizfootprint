/** AN ACT GOES BY ITS CALL (`asCalled.ts`), whatever the app does with its own objects while the act runs. */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { type AnalysisModule, type ScalarOutput } from '../../../analysis/index.js';
import { allCalculations, defineAnalysis } from '../../../calculations/index.js';
import type { Cause } from '../../../cause/index.js';
import { buildDashboard } from '../../../def/index.js';
import type { AnalysisCommit, DeclareAnalysisOptions } from '../../types.js';
import { asCalled } from './asCalled.js';

/** An app's own object, before the library's `readonly`. */
type Own = { -readonly [K in keyof DeclareAnalysisOptions]: DeclareAnalysisOptions[K] } & { cause: Cause; input?: Record<string, unknown>[] };

const newSession = () => buildDashboard({
  data: {
    legs: { rows: [{ id: 'a', n: 1 }, { id: 'b', n: 2 }], key: 'id' },
    cars: { rows: [{ id: 'a', n: 100 }, { id: 'b', n: 200 }], key: 'id' },
  },
  defaultTable: 'legs', actors: { sheet: { actor: 'user' } },
  analyses: { byId: { builtin: 'groupBy', by: 'id', measure: 'n' }, trend: { builtin: 'correlation', x: 'at', y: 'n' } },
}, { analyses: allCalculations }).createSession();

const overTable = (): Own => ({ table: 'legs', cause: { requestedBy: 'agent', computedBy: 'agent', intent: 'first' }, correlationId: 'one' });
const overRows = (): Own => ({ input: [{ id: 'y', n: 7 }, { id: 'z', n: 9 }], cause: { requestedBy: 'user', computedBy: 'user', intent: 'first' } });

const CHANGES: readonly (readonly [string, () => Own, (own: Own) => void])[] = [
  ['the table', overTable, (own) => { own.table = 'cars'; }],
  ['the actor in the cause', overTable, (own) => { own.cause.requestedBy = 'user'; }],
  ['the words in the cause', overTable, (own) => { own.cause.intent = 'second'; }],
  ['the cause', overTable, (own) => { own.cause = { requestedBy: 'user', computedBy: 'user', intent: 'second' }; }],
  ['the actor', overTable, (own) => { own.as = 'user'; }],
  ['the correlation id', overTable, (own) => { own.correlationId = 'two'; }],
  ['the definition', () => ({ ...overTable(), def: { builtin: 'groupBy', by: 'id', measure: 'n' } }), (own) => { delete own.def; }],
  ['the rows', overRows, (own) => { own.input = [{ id: 'x', n: 50 }]; }],
];

/** What an act leaves: its answer, and what its commit says. */
const left = ({ result, commit, gap }: AnalysisCommit) => ({ result, gap, value: commit?.value, cause: commit?.cause, correlationId: commit?.correlationId });

describe('an act goes by its call', () => {
  it.each(CHANGES)('through declareAnalysis: %s, changed after the call, does not count', async (_what, call, change) => {
    const alone = left(await newSession().declareAnalysis('byId', call()));
    expect(alone.value).toMatchObject({ id: 'byId', table: 'legs' });
    const own = call();
    const act = newSession().declareAnalysis('byId', own);
    change(own);
    expect(left(await act)).toEqual(alone);
  });

  it.each(CHANGES)('through dispatch: %s, changed after the call, does not count', async (_what, call, change) => {
    const alone = await newSession().dispatch({ verb: 'analyze', analysisId: 'byId', ...call() });
    expect(alone).toMatchObject({ ok: true });
    const own = { verb: 'analyze' as const, analysisId: 'byId', ...call() };
    const act = newSession().dispatch(own);
    change(own);
    const disturbed = await act;
    expect(disturbed.ok && left(disturbed.analysis!)).toEqual(alone.ok && left(alone.analysis!));
  });
});

describe('what the call said', () => {
  it('counts an option that the object inherits', async () => {
    const defaults: DeclareAnalysisOptions = { table: 'cars', correlationId: 'one', cause: overRows().cause };
    const act = await newSession().declareAnalysis('byId', Object.create(defaults) as DeclareAnalysisOptions);
    expect(act.commit).toMatchObject({ value: { table: 'cars' }, correlationId: 'one', cause: { intent: 'first' } });
  });

  it('is still refused in the same words when its cause cannot be read', async () => {
    const cause = { requestedBy: 'nobody', computedBy: 'user' } as unknown as Cause;
    expect(asCalled({ cause }).cause).toBe(cause);
    await expect(newSession().declareAnalysis('byId', { cause })).rejects.toThrow('invalid Cause: requestedBy must be one of');
  });
});

/** The rows are the app's own. An analysis written in code may know them as objects, and over a copy it would answer with another number and no error. */
describe('an analysis written in code gets the very list and rows that the app hands in', () => {
  type Legs = { id: string; n: number; rank?: number }[];
  const total = (rows: Legs) => rows.reduce((sum, row) => sum + row.n, 0);

  it.each<readonly [string, (rows: Legs) => (handed: Legs) => number, number]>([
    ['rows it finds in a Set', (rows) => { const picked = new Set([rows[0], rows[2]]); return (handed) => total(handed.filter((row) => picked.has(row))); }, 8],
    ['weights it keeps beside the rows', (rows) => { const weights = new WeakMap(rows.map((row, at) => [row, at + 1])); return (handed) => handed.reduce((sum, row) => sum + row.n * (weights.get(row) ?? 0), 0); }, 26],
    ['the place of a row', (rows) => (handed) => handed.indexOf(rows[1]!), 1],
    ['the list itself', (rows) => (handed) => (handed === rows ? 1 : 0), 1],
    ['a cell that nobody reads, and that throws', (rows) => { Object.defineProperty(rows[0], 'extra', { enumerable: true, get: () => { throw new Error('not loaded'); } }); return total; }, 12],
  ])('%s', async (_what, prepare, value) => {
    const rows: Legs = [{ id: 'x', n: 3 }, { id: 'y', n: 4 }, { id: 'z', n: 5 }];
    const ask = prepare(rows);
    const own = defineAnalysis<Legs, ScalarOutput>({
      id: 'own', kind: 'transform', produces: 'scalar', inputs: [{ column: 'n' }],
      build: () => flowChart('look', () => {}, 'look').build(), toRunInput: () => ({}),
      readOutput: ({ input }) => { for (const row of input) row.rank = row.n; return { ok: true, output: { as: 'scalar', name: 'n', value: ask(input) } }; },
    });
    const act = await newSession().declareAnalysis('own', { ...overRows(), input: rows, def: own as AnalysisModule });
    expect(act.result).toMatchObject({ ok: true, output: { value } });
    expect(rows.map((row) => row.rank)).toEqual([3, 4, 5]); // and what it writes on a row, the app finds there
  });
});
