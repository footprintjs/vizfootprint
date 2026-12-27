/**
 * A COLUMN NAME IS ANY TEXT — through the whole path, against an oracle that holds rows in a `Map`.
 *
 * A file whose header names `__proto__`, `constructor` or `toString` used to lose the cell (on a
 * plain object `row['__proto__'] = '5'` sets or ignores the prototype) or read a value nobody wrote
 * (`row['constructor']` is `Object` on a row without that column), and every count over the column
 * was wrong with full confidence. These tests generate tables whose columns are all such names,
 * with random cells, and walk them through every door that builds or reads a row: the CSV parser,
 * every row source (`csv`, `rows` from JSON text, an inline `source` in each format, a file
 * source), both memory layouts and the wasm engine, a condition on each column, the count and the
 * rows read back, and a derive that reads such a column. The oracle never touches an object key: a
 * row is a `Map`, so `__proto__` is a key like any other there.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildDashboard, buildDashboardAsync, type DashboardDef, type DataSourceDef } from '../def/index.js';
import { fileSource } from '../source/file.js';
import { decodeRows } from '../source/decode.js';
import { duckdbConnection, rowOf } from './index.js';
import { parseCSV, parseCSVTyped } from './csv.js';
import { memoryProvider } from './memoryProvider.js';
import { isRejection, type Row } from './types.js';
import { allCalculations } from '../calculations/index.js';

/** The names an object can confuse with a member of its own, and the plain one beside them. */
const HOSTILE_NAMES = ['__proto__', 'constructor', 'prototype', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', '__defineGetter__'] as const;

type Cell = number | null;
/** One generated table: every row a `Map`, keyed by `id` and every hostile name. */
interface Table {
  readonly rows: readonly ReadonlyMap<string, string | Cell>[];
}

/** A small seeded generator (a linear congruential one), so a failing case names its seed and runs again. */
function generator(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
}

function generate(seed: number): Table {
  const next = generator(seed);
  const count = 3 + Math.floor(next() * 25);
  const rows = Array.from({ length: count }, (_, i) => {
    const row = new Map<string, string | Cell>([['id', `r${String(i)}`]]);
    for (const name of HOSTILE_NAMES) row.set(name, next() < 0.25 ? null : Math.floor(next() * 21));
    // at least one number per column, so the CSV sniff calls it a number column and a condition is legal
    if (i === 0) for (const name of HOSTILE_NAMES) row.set(name, Math.floor(next() * 21));
    return row;
  });
  return { rows };
}

const COLUMNS = ['id', ...HOSTILE_NAMES];
const csvOf = (table: Table): string => [COLUMNS.join(','), ...table.rows.map((row) => COLUMNS.map((c) => (row.get(c) === null ? '' : String(row.get(c)))).join(','))].join('\n') + '\n';
/** JSON text written key by key from the Map — never through an object, which is the thing under test. */
const jsonOf = (table: Table): string => `[${table.rows.map((row) => `{${COLUMNS.map((c) => `${JSON.stringify(c)}:${JSON.stringify(row.get(c))}`).join(',')}}`).join(',')}]`;

/** One condition per column: an interval, drawn from the same seed. */
function conditionsOf(seed: number): ReadonlyMap<string, readonly [number, number]> {
  const next = generator(seed * 7 + 1);
  return new Map(
    HOSTILE_NAMES.map((name) => {
      const a = Math.floor(next() * 21);
      const b = Math.floor(next() * 21);
      return [name, [Math.min(a, b), Math.max(a, b)] as const];
    }),
  );
}

/** THE ORACLE: the ids a condition keeps, read off the Maps. */
const keptBy = (table: Table, name: string, [lo, hi]: readonly [number, number]): string[] =>
  table.rows.filter((row) => {
    const v = row.get(name);
    return typeof v === 'number' && v >= lo && v <= hi;
  }).map((row) => row.get('id') as string);

const own = (row: Row, name: string): unknown => (Object.hasOwn(row, name) ? row[name] : 'NOT AN OWN CELL');

const SEEDS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89];
const cause = { requestedBy: 'user', computedBy: 'user', intent: 'a condition on a hostile column' } as const;

