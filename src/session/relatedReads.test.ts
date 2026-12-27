/**
 * An analysis may read a table BESIDE its own — and only where a declared
 * relation joins the two. The relation is the permission: the door refuses in a
 * sentence and lands nothing; the rows come back through the ONE input path, at
 * the cursor, wearing their logical names, under that table's own clauses; the
 * replay arm reads them the same way; and `why()` names the brush that shaped
 * them, because a related table read under a selection really is a causal input.
 *
 * The laws are `../def/README.md` ("Relations", law 6) and `./README.md`, law 1.
 */

import { describe, expect, it } from 'vitest';
import { flowChart } from 'footprintjs';
import { buildDashboard, layerAddress } from '../def/index.js';
import type { DashboardDef, RelationDecl } from '../def/index.js';
import { defineAnalysis } from '../analysis/index.js';
import type { ColumnsOutput } from '../analysis/index.js';
import type { DefinedAnalysis } from '../analysis/types/definition.js';
import { reject, type DataProvider, type Row } from '../data/index.js';
import { makeNetworkDef } from '../def/network.fixture.js';
import type { Cause } from '../cause/index.js';
import { allCalculations } from '../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const EDGES_ADDRESS = layerAddress('net', 'edges');

/** `edges.source → nodes.id` and `edges.target → nodes.id` — the demo's own two edges. */
const RELATIONS: readonly RelationDecl[] = [
  { from: { table: 'edges', column: 'source' }, to: { table: 'nodes', column: 'id' } },
  { from: { table: 'edges', column: 'target' }, to: { table: 'nodes', column: 'id' } },
];

/**
 * A columns analysis on `nodes` that cannot be computed from `nodes` alone: the
 * pull on each node is the weight of the edges touching it, and the weights are
 * on the OTHER table. `weight` names the edge column to sum, so the same
 * analysis can be pointed at a column an earlier act derived.
 */
function pullAnalysis(opts: { id: string; weight: string; reads?: readonly string[] }): DefinedAnalysis<readonly Row[], ColumnsOutput> {
  return defineAnalysis<readonly Row[], ColumnsOutput>({
    id: opts.id,
    kind: 'transform',
    produces: 'columns',
    inputs: [{ column: 'id', role: 'group' }],
    reads: opts.reads ?? ['edges'],
    build: () =>
      flowChart<Record<string, unknown>>(
        'load the node ids and the edges',
        (scope) => {
          const args = scope.$getArgs<{ ids: string[]; ties: { s: string; t: string; w: number }[] }>();
          scope.$setValue('nodeIds', args.ids);
          scope.$setValue('edgeTies', args.ties); // a committed key is never an input key — footprintjs guards those as readonly
        },
        'load',
      )
        .addFunction(
          'sum the weight of the edges touching each node',
          (scope) => {
            const ids = scope.$getValue('nodeIds') as string[];
            const ties = scope.$getValue('edgeTies') as { s: string; t: string; w: number }[];
            scope.$setValue('pull', ids.map((id) => ties.filter((e) => e.s === id || e.t === id).reduce((sum, e) => sum + e.w, 0)));
          },
          'sum',
        )
        .build(),
    toRunInput: (rows, related) => ({
      ids: rows.map((r) => String(r['id'])),
      ties: (related['edges'] ?? []).map((e) => ({ s: String(e['source']), t: String(e['target']), w: Number(e[opts.weight] ?? 0) })),
    }),
    readOutput: () => ({ ok: true, output: { as: 'columns', table: 'nodes', columns: { pull: { type: 'int' } } } }),
  });
}

const netWith = (extra: Partial<DashboardDef>): DashboardDef => makeNetworkDef(undefined, extra);
const joined = (analyses: DashboardDef['analyses']): DashboardDef => netWith({ relations: RELATIONS, analyses });
const sessionOn = (def: DashboardDef) => buildDashboard(def, { analyses: allCalculations }).createSession();

/** The `pull` column as it now stands, in node order. */
async function pullOn(s: ReturnType<typeof sessionOn>): Promise<unknown[]> {
  const res = await s.viewQuery({ columns: ['id', 'pull'], limit: 20 });
  return res.ok ? res.rows.map((r) => r['pull']) : [`REJECTED: ${res.rejected}`];
}

