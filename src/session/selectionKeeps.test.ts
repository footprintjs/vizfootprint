/**
 * `activeSelections[i].keeps` — how many rows each selection keeps ON ITS OWN, of how many.
 *
 * | case                                                     | `keeps`                                         |
 * |----------------------------------------------------------|-------------------------------------------------|
 * | a point pick on a category or a number                   | rows with that value / rows of the table        |
 * | a match of several values; with `exclude`                | rows in the set; rows not in it                 |
 * | an interval: closed, open at one end, an exclusive end,  | rows inside, ends read as the range reader      |
 * |   dates                                                  |   reads them                                    |
 * | a cell (two fields)                                      | rows inside both                                |
 * | a neighbourhood on a layer                               | edges with both ends walked / the layer's table |
 * | a missing value in the column                            | kept by no pick, match, range or exclude        |
 * | other selections in force at once                        | ignored: each count is its own clause alone     |
 * | behind the head, the rows of the same version            | the rows that position saw                      |
 * | behind the head over replaced data                       | absent; `keepsNotJudged` says why               |
 * | the engine cannot count                                  | absent; `keepsNotJudged: 'count-refused'`       |
 * | made, changed or replaced while the counts were out      | absent; `keepsNotJudged: 'changed-while-counted'` |
 * | a cleared selection                                      | not listed                                      |
 * | an overview that does not ask (`selectionCounts: true`)  | neither key                                     |
 *
 * THE ORACLE is plain JavaScript over the fixture rows, written here from what each act ASKED
 * (never from the clause the library built), and the generated part draws 200 combinations of
 * acts from a seeded generator, so a failure names its seed.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import { memoryProvider } from '../data/index.js';
import type { DataProvider, Row } from '../data/index.js';
import { mulberry32 } from '../fdr/rng.js';
import { walkSession, selectWalk, edges } from '../agent/walkSelection/fixture.coverage.helpers.js';
import { EDGES } from '../def/network.fixture.js';
import type { DispatchAction, InteractionSession, SelectionInfo } from './index.js';

const cause = { requestedBy: 'user' as const, computedBy: 'user' as const };
const CATS = ['red', 'green', 'blue', 'grey'] as const;
const SIDES = ['x', 'y', 'z'] as const;

interface Item { readonly id: string; readonly cat: string | null; readonly n: number | null; readonly d: string | null; readonly g: string }

/** 60 rows from one seed; about one in eight of `cat`, `n` and `d` is missing (`null`). */
function items(seed = 11): Item[] {
  const r = mulberry32(seed);
  const missing = () => r() < 0.125;
  return Array.from({ length: 60 }, (_, i) => ({
    id: `r${i}`,
    cat: missing() ? null : CATS[Math.floor(r() * CATS.length)]!,
    n: missing() ? null : Math.floor(r() * 20),
    d: missing() ? null : `2024-01-${String(1 + Math.floor(r() * 28)).padStart(2, '0')}`,
    g: SIDES[Math.floor(r() * SIDES.length)]!,
  }));
}

function itemsDef(rows: readonly Item[]): DashboardDef {
  return {
    meta: { title: 'keeps' },
    data: { items: { rows: rows as unknown as Row[], key: 'id' } },
    defaultTable: 'items',
    actors: { bars: { actor: 'user', label: 'Colours' }, hist: { actor: 'user' }, days: { actor: 'user' }, heat: { actor: 'user' } },
    encodings: [
      { viewId: 'bars', chartKind: 'bar', channels: ['x'], initial: { x: 'cat' } },
      { viewId: 'hist', chartKind: 'histogram', channels: ['x'], initial: { x: 'n' } },
      { viewId: 'days', chartKind: 'line', channels: ['x'], initial: { x: 'd' } },
      { viewId: 'heat', chartKind: 'heatmap', channels: ['x', 'y'], initial: { x: 'n', y: 'g' } },
    ],
    capabilities: [
      { viewId: 'bars', canProbe: true, encodings: ['point', 'match'] },
      { viewId: 'hist', canProbe: true, encodings: ['point', 'interval', 'match'] },
      { viewId: 'days', canProbe: true, encodings: ['interval'] },
      { viewId: 'heat', canProbe: true, encodings: ['cell'] },
    ],
  } as unknown as DashboardDef;
}

// ── the oracle: what each act asked, over the rows, by hand ──────────────────────────────────