describe('the CSV parser keeps every column, whatever it is called', () => {
  it.each(SEEDS)('seed %i: every header, and every cell under it as an own key', (seed) => {
    const table = generate(seed);
    const { header, rows } = parseCSV(csvOf(table));
    expect(header).toEqual(COLUMNS);
    expect(rows).toHaveLength(table.rows.length);
    rows.forEach((row, i) => {
      expect(Object.getPrototypeOf(row), 'a parsed row is a plain object, as before').toBe(Object.prototype);
      expect(Object.keys(row)).toEqual(COLUMNS);
      for (const c of COLUMNS) expect(own(row, c)).toBe(table.rows[i]!.get(c) === null ? '' : String(table.rows[i]!.get(c)));
    });
    const typed = parseCSVTyped(csvOf(table));
    for (const name of HOSTILE_NAMES) expect(own(typed.columnTypes, name)).toBe('number');
    typed.rows.forEach((row, i) => {
      for (const c of COLUMNS) expect(own(row, c)).toBe(table.rows[i]!.get(c));
    });
  });
});

/** Every way a def hands the library rows, each built from the same table. */
type SourceKind = 'csv' | 'json rows' | 'inline csv source' | 'inline json source' | 'inline rows source';
const SOURCES: readonly SourceKind[] = ['csv', 'json rows', 'inline csv source', 'inline json source', 'inline rows source'];

function dataOf(kind: SourceKind, table: Table): Partial<DataSourceDef> {
  switch (kind) {
    case 'csv':
      return { csv: csvOf(table) };
    case 'json rows':
      return { rows: JSON.parse(jsonOf(table)) as Row[] };
    case 'inline csv source':
      return { source: { format: 'csv', via: 'inline', at: csvOf(table) } };
    case 'inline json source':
      return { source: { format: 'json', via: 'inline', at: jsonOf(table) } };
    case 'inline rows source':
      return { source: { format: 'rows', via: 'inline', at: JSON.parse(jsonOf(table)) as Row[] } };
  }
}

const defOf = (data: Partial<DataSourceDef>): DashboardDef =>
  ({
    data: { t: { key: 'id', ...data } as DataSourceDef },
    defaultTable: 't',
    actors: { view: { actor: 'user', label: 'A view' } },
  }) as DashboardDef;

type Dashboard = ReturnType<typeof buildDashboard>;

/** For each hostile column: filter it, count, read the kept rows back, and compare all of it with the oracle. */
async function judgeEveryColumn(dashboard: Dashboard, table: Table, seed: number): Promise<void> {
  const conditions = conditionsOf(seed);
  const byId = new Map(table.rows.map((row) => [row.get('id') as string, row]));
  for (const name of HOSTILE_NAMES) {
    const session = dashboard.createSession();
    const range = conditions.get(name)!;
    const done = await session.dispatch({ verb: 'filter', viewId: 'view', field: name, range: [range[0], range[1]], cause });
    expect(done.ok, `${name}: ${JSON.stringify(done)}`).toBe(true);
    const expected = keptBy(table, name, range);
    expect((await session.overview()).selectedRowCount, name).toBe(expected.length);
    const answer = await session.viewQuery({ table: 't', limit: 1000 });
    expect(answer.ok).toBe(true);
    if (!answer.ok) continue;
    expect(answer.count, name).toBe(expected.length);
    expect(answer.rows.map((row) => String(own(row, 'id'))).sort()).toEqual([...expected].sort());
    const selected = await session.selectedRows();
    expect(selected.map((row) => String(own(row, 'id'))).sort()).toEqual([...expected].sort());
    for (const row of [...answer.rows, ...selected]) {
      expect(Object.getPrototypeOf(row), 'a row handed back is a plain object, as before').toBe(Object.prototype);
      const truth = byId.get(String(own(row, 'id')))!;
      for (const c of HOSTILE_NAMES) expect(own(row, c), `${name} → ${c}`).toBe(truth.get(c));
    }
    // a match (an IN list) over the same column keeps the rows whose value the oracle lists
    const values = [...new Set(expected.map((id) => byId.get(id)!.get(name)))];
    const matched = dashboard.createSession();
    await matched.dispatch({ verb: 'select', viewId: 'view', field: name, values, cause });
    const inList = table.rows.filter((row) => values.includes(row.get(name)!)).length;
    expect((await matched.overview()).selectedRowCount, `${name} (match)`).toBe(values.length === 0 ? 0 : inList);
  }
}

describe('every row source, a condition on each hostile column, the count — memory engine, both layouts', () => {
  for (const kind of SOURCES) {
    for (const layout of ['row', 'column'] as const) {
      it.each(SEEDS.slice(0, 5))(`${kind}, ${layout} layout, seed %i`, async (seed) => {
        const table = generate(seed);
        await judgeEveryColumn(buildDashboard(defOf({ ...dataOf(kind, table), layout }), { analyses: allCalculations }), table, seed);
      });
    }
  }
});

