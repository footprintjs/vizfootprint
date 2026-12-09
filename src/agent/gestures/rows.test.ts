/**
 * `rows` — the bound, the cut list's `of`, the sort both ways, a filter that reaches the view, and every refusal.
 * The oracle is independent of the window door: the fixture's rows, filtered and sorted here by hand.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from '../index.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../../session/dashboard.fixture.js';
import type { InteractionSession } from '../../session/index.js';
import { EDGES, makeNetworkDef } from '../../def/network.fixture.js';
import { ROWS_CELL_CHARACTERS, ROWS_DEFAULT_LIMIT, ROWS_LIMIT } from './menu.js';

const fresh = (rows = SAMPLE_ROWS): InteractionSession => buildDashboard(makeDashboardDef({ rows })).createSession();
const rowsOf = (s: InteractionSession) => vizAsTools(s, { gestures: ['rows'] });

describe('rows: bounded, and says how much it left out', () => {
  it('answers ten rows by default, and says the whole count they were cut from', async () => {
    const answer = await rowsOf(fresh()).call('viz.rows', { table: 'data' });
    expect(answer).toMatchObject({ ok: true, table: 'data', shown: ROWS_DEFAULT_LIMIT, of: SAMPLE_ROWS.length, offset: 0, columns: ['id', 'category', 'price', 'rating'] });
    expect(answer['rows']).toEqual(SAMPLE_ROWS.slice(0, ROWS_DEFAULT_LIMIT));
  });

  it('pages with offset; past the last row answers none and the honest count', async () => {
    const port = rowsOf(fresh());
    expect(await port.call('viz.rows', { table: 'data', limit: 5, offset: 37 })).toMatchObject({ shown: 3, of: 40, offset: 37, rows: SAMPLE_ROWS.slice(37) });
    // the offset answered is the one asked, even past the end: the answer never reads as the first page
    expect(await port.call('viz.rows', { table: 'data', offset: 99 })).toMatchObject({ ok: true, shown: 0, of: 40, offset: 99, rows: [] });
  });

  it(`the bound is ${ROWS_LIMIT}; a limit past it, a fraction or a negative offset is refused`, async () => {
    const port = rowsOf(fresh());
    expect(await port.call('viz.rows', { table: 'data', limit: ROWS_LIMIT })).toMatchObject({ shown: 40 });
    for (const limit of [0, ROWS_LIMIT + 1, 2.5, '3']) {
      expect(await port.call('viz.rows', { table: 'data', limit })).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: `rows.limit must be a whole number from 1 to ${ROWS_LIMIT}` });
    }
    expect(await port.call('viz.rows', { table: 'data', offset: -1 })).toEqual({ ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.offset must be a whole number, 0 or more' });
  });

  it('sorts both ways, by the oracle the fixture gives', async () => {
    const port = rowsOf(fresh());
    const byPrice = [...SAMPLE_ROWS].sort((a, b) => (a['price'] as number) - (b['price'] as number));
    expect((await port.call('viz.rows', { table: 'data', sort: { field: 'price', order: 'asc' }, limit: 4 }))['rows']).toEqual(byPrice.slice(0, 4));
    expect((await port.call('viz.rows', { table: 'data', sort: { field: 'price', order: 'desc' }, limit: 4 }))['rows']).toEqual([...byPrice].reverse().slice(0, 4));
  });

  it('a view reads under the filters that reach it, its own excluded; a table under every selection in force', async () => {
    const s = fresh();
    await vizAsTools(s).call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] });
    await vizAsTools(s).call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const inRange = SAMPLE_ROWS.filter((r) => (r['price'] as number) >= 60 && (r['price'] as number) <= 100);
    const port = rowsOf(s);
    expect(await port.call('viz.rows', { viewId: 'bar', limit: 50 })).toMatchObject({ viewId: 'bar', table: 'data', of: inRange.length, rows: inRange });
    expect(await port.call('viz.rows', { table: 'data', limit: 50 })).toMatchObject({ of: inRange.filter((r) => r['category'] === 'Formal').length });
    expect(await port.call('viz.rows', { viewId: 'scatter', limit: 1 })).toMatchObject({ of: SAMPLE_ROWS.filter((r) => r['category'] === 'Formal').length });
  });

  it('says the selections the rows were read under, in the words whats_here uses; with none in force, none', async () => {
    const s = fresh();
    expect(await rowsOf(s).call('viz.rows', { table: 'data', limit: 1 })).toMatchObject({ ok: true, under: [] });
    await vizAsTools(s).call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] });
    await vizAsTools(s).call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    // `under` names each selection as whats_here does (view, kind, field, value), without the commit or the reach
    const inForce = (await s.overview()).activeSelections.map(({ viewId, kind, field, value }) => ({ viewId, kind, field, value }));
    const port = rowsOf(s);
    // a view's rows: every selection that reaches it, its own left out
    expect((await port.call('viz.rows', { viewId: 'bar', limit: 1 }))['under']).toEqual(inForce.filter((sel) => sel.viewId !== 'bar'));
    // a table's rows: every selection in force
    expect((await port.call('viz.rows', { table: 'data', limit: 1 }))['under']).toEqual(inForce);
  });

  it('a layer reads its own table', async () => {
    const net = buildDashboard(makeNetworkDef()).createSession();
    expect(await rowsOf(net).call('viz.rows', { viewId: 'net~edges', limit: 1 })).toMatchObject({ ok: true, viewId: 'net~edges', table: 'edges', shown: 1, of: EDGES.length });
  });

  it(`cuts a text cell past ${ROWS_CELL_CHARACTERS} characters, and counts each one cut`, async () => {
    const long = 'é'.repeat(ROWS_CELL_CHARACTERS + 5);
    const s = fresh(SAMPLE_ROWS.map((r, i) => (i < 2 ? { ...r, category: long } : i === 2 ? { ...r, category: 'é'.repeat(ROWS_CELL_CHARACTERS) } : r)));
    const answer = await rowsOf(s).call('viz.rows', { table: 'data', limit: 3 });
    expect(answer['cut']).toBe(2);
    const cells = (answer['rows'] as { category: string }[]).map((r) => r.category);
    expect(cells[0]).toBe('é'.repeat(ROWS_CELL_CHARACTERS) + '…');
    expect(cells[2]).toBe('é'.repeat(ROWS_CELL_CHARACTERS));
    expect('cut' in (await rowsOf(fresh()).call('viz.rows', { table: 'data' }))).toBe(false);
  });
});

describe('rows: refusals', () => {
  const CASES: readonly (readonly [string, Record<string, unknown>, unknown])[] = [
    ['neither', {}, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows requires a viewId or a table, not both' }],
    ['both', { viewId: 'bar', table: 'data' }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows requires a viewId or a table, not both' }],
    ['a view that is not a string', { viewId: 5 }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.viewId must be a string' }],
    ['a table that is not a string', { table: 5 }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.table must be a string' }],
    ['a sort without an order', { table: 'data', sort: { field: 'price' } }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.sort must be { field, order: "asc" | "desc" }' }],
    ['a sort with another order', { table: 'data', sort: { field: 'price', order: 'up' } }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.sort must be { field, order: "asc" | "desc" }' }],
    ['an unknown view', { viewId: 'scater' }, { ok: false, reason: 'UNKNOWN_VIEW', detail: 'no declared view "scater"', nearest: [{ viewId: 'scatter', label: 'Price × rating' }] }],
    ['an unknown table', { table: 'dat' }, { ok: false, reason: 'UNKNOWN_TABLE', detail: 'no table "dat" here — the tables are data', nearest: [{ table: 'data' }] }],
    ['an unknown table nothing is close to', { table: 'zzzzzz' }, { ok: false, reason: 'UNKNOWN_TABLE', detail: 'no table "zzzzzz" here — the tables are data' }],
    ['a sort that is null', { table: 'data', sort: null }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'viz.rows takes sort as a plain object and received null. The call was refused and nothing was changed.' }],
    ['a sort that is a number', { table: 'data', sort: 5 }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.sort must be { field, order: "asc" | "desc" }' }],
    ['a sort that is a list', { table: 'data', sort: ['price', 'asc'] }, { ok: false, reason: 'PAYLOAD_INVALID', detail: 'rows.sort must be { field, order: "asc" | "desc" }' }],
    ['an unknown sort column', { viewId: 'bar', sort: { field: 'prise', order: 'asc' } }, { ok: false, reason: 'UNKNOWN_COLUMN', detail: 'no column "prise" in table "data"', nearest: [{ field: 'price' }] }],
  ];
  for (const [name, args, want] of CASES) {
    it(`${name} is refused at prepare, and files nothing`, async () => {
      const s = fresh();
      expect(await rowsOf(s).prepare('viz.rows', args)).toEqual({ status: 'refused', result: want });
      expect(s.gaps()).toEqual([]);
    });
  }

  it('a window the session refuses comes back as UNREADABLE, in the session\'s words', async () => {
    const s = fresh();
    const prepared = await rowsOf(s).prepare('viz.rows', { table: 'data' });
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    s.viewQuery = async () => ({ ok: false, reason: 'version-moved', rejected: 'table "data" was refreshed while the window was read — ask again' });
    expect(await prepared.land()).toEqual({ ok: false, reason: 'UNREADABLE', detail: 'table "data" was refreshed while the window was read — ask again' });
  });

  it('a window behind the head over replaced rows says which tables it could not judge', async () => {
    const s = fresh();
    const prepared = await rowsOf(s).prepare('viz.rows', { table: 'data' });
    if (prepared.status !== 'ready') throw new Error('expected a ready call');
    const real = s.viewQuery.bind(s);
    s.viewQuery = async (q) => {
      const w = await real(q);
      return w.ok ? { ...w, notJudged: [{ table: 'data', reason: 'data-replaced' }] } : w;
    };
    expect(await prepared.land()).toMatchObject({ ok: true, notJudged: [{ table: 'data', reason: 'data-replaced' }] });
  });
});