type End = number | string | { exclusive: number | string } | null;
const endValue = (end: Exclude<End, null>): number | string => (typeof end === 'object' ? end.exclusive : end);
/** A range end, read by hand: absent tests nothing; a plain value is kept; `{ exclusive }` is left out. A missing value is in no range. */
function inRange(v: unknown, [lo, hi]: readonly [End, End]): boolean {
  const kind = typeof (lo === null ? endValue(hi!) : endValue(lo));
  if (v === null || typeof v !== kind) return false;
  const x = v as number | string;
  const above = lo === null || (typeof lo === 'object' ? x > lo.exclusive : x >= lo);
  const below = hi === null || (typeof hi === 'object' ? x < hi.exclusive : x <= hi);
  return above && below;
}

interface Asked { readonly viewId: string; readonly action: DispatchAction; readonly keeps: (row: Item) => boolean }

const pick = (viewId: string, field: 'cat' | 'n', value: string | number): Asked =>
  ({ viewId, action: { verb: 'select', viewId, field, value, cause }, keeps: (row) => row[field] !== null && row[field] === value });
const match = (viewId: string, field: 'cat' | 'n', values: readonly (string | number)[], exclude: boolean): Asked => ({
  viewId,
  action: { verb: 'select', viewId, field, values: [...values], ...(exclude ? { exclude: true } : {}), cause } as DispatchAction,
  // SQL's IN / NOT IN: a missing value is in no set, and outside none either
  keeps: (row) => row[field] !== null && values.includes(row[field]!) !== exclude,
});
const range = (viewId: string, field: 'n' | 'd', ends: readonly [End, End]): Asked =>
  ({ viewId, action: { verb: 'filter', viewId, field, range: [...ends], cause } as DispatchAction, keeps: (row) => inRange(row[field], ends) });
const cell = (lo: number, hi: number, side: string): Asked => ({
  viewId: 'heat',
  action: { verb: 'select', viewId: 'heat', fields: ['n', 'g'], values: [[lo, hi], side], cause } as DispatchAction,
  keeps: (row) => inRange(row.n, [lo, hi]) && row.g === side,
});

/** Draw one act for `viewId` from `r`. Every kind and every end shape the table names is reachable. */
function drawAct(viewId: string, r: () => number): Asked {
  const int = (n: number) => Math.floor(r() * n);
  const numEnd = (): End => { const v = int(20); return r() < 0.2 ? null : r() < 0.3 ? { exclusive: v } : v; };
  const dayEnd = (): End => { const v = `2024-01-${String(1 + int(28)).padStart(2, '0')}`; return r() < 0.2 ? null : r() < 0.3 ? { exclusive: v } : v; };
  const ends = (end: () => End): readonly [End, End] => {
    let [a, b] = [end(), end()];
    if (a === null && b === null) a = typeof b === 'object' && b !== null ? b : end() ?? 0; // never [null, null]
    const va = a === null ? null : endValue(a), vb = b === null ? null : endValue(b);
    return va !== null && vb !== null && va > vb ? [b, a] : [a, b];
  };
  const someOf = <T,>(all: readonly T[]): T[] => all.filter(() => r() < 0.5).concat(all.length > 0 ? [all[int(all.length)]!] : []).filter((v, i, a) => a.indexOf(v) === i);
  switch (viewId) {
    case 'bars': return r() < 0.5 ? pick('bars', 'cat', CATS[int(CATS.length)]!) : match('bars', 'cat', someOf(CATS), r() < 0.5);
    case 'hist': { const k = r(); return k < 0.3 ? pick('hist', 'n', int(20)) : k < 0.6 ? match('hist', 'n', someOf([0, 3, 5, 8, 13, 19]), r() < 0.5) : range('hist', 'n', ends(numEnd)); }
    case 'days': return range('days', 'd', ends(dayEnd));
    default: { const lo = int(20); return cell(lo, lo + int(8), SIDES[int(SIDES.length)]!); }
  }
}

const keepsAt = async (s: InteractionSession): Promise<Record<string, Pick<SelectionInfo, 'keeps' | 'keepsNotJudged'>>> =>
  Object.fromEntries((await s.overview({ selectionCounts: true })).activeSelections.map((a) => [a.viewId, { ...(a.keeps ? { keeps: a.keeps } : {}), ...(a.keepsNotJudged ? { keepsNotJudged: a.keepsNotJudged } : {}) }]));

async function land(s: InteractionSession, asked: Asked): Promise<void> {
  const res = await s.dispatch(asked.action);
  if (!res.ok) throw new Error(`act refused: ${JSON.stringify(res)}`);
}