describe('a file source, in both formats', () => {
  let dir = '';
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'vizfootprint-column-names-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  it.each([
    ['csv', 1],
    ['json', 2],
    ['csv', 3],
    ['json', 4],
  ] as const)('%s, seed %i', async (format, seed) => {
    const table = generate(seed);
    const at = join(dir, `t${String(seed)}.${format}`);
    await writeFile(at, format === 'csv' ? csvOf(table) : jsonOf(table));
    const dashboard = await buildDashboardAsync(defOf({ source: { format, via: 'file', at } }), { analyses: allCalculations, sources: [fileSource] });
    await judgeEveryColumn(dashboard, table, seed);
  });
});

describe('the wasm engine keeps every hostile column too', () => {
  it.each([
    ['csv', 1],
    ['json rows', 2],
  ] as const)('%s, seed %i', async (kind, seed) => {
    const table = generate(seed);
    const dashboard = await buildDashboardAsync(defOf({ ...dataOf(kind, table), engine: 'wasm' }), { analyses: allCalculations, openSqlConnection: duckdbConnection({ host: 'node' }) });
    try {
      await judgeEveryColumn(dashboard, table, seed);
    } finally {
      await dashboard.close();
    }
  }, 60_000);
});

describe('a derive that reads a hostile column, and one that adds a column', () => {
  const twice = (name: string) => ({ ops: 1, kind: 'row', expr: { op: 'mul', args: [{ col: name }, { lit: 2 }] } }) as const;
  it.each(SEEDS.slice(0, 4))('seed %i: each column read by a derive gives the oracle cell times two', async (seed) => {
    const table = generate(seed);
    for (const layout of ['row', 'column'] as const) {
      const analyses = Object.fromEntries(HOSTILE_NAMES.map((name, at) => [`d${String(at)}`, { builtin: 'derive', table: 't', name: `twice${String(at)}`, column: twice(name) }]));
      const session = buildDashboard({ ...defOf({ csv: csvOf(table), layout }), analyses } as DashboardDef, { analyses: allCalculations }).createSession();
      for (const [at, name] of HOSTILE_NAMES.entries()) {
        const made = await session.declareAnalysis(`d${String(at)}`, { cause });
        expect(made.gap, name).toBeUndefined();
        const answer = await session.viewQuery({ table: 't', columns: ['id', `twice${String(at)}`], limit: 1000 });
        expect(answer.ok).toBe(true);
        if (!answer.ok) continue;
        expect(answer.rows.map((row) => own(row, `twice${String(at)}`))).toEqual(table.rows.map((row) => (row.get(name) === null ? null : (row.get(name) as number) * 2)));
      }
    }
  });

  it.each(HOSTILE_NAMES.filter((name) => !['__proto__', 'constructor', 'prototype'].includes(name)))('a derive adds a column named "%s", and a condition on it counts what the oracle counts', async (name) => {
    const table = generate(7);
    const rows = JSON.parse(jsonOf(table)) as Row[];
    for (const row of rows) delete row[name]; // the derive brings the column; the source does not have it
    const source = name === 'valueOf' ? 'toString' : 'valueOf';
    const analyses = { d: { builtin: 'derive', table: 't', name, column: twice(source) } };
    const session = buildDashboard({ ...defOf({ rows }), analyses } as DashboardDef, { analyses: allCalculations }).createSession();
    const made = await session.declareAnalysis('d', { cause });
    expect(made.gap, name).toBeUndefined();
    expect(made.materialized).toEqual([name]);
    const derived = new Map(table.rows.map((row) => [row.get('id') as string, row.get(source) === null ? null : (row.get(source) as number) * 2]));
    await session.dispatch({ verb: 'filter', viewId: 'view', field: name, range: [10, 30], cause });
    const expected = [...derived].filter(([, v]) => v !== null && v >= 10 && v <= 30).length;
    expect((await session.overview()).selectedRowCount).toBe(expected);
  });

  it.each(['__proto__', 'constructor', 'prototype'])('a derive cannot name a column "%s", and is refused by that name — never "produced no values"', async (name) => {
    const table = generate(9);
    const session = buildDashboard({ ...defOf({ csv: csvOf(table).replaceAll(name, `${name}_source`) }), analyses: { d: { builtin: 'derive', table: 't', name, column: twice('toString') } } } as DashboardDef, { analyses: allCalculations }).createSession();
    const made = await session.declareAnalysis('d', { cause });
    expect([made.result.ok, made.commit]).toEqual([false, undefined]);
    expect(made.gap?.detail).toBe(
      `analysis "d" lands column "${name}" on table "t", a name the run's state cannot hold as a key ("__proto__", "constructor" and "prototype" are refused there), so this column was not written. Give the column another name.`,
    );
  });
});