/** Reached the way `derivedColumns.session.test.ts` reaches it — there is no provider-injection seam. */
const providerOf = (s: unknown, table: string): DataProvider =>
  (s as { runtime: { providerFor(t: string): DataProvider } }).runtime.providerFor(table);

// ─────────────────────────────────────────────────────────────────────────────

describe('an analysis reads the table its relation names', () => {
  it('the related rows arrive, and the column is one the own table could not have produced', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    const out = await s.declareAnalysis('pull');
    expect(out.materialized).toEqual(['pull']);
    expect(out.gap).toBeUndefined();
    // flu—cold is 5, cold—strep is 1: flu 5, cold 6, strep 1.
    expect(await pullOn(s)).toEqual([5, 6, 1]);
  });

  it('a column an earlier act derived on the related table is visible, under its logical name', async () => {
    const s = sessionOn(joined({
      doubled: { builtin: 'formula', expression: 'weight * 2', name: 'weight2', table: 'edges' },
      pull: pullAnalysis({ id: 'pull', weight: 'weight2' }),
    }));
    const first = await s.declareAnalysis('doubled', { table: 'edges', as: 'system' });
    expect(first.materialized).toEqual(['weight2']);
    const out = await s.declareAnalysis('pull');
    expect(out.materialized).toEqual(['pull']);
    expect(await pullOn(s)).toEqual([10, 12, 2]); // the doubled weights, not the raw ones
  });

  it('the related table is read under ITS OWN clauses, so a brush on it changes the answer', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    await s.dispatch({ verb: 'select', viewId: EDGES_ADDRESS, field: 'weight', value: 5, cause });
    await s.declareAnalysis('pull');
    expect(await pullOn(s)).toEqual([5, 5, 0]); // only flu—cold survives the brush; strep is touched by nothing
  });
});

describe('a caller that brings its own rows still reads the tables the def declared', () => {
  // WHY: `reads` is a promise about the ACT, not about where the own rows came
  // from. A caller that hands in its own node rows has not said the edges do
  // not exist — and an analysis handed `{}` for a table it declared would lay
  // out an edgeless graph and report success.
  it('the related rows arrive on the caller-supplied-input path too', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    const rows = await s.viewQuery({ columns: ['id'], limit: 20 });
    const input = rows.ok ? rows.rows : [];
    const out = await s.declareAnalysis('pull', { input, cause });
    expect(out.gap).toBeUndefined();
    expect(out.materialized).toEqual(['pull']);
    expect(await pullOn(s)).toEqual([5, 6, 1]); // the same answer, not three zeroes
  });

  it('a backend that refuses a related table stops the act, even when the rows were brought in', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    providerOf(s, 'edges').evaluate = async () => reject('memory', 'evaluate', 'no-backend-connection', 'the edge store is offline');
    const out = await s.declareAnalysis('pull', { input: [{ id: 'flu' }], cause });
    expect(out.commit).toBeUndefined();
    expect(out.gap).toMatchObject({ code: 'needs-backend-data', op: 'declareAnalysis', target: 'pull' });
    expect(out.gap!.detail).toBe('related table "edges": the edge store is offline');
    expect(s.log.records).toHaveLength(0);
  });
});

describe('the relation is the permission', () => {
  it('a table no declared relation joins is refused in a sentence, and nothing lands', async () => {
    const s = sessionOn(netWith({ analyses: { pull: pullAnalysis({ id: 'pull', weight: 'weight' }) } })); // no relations declared
    const out = await s.declareAnalysis('pull');
    expect(out.commit).toBeUndefined();
    expect(out.materialized).toBeUndefined();
    expect(out.gap).toMatchObject({ code: 'guard-failed', op: 'declareAnalysis', target: 'pull' });
    expect(out.gap!.detail).toBe('analysis "pull" reads table "edges", which no declared relation joins to "nodes" — declare the relation first');
    expect(s.log.records).toHaveLength(0);
    expect((await s.overview()).columns['nodes']!.map((c) => c.field)).not.toContain('pull');
  });

  it('a table the dashboard does not declare is refused by name, with the tables that ARE declared', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight', reads: ['ghost'] }) }));
    const out = await s.declareAnalysis('pull');
    expect(out.gap!.detail).toBe('analysis "pull" reads table "ghost", which is not a declared data table — the tables are nodes, edges');
    expect(s.log.records).toHaveLength(0);
  });

  it('a backend that refuses the related table stops the act — half an input is not an input', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    providerOf(s, 'edges').evaluate = async () => reject('memory', 'evaluate', 'no-backend-connection', 'the edge store is offline');
    const out = await s.declareAnalysis('pull');
    expect(out.commit).toBeUndefined();
    expect(out.gap).toMatchObject({ code: 'needs-backend-data', op: 'declareAnalysis', target: 'pull' });
    expect(out.gap!.detail).toBe('related table "edges": the edge store is offline');
    expect(s.log.records).toHaveLength(0);
  });
});