describe('activeSelections[].keeps — every kind, by hand', () => {
  const rows = items();
  const of = rows.length;
  const expected = (asked: Asked) => ({ keeps: { table: 'items', rows: rows.filter(asked.keeps).length, of } });

  it.each([
    ['a pick on a category', pick('bars', 'cat', 'red')],
    ['a pick on a number', pick('hist', 'n', 7)],
    ['a match of several values', match('bars', 'cat', ['red', 'blue'], false)],
    ['a match with exclude', match('bars', 'cat', ['red', 'blue'], true)],
    ['a closed interval', range('hist', 'n', [4, 11])],
    ['an interval open at the top', range('hist', 'n', [12, null])],
    ['an interval open at the bottom', range('hist', 'n', [null, 3])],
    ['an interval that leaves its top out', range('hist', 'n', [4, { exclusive: 11 }])],
    ['an interval that leaves its bottom out', range('hist', 'n', [{ exclusive: 4 }, 11])],
    ['a range of dates', range('days', 'd', ['2024-01-05', '2024-01-20'])],
    ['a range of dates that leaves its end out', range('days', 'd', ['2024-01-05', { exclusive: '2024-01-20' }])],
    ['a cell', cell(5, 12, 'y')],
  ])('%s', async (_name, asked) => {
    const s = buildDashboard(itemsDef(rows)).createSession();
    await land(s, asked);
    expect(await keepsAt(s)).toEqual({ [asked.viewId]: expected(asked) });
  });

  it('a missing value is kept by no pick, match, range or exclude (the fixture holds some in every column it selects on)', () => {
    for (const field of ['cat', 'n', 'd'] as const) expect(rows.some((row) => row[field] === null), field).toBe(true);
    expect(rows.filter(match('bars', 'cat', ['red'], true).keeps).length).toBeLessThan(rows.filter((row) => row.cat !== 'red').length);
  });

  it('a neighbourhood on a layer counts the edges inside the walk, of the layer\'s own table', async () => {
    const s = walkSession();
    const commit = await selectWalk(s);
    const ids = new Set((commit.value as { ids: unknown[] }).ids);
    const [row] = (await s.overview({ selectionCounts: true })).activeSelections;
    expect(row?.viewId).toBe(edges);
    expect(row?.keeps).toEqual({ table: 'edges', rows: EDGES.filter((e) => ids.has(e.source) && ids.has(e.target)).length, of: EDGES.length });
  });

  it('generated: 200 combinations of acts at once, each count its own clause alone', async () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = mulberry32(seed);
      const s = buildDashboard(itemsDef(rows)).createSession();
      const landed: Asked[] = [];
      for (const viewId of ['bars', 'hist', 'days', 'heat']) {
        if (r() < 0.35) continue;
        const asked = drawAct(viewId, r);
        await land(s, asked);
        landed.push(asked);
      }
      const want = Object.fromEntries(landed.map((a) => [a.viewId, expected(a)]));
      expect(await keepsAt(s), `seed ${seed}`).toEqual(want);
    }
  });
});

describe('when there is no count, and where it is not listed', () => {
  it('an overview that does not ask carries neither key', async () => {
    const s = buildDashboard(itemsDef(items())).createSession();
    await land(s, pick('bars', 'cat', 'red'));
    // not asked, asked for the views' counts only, or asked with anything but `true`
    for (const options of [undefined, { rowCounts: true }, { selectionCounts: 1 }, { selectionCounts: 'true' }]) {
      const [row] = (await s.overview(options as never)).activeSelections;
      expect(row).toBeDefined();
      expect('keeps' in row! || 'keepsNotJudged' in row!, JSON.stringify(options)).toBe(false);
    }
  });

  it('a cleared selection is not listed, and has no count on `clearedSelections`', async () => {
    const s = buildDashboard(itemsDef(items())).createSession();
    await land(s, pick('bars', 'cat', 'red'));
    await s.dispatch({ verb: 'select', viewId: 'bars', field: 'cat', value: null, cause });
    const o = await s.overview({ selectionCounts: true });
    expect(o.activeSelections).toEqual([]);
    expect(o.clearedSelections.map((c) => 'keeps' in c || 'keepsNotJudged' in c)).toEqual([false]);
  });

  it('the engine refusing the count: `count-refused`, and no number — whether it refuses the clause or the whole table', async () => {
    const real = memoryProvider(items() as unknown as Row[], { tableName: 'items' });
    let refuses: 'clause' | 'table' | undefined;
    const provider: DataProvider = {
      ...real,
      evaluate: async (table, clause, options) =>
        options?.mode === 'count' && refuses !== undefined && (clause === null) === (refuses === 'table')
          ? { ok: false, engine: 'memory', operation: 'evaluate', reason: 'no-backend-connection', detail: 'the test refuses counts' }
          : real.evaluate(table, clause, options),
    };
    const s = buildDashboard(itemsDef([]), { providers: { items: provider } }).createSession();
    await land(s, pick('bars', 'cat', 'red'));
    expect(await keepsAt(s)).toEqual({ bars: { keeps: { table: 'items', rows: items().filter((r) => r.cat === 'red').length, of: 60 } } });
    for (const which of ['clause', 'table'] as const) {
      refuses = which;
      expect(await keepsAt(s), which).toEqual({ bars: { keepsNotJudged: 'count-refused' } });
    }
  });
});