describe('rows a host hands in as plain objects', () => {
  it('a cell the host object already lost is a column the table does not have, refused by name at the condition', async () => {
    const rows = [0, 1, 2].map((i) => {
      const row: Record<string, unknown> = { id: `r${String(i)}`, v: i };
      row['__proto__'] = i; // a plain object ignores this: the cell is gone before the library sees the row
      return row;
    });
    const session = buildDashboard(defOf({ rows }), { analyses: allCalculations }).createSession();
    const done = await session.dispatch({ verb: 'filter', viewId: 'view', field: '__proto__', range: [0, 9], cause });
    expect(done.ok).toBe(false);
    expect(!done.ok && done.rejection?.detail).toBe('no column "__proto__" in table "t"');
  });

  it('a ragged row lacking a column named like an inherited member reads that cell as missing, never as the member', async () => {
    const provider = memoryProvider([{ id: 'a', constructor: 1, toString: 'x' }, { id: 'b' }], { layout: 'column' });
    const kept = await provider.evaluate('data', { kind: 'point', field: 'constructor', value: null }, {});
    expect(isRejection(kept)).toBe(false);
    if (isRejection(kept)) return;
    expect(kept.count).toBe(1);
    expect(kept.rows?.map((row) => own(row, 'id'))).toEqual(['b']);
    expect(kept.rows?.map((row) => own(row, 'constructor'))).toEqual([undefined]);
  });
});

describe('parsing a hostile file never changes Object.prototype', () => {
  const POLLUTING_JSON = '[{"id":"a","__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"prototype":{"polluted":"yes"}},{"id":"b","__proto__":{"polluted":"yes"},"constructor":{"prototype":{"polluted":"yes"}},"prototype":{"polluted":"yes"}}]';
  const POLLUTING_CSV = 'id,__proto__,constructor,prototype,toString\na,{"polluted":"yes"},polluted,polluted,1\nb,polluted,polluted,polluted,2\n';

  /** What Object.prototype is: its own names, each descriptor's value, and that `{}` still inherits from it. */
  const shapeOfObjectPrototype = (): string =>
    JSON.stringify(Object.getOwnPropertyNames(Object.prototype).map((name) => [name, typeof Object.getOwnPropertyDescriptor(Object.prototype, name)?.value]));

  it('through the parser, the decoders, both memory layouts, a session, a derive and the Arrow row reader', async () => {
    const before = shapeOfObjectPrototype();
    parseCSV(POLLUTING_CSV);
    parseCSVTyped(POLLUTING_CSV);
    const decoded = decodeRows('json', POLLUTING_JSON);
    expect(Array.isArray(decoded)).toBe(true);
    for (const layout of ['row', 'column'] as const) {
      const provider = memoryProvider({ j: JSON.parse(POLLUTING_JSON) as Row[], c: POLLUTING_CSV }, { layout });
      for (const table of ['j', 'c']) {
        const all = await provider.evaluate(table, null, {});
        expect(isRejection(all)).toBe(false);
        await provider.find!(table, null, { text: 'polluted', columns: ['__proto__'], direction: 'forward', from: 0 });
        await provider.materializeColumn(table, '__proto__', [{ polluted: 'yes' }, { polluted: 'yes' }]);
        await provider.replaceRows!(table, JSON.parse(POLLUTING_JSON) as Row[], { key: 'id' });
      }
    }
    const session = buildDashboard({ ...defOf({ rows: JSON.parse(POLLUTING_JSON) as Row[] }), analyses: { d: { builtin: 'derive', table: 't', name: 'twice', column: { ops: 1, kind: 'row', expr: { op: 'upper', args: [{ op: 'cast', args: [{ col: 'id' }, { lit: 'string' }] }] } } } } } as DashboardDef, { analyses: allCalculations }).createSession();
    await session.declareAnalysis('d', { cause });
    await session.selectedRows();
    rowOf({ toJSON: () => JSON.parse(POLLUTING_JSON)[0] as Row });
    rowOf(new Map(Object.entries(JSON.parse(POLLUTING_JSON)[0] as Row)));
    expect(shapeOfObjectPrototype()).toBe(before);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });

  it('a row the library builds keeps `__proto__` as its own cell, and its prototype is still Object.prototype', () => {
    const [row] = parseCSV(POLLUTING_CSV).rows;
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
    expect(own(row!, '__proto__')).toBe('{"polluted":"yes"}');
  });

  it('the memory engine hands back a JSON row\'s `__proto__` as an own cell, on a plain row', async () => {
    const answer = await memoryProvider(JSON.parse(POLLUTING_JSON) as Row[]).evaluate('data', null, {});
    if (isRejection(answer)) throw new Error(answer.detail);
    for (const row of answer.rows ?? []) {
      expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
      expect(own(row, '__proto__')).toEqual({ polluted: 'yes' });
    }
  });
});