describe('replay reads the related table the same way', () => {
  it('a session that declares the same analysis rebuilds the same numbers from the log', async () => {
    const def = joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) });
    const source = sessionOn(def);
    await source.declareAnalysis('pull');
    expect(await pullOn(source)).toEqual([5, 6, 1]);

    const fresh = sessionOn(def);
    const res = await fresh.replay(JSON.stringify(source.log.records));
    expect(res).toMatchObject({ ok: true, landed: 1, reran: 1, filed: 0 });
    expect(await pullOn(fresh)).toEqual([5, 6, 1]);
  });

  it('a brush that shaped the related table is replayed with it — the same rows, the same column', async () => {
    const def = joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) });
    const source = sessionOn(def);
    await source.dispatch({ verb: 'select', viewId: EDGES_ADDRESS, field: 'weight', value: 5, cause });
    await source.declareAnalysis('pull');

    const fresh = sessionOn(def);
    const res = await fresh.replay(JSON.stringify(source.log.records));
    expect(res).toMatchObject({ ok: true, landed: 2, reran: 1 });
    expect(await pullOn(fresh)).toEqual([5, 5, 0]);
  });
});

describe('why() names the selection that shaped the related table', () => {
  it('the brush on the other table is an input-selection of the column, and an unrelated brush is not', async () => {
    const s = sessionOn(joined({ pull: pullAnalysis({ id: 'pull', weight: 'weight' }) }));
    const brush = await s.dispatch({ verb: 'select', viewId: EDGES_ADDRESS, field: 'weight', value: 5, cause });
    const onNodes = await s.dispatch({ verb: 'select', viewId: layerAddress('net', 'nodes'), field: 'group', value: 'viral', cause });
    await s.declareAnalysis('pull');

    const why = s.why({ kind: 'column', column: 'pull' });
    expect(why.ok).toBe(true);
    if (!why.ok) return;
    const selections = why.commits.filter((c) => c.kind === 'input-selection').map((c) => c.id);
    expect(selections).toEqual([brush.ok ? brush.commit!.id : '']); // the edges brush, and only it
    expect(selections).not.toContain(onNodes.ok ? onNodes.commit!.id : ''); // the own table was read WHOLE
  });

  it('a one-table analysis still records no input selection at all', async () => {
    const s = sessionOn(joined({
      doubled: { builtin: 'formula', expression: 'weight * 2', name: 'weight2', table: 'edges' },
    }));
    await s.dispatch({ verb: 'select', viewId: EDGES_ADDRESS, field: 'weight', value: 5, cause });
    await s.declareAnalysis('doubled', { table: 'edges', as: 'system' });
    const why = s.why({ kind: 'column', column: 'weight2' });
    expect(why.ok).toBe(true);
    if (why.ok) expect(why.commits.filter((c) => c.kind === 'input-selection')).toEqual([]);
  });
});