describe('a selection that moves while its count is out', () => {
  it('says `changed-while-counted`, forced by holding the engine\'s whole-table count until the move has landed', async () => {
    const real = memoryProvider(items() as unknown as Row[], { tableName: 'items' });
    let hold = false;
    const held: (() => void)[] = [];
    const provider: DataProvider = {
      ...real,
      evaluate: async (table, clause, options) => {
        // only the whole-table count, which only the keeps ask for here: the overview's other reads run first
        if (hold && options?.mode === 'count' && clause === null) await new Promise<void>((release) => held.push(release));
        return real.evaluate(table, clause, options);
      },
    };
    const s = buildDashboard(itemsDef([]), { providers: { items: provider } }).createSession();
    await land(s, pick('bars', 'cat', 'red'));
    await land(s, pick('hist', 'n', 3));
    hold = true;
    const reading = s.overview({ selectionCounts: true });
    while (held.length === 0) await new Promise((tick) => setTimeout(tick, 0));
    hold = false; // the move's own reads run; the overview's counts stay held
    await land(s, pick('bars', 'cat', 'green')); // changed
    await land(s, range('days', 'd', ['2024-01-03', null])); // made
    for (const release of held.splice(0)) release();
    const o = await reading;
    const rows = Object.fromEntries(o.activeSelections.map((a) => [a.viewId, { keeps: a.keeps, keepsNotJudged: a.keepsNotJudged }]));
    expect(rows['bars']).toEqual({ keeps: undefined, keepsNotJudged: 'changed-while-counted' });
    expect(rows['days']).toEqual({ keeps: undefined, keepsNotJudged: 'changed-while-counted' });
    expect(rows['hist']).toEqual({ keeps: { table: 'items', rows: items().filter((r) => r.n === 3).length, of: 60 }, keepsNotJudged: undefined });
    // the next read counts the clauses now in force
    const next = await keepsAt(s);
    expect(next['bars']).toEqual({ keeps: { table: 'items', rows: items().filter((r) => r.cat === 'green').length, of: 60 } });
  });
});

describe('behind the head', () => {
  async function versioned(): Promise<{ s: InteractionSession; replace: (rows: readonly Item[], version: string) => Promise<void> }> {
    let current = { rows: items() as readonly Item[], version: 'v1' };
    const carrier: SourceAdapter = {
      via: 'http',
      open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
    };
    const def = { ...itemsDef([]), data: { items: { source: { format: 'rows', via: 'http', at: 'https://example.test/items' }, key: 'id' } } } as unknown as DashboardDef;
    const dash = await buildDashboardAsync(def, { sources: [carrier] });
    const s = dash.createSession();
    return { s, replace: async (rows, version) => { current = { rows, version }; await dash.refresh(['items']); } };
  }

  it('over the same version, the counts at a past position are the rows that position saw', async () => {
    const { s } = await versioned();
    const rows = items();
    await land(s, pick('bars', 'cat', 'red'));
    const first = s.cursor()!;
    await land(s, pick('bars', 'cat', 'blue'));
    s.seek(first);
    expect(await keepsAt(s)).toEqual({ bars: { keeps: { table: 'items', rows: rows.filter((r) => r.cat === 'red').length, of: rows.length } } });
  });

  it('over replaced data, no count: `keepsNotJudged` says why, and the head counts today\'s rows', async () => {
    const { s, replace } = await versioned();
    await land(s, pick('bars', 'cat', 'red'));
    const first = s.cursor()!;
    await land(s, pick('bars', 'cat', 'blue'));
    const fewer = items().slice(0, 30);
    await replace(fewer, 'v2');
    expect(await keepsAt(s)).toEqual({ bars: { keeps: { table: 'items', rows: fewer.filter((r) => r.cat === 'blue').length, of: 30 } } });
    s.seek(first);
    expect(await keepsAt(s)).toEqual({ bars: { keepsNotJudged: 'data-replaced' } });
  });
});
