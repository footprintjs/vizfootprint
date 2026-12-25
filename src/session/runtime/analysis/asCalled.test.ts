/** AN ACT GOES BY ITS CALL (`asCalled.ts`), whatever the app does with its own objects while the act runs. */
import { flowChart } from 'footprintjs';
import { describe, expect, it } from 'vitest';
import { defineAnalysis, type ScalarOutput } from '../../../analysis/index.js';
import type { Cause } from '../../../cause/index.js';
import type { Row } from '../../../data/index.js';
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
}).createSession();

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
  ['the list of rows', overRows, (own) => { own.input!.length = 1; own.input!.push({ id: 'x', n: 50 }); }],
  ['a cell', overRows, (own) => { own.input![0]!.n = 50; }],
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

  // A copy of such a row would lose the cell, and the calculation would find nothing there.
  it('keeps a row whose cells a copy would lose', async () => {
    const plain = [[1, 2], [2, 3], [3, 5], [4, 9]].map(([at, n]) => ({ at, n }));
    class Leg { constructor(readonly at: number, private readonly own: number) {} get n() { return this.own; } }
    const ofAClass = plain.map(({ at, n }) => new Leg(at!, n!)) as unknown as Record<string, unknown>[];
    const computed = plain.map(({ at, n }) => Object.defineProperty({ at }, 'n', { get: () => n }) as Record<string, unknown>);
    const answer = async (input: Record<string, unknown>[]) => (await newSession().declareAnalysis('trend', { ...overRows(), input })).result;
    expect(await answer(plain)).toMatchObject({ ok: true });
    expect(await answer(ofAClass)).toEqual(await answer(plain));
    expect(await answer(computed)).toEqual(await answer(plain));
  });

  it('keeps what the list carries besides its rows, and a list of a class of the app\'s own', async () => {
    const plain = [{ at: 1, n: 2 }, { at: 2, n: 3 }];
    /** An analysis of the app that asks the list it was handed for more than its rows. */
    const asking = (ask: (rows: never) => unknown) => defineAnalysis<readonly Row[], ScalarOutput>({
      id: 'own', kind: 'transform', produces: 'scalar', inputs: [{ column: 'n' }],
      build: () => flowChart('look', () => {}, 'look').build(), toRunInput: () => ({}),
      readOutput: ({ input }) => ({ ok: true, output: { as: 'scalar', name: 'n', value: Number(ask(input as never)) } }),
    });
    const answer = async (input: Record<string, unknown>[], ask: (rows: never) => unknown) => (await newSession().declareAnalysis('own', { ...overRows(), input, def: asking(ask) })).result;
    const parsed = Object.assign([...plain], { columns: ['at', 'n'] }); // as d3's `csvParse` answers
    expect(await answer(parsed, (rows: typeof parsed) => rows.columns.length + rows.length)).toMatchObject({ ok: true, output: { value: 4 } });
    class Legs extends Array<Record<string, unknown>> {
      constructor(rows: Iterable<Record<string, unknown>>) { super(); for (const row of rows) this.push(row); }
      total() { return this.reduce((sum, row) => sum + Number(row['n']), 0); }
    }
    expect(await answer(new Legs(plain), (rows: Legs) => rows.total())).toMatchObject({ ok: true, output: { value: 5 } });
  });

  it('passes on what is not a list of rows as it is', () => {
    const table = { of: 'an analysis of the app' } as unknown as Record<string, unknown>[];
    expect(asCalled({ input: table }).input).toBe(table);
    const pairs = [['y', 7]] as unknown as Record<string, unknown>[];
    expect(asCalled({ input: pairs }).input![0]).toBe(pairs[0]);
  });
});