describe('an analysis judges the columns of every table it reads', () => {
  /** A library: loans and shelves both joined to the books, and an analysis on the books that reads the two. */
  const def = (analysis: DefinedAnalysis<readonly Row[], ColumnsOutput>, shelves: Row[] = [{ book: 'atlas', floor: 2 }]): DashboardDef => ({
    meta: { title: 'a library' },
    data: { books: { rows: [{ id: 'atlas' }], key: 'id' }, loans: { rows: [{ book: 'atlas', days: 3 }] }, shelves: { rows: shelves, columns: { book: { type: 'string' }, floor: { type: 'number' } } } },
    relations: ['loans', 'shelves'].map((table) => ({ from: { table, column: 'book' }, to: { table: 'books', column: 'id' } })),
    actors: { desk: { actor: 'user', label: 'The desk' } },
    defaultTable: 'books',
    analyses: { reader: analysis },
  });
  /** Wants one column of each table it reads, and keeps the list on the definition itself, so its judge must be asked as a method. */
  const reader = (wanted: Record<string, string>, asked: unknown[] = []) =>
    defineAnalysis<readonly Row[], ColumnsOutput>({
      ...pullAnalysis({ id: 'reader', weight: 'days', reads: ['loans', 'shelves'] }).def,
      readOutput: () => ({ ok: true, output: { as: 'columns', table: 'books', columns: { pull: { type: 'int' } } } }),
      judgeRelated(table, columns) {
        asked.push([table, columns, this.id]);
        return columns.some(({ name }) => name === wanted[table]) ? [] : [`${table} has no ${String(wanted[table])}`];
      },
    });

  it('each by its name, in the order it is read, on the definition it belongs to', async () => {
    const asked: unknown[] = [];
    const out = await sessionOn(def(reader({ loans: 'days', shelves: 'room' }, asked))).declareAnalysis('reader');
    expect(out).toMatchObject({ result: { ok: false }, gap: { code: 'guard-failed', detail: 'shelves has no room' } });
    expect(out.commit).toBeUndefined();
    expect(asked).toEqual([
      ['loans', [{ name: 'book', type: 'string' }, { name: 'days', type: 'number' }], 'reader'],
      ['shelves', [{ name: 'book', type: 'string' }, { name: 'floor', type: 'number' }], 'reader'],
    ]);
  });

  it('the first with something to say ends it, and none does when every column is there', async () => {
    const asked: unknown[] = [];
    expect((await sessionOn(def(reader({ loans: 'fine', shelves: 'room' }, asked))).declareAnalysis('reader')).gap!.detail).toBe('loans has no fine');
    expect(asked).toHaveLength(1);
    expect((await sessionOn(def(reader({ loans: 'days', shelves: 'floor' }))).declareAnalysis('reader')).materialized).toEqual(['pull']);
  });

  it('a table without rows is told by the names its definition declares, without a type', async () => {
    const asked: unknown[] = [];
    await sessionOn(def(reader({ loans: 'days', shelves: 'floor' }, asked), [])).declareAnalysis('reader');
    expect(asked[1]).toEqual(['shelves', [{ name: 'book' }, { name: 'floor' }], 'reader']);
  });

  it('…and by the columns acts landed on it, which the engine does not show either', async () => {
    const asked: unknown[] = [];
    const s = sessionOn(def(reader({ loans: 'days', shelves: 'two' }, asked), []));
    const two = { builtin: 'formula', table: 'shelves', name: 'two', expression: '1 + 1' } as const; // it reads no column, so an empty table takes it
    expect((await s.declareAnalysis('two', { table: 'shelves', def: two as never })).materialized).toEqual(['two']);
    expect((await s.declareAnalysis('reader')).materialized).toEqual(['pull']);
    expect(asked[1]).toEqual(['shelves', [{ name: 'book' }, { name: 'floor' }, { name: 'two' }], 'reader']);
  });

  it('its own table is judged on the definition too, and a judge written as null asks nothing', async () => {
    const asked: unknown[] = [];
    const { def: made, ...module } = reader({ loans: 'days', shelves: 'floor' });
    const own = {
      ...made,
      judgeTable(table: string, columns: readonly { readonly name: string }[]) {
        asked.push([table, columns.map(({ name }) => name), this.id]);
        return ['not today'];
      },
    };
    expect((await sessionOn(def({ ...module, def: own })).declareAnalysis('reader')).gap!.detail).toBe('not today');
    expect(asked).toEqual([['books', ['id'], 'reader']]);
    // the types never allowed null, and a module written by hand could hold it all the same
    const none = { ...made, judgeTable: null, judgeRelated: null } as unknown as typeof made;
    expect((await sessionOn(def({ ...module, def: none })).declareAnalysis('reader')).materialized).toEqual(['pull']);
  });
});
