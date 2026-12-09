/**
 * `hover` — a pointer at a mark is a READ.
 *
 * THE LAW: a hover never reaches the record. Twin sessions take the same acts; one also hovers between them, any
 * number of times, refusals included. After every act the commits, the gaps, `whats_here` (whole, byte for byte)
 * and an ordered-history checkpoint (its bytes and digest) are those of the session that never hovered.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, vizAsTools } from '../index.js';
import { openOrderedHistory, type InteractionSession } from '../../session/index.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../../session/dashboard.fixture.js';
import { makeNetworkDef } from '../../def/network.fixture.js';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g;

const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession();
const hoverOf = (s: InteractionSession) => vizAsTools(s, { gestures: ['hover'] });

describe('hover: what the mark holds now', () => {
  it('counts the mark under the selections that reach the view, of the view\'s rows', async () => {
    const s = fresh();
    const port = hoverOf(s);
    const party = SAMPLE_ROWS.filter((r) => r['category'] === 'Party');
    expect(await port.call('viz.hover', { viewId: 'bar', field: 'category', value: 'Party' })).toEqual({ ok: true, viewId: 'bar', table: 'data', rows: party.length, of: 40, field: 'category', value: 'Party' });
    await vizAsTools(s).call('viz.dispatch', { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] });
    // the bar's own pick is not its eyes: a hover on the bar reads the scatter's range only
    await vizAsTools(s).call('viz.dispatch', { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' });
    const inRange = SAMPLE_ROWS.filter((r) => (r['price'] as number) >= 60 && (r['price'] as number) <= 100);
    expect(await port.call('viz.hover', { viewId: 'bar', field: 'category', value: 'Party' })).toMatchObject({ rows: inRange.filter((r) => r['category'] === 'Party').length, of: inRange.length });
    expect(await port.call('viz.hover', { viewId: 'scatter', field: 'price', value: 60 })).toMatchObject({ rows: 0, of: 8 });
    expect(await port.call('viz.hover', { viewId: 'scatter', field: 'price', value: 63 })).toMatchObject({ rows: 1, of: 8 });
    expect(await port.call('viz.hover', { viewId: 'bar', field: 'category', value: null })).toMatchObject({ rows: 0 });
  });

  it('shows a look at the mark; it names row ids only when its field is the table\'s key', async () => {
    const s = fresh();
    const prepared = await hoverOf(s).prepare('viz.hover', { viewId: 'bar', field: 'category', value: 'Party' });
    expect(prepared).toMatchObject({ status: 'ready', tool: 'hover', shows: [{ kind: 'look', viewId: 'bar', field: 'category', value: 'Party' }] });
    expect('rows' in (prepared as unknown as { shows: object[] }).shows[0]!).toBe(false);
    const def = makeDashboardDef();
    const keyedDef = { ...def, data: { data: { ...def.data['data']!, key: 'id' } } };
    const k = buildDashboard(keyedDef).createSession();
    await vizAsTools(k).call('viz.dispatch', { verb: 'reencode', viewId: 'bar', channel: 'x', field: 'id' });
    const keyed = await hoverOf(k).prepare('viz.hover', { viewId: 'bar', field: 'id', value: 'd3' });
    expect(keyed).toMatchObject({ shows: [{ kind: 'look', viewId: 'bar', field: 'id', value: 'd3', rows: { table: 'data', ids: ['d3'] } }] });
    expect(await (keyed as { land(): Promise<unknown> }).land()).toEqual({ ok: true, viewId: 'bar', table: 'data', rows: 1, of: 40, field: 'id', value: 'd3' });
    // a layer reads its own table: the nodes layer of a node-link
    const net = buildDashboard(makeNetworkDef()).createSession();
    const layer = await hoverOf(net).prepare('viz.hover', { viewId: 'net~nodes', field: 'group', value: 'viral' });
    expect('rows' in (layer as unknown as { shows: object[] }).shows[0]!).toBe(false);
    expect(await (layer as { land(): Promise<unknown> }).land()).toEqual({ ok: true, viewId: 'net~nodes', table: 'nodes', rows: 2, of: 3, field: 'group', value: 'viral' });
  });

  it('viewId null ends the pointing: a read of nothing, nothing shown', async () => {
    const prepared = await hoverOf(fresh()).prepare('viz.hover', { viewId: null });
    expect(prepared).toMatchObject({ status: 'ready', tool: 'hover' });
    expect('shows' in prepared).toBe(false);
    expect(await (prepared as { land(): Promise<unknown> }).land()).toEqual({ ok: true, hover: null });
  });
});

describe('hover: refusals are sentences, and file nothing', () => {
  const CASES: readonly (readonly [string, Record<string, unknown>, unknown])[] = [
    ['no field', { viewId: 'bar', value: 'A' }, 'PAYLOAD_INVALID'],
    ['no value', { viewId: 'bar', field: 'category' }, 'PAYLOAD_INVALID'],
    ['a value that is not one value', { viewId: 'bar', field: 'category', value: ['A'] }, 'PAYLOAD_INVALID'],
    ['a view that is not a string', { viewId: 5, field: 'category', value: 'A' }, 'PAYLOAD_INVALID'],
    ['an unknown view', { viewId: 'barr', field: 'category', value: 'A' }, { ok: false, reason: 'UNKNOWN_VIEW', detail: 'no declared view "barr"', nearest: [{ viewId: 'bar', label: 'Category' }] }],
    ['an unknown column', { viewId: 'bar', field: 'categry', value: 'A' }, { ok: false, reason: 'UNKNOWN_COLUMN', detail: 'no column "categry" in table "data"', nearest: [{ field: 'category' }] }],
    ['a column the view does not show', { viewId: 'bar', field: 'price', value: 1 }, { ok: false, reason: 'NOT_SHOWN', detail: 'view "bar" shows "price" on no channel now — it shows "category"' }],
    ['a view that shows nothing', { viewId: 'display', field: 'price', value: 1 }, { ok: false, reason: 'NOT_SHOWN', detail: 'view "display" shows no field on a channel now, so it has no mark to point at' }],
  ];
  for (const [name, args, want] of CASES) {
    it(`${name}`, async () => {
      const s = fresh();
      const prepared = await hoverOf(s).prepare('viz.hover', args);
      expect(prepared.status).toBe('refused');
      const result = (prepared as { result: Record<string, unknown> }).result;
      if (typeof want === 'string') expect(result).toEqual({ ok: false, reason: want, detail: 'hover requires viewId (a string, or null to end the pointing), field (a string) and value (a text, a number, true, false or null)' });
      else expect(result).toEqual(want);
      expect(s.gaps()).toEqual([]);
    });
  }

  it('a column of the table the view does not show is refused with the closest shown ones', async () => {
    const s = fresh();
    await vizAsTools(s).call('viz.dispatch', { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' });
    expect(await hoverOf(s).call('viz.hover', { viewId: 'scatter', field: 'id', value: 'd1' })).toEqual({ ok: false, reason: 'NOT_SHOWN', detail: 'view "scatter" shows "id" on no channel now — it shows "price", "rating", "category"' });
  });

  it('nearest names carry the label a person knows them by, and leave it out where there is none', async () => {
    const def = makeNetworkDef();
    const labelled = { ...def, data: { ...def.data, nodes: { ...def.data['nodes']!, columns: { ...def.data['nodes']!.columns, group: { role: 'dimension' as const, label: 'kind of disease' } } } } };
    const port = hoverOf(buildDashboard(labelled).createSession());
    expect(await port.call('viz.hover', { viewId: 'net~edgs', field: 'weight', value: 1 })).toEqual({ ok: false, reason: 'UNKNOWN_VIEW', detail: 'no declared view "net~edgs"', nearest: [{ viewId: 'net~edges' }] });
    expect(await port.call('viz.hover', { viewId: 'net~nodes', field: 'gruop', value: 'viral' })).toEqual({ ok: false, reason: 'UNKNOWN_COLUMN', detail: 'no column "gruop" in table "nodes"', nearest: [{ field: 'group', label: 'kind of disease' }] });
  });

  it('a value that is not a text or a number names no row id, even on the key', async () => {
    const def = makeDashboardDef();
    const k = buildDashboard({ ...def, data: { data: { ...def.data['data']!, key: 'id' } } }).createSession();
    await vizAsTools(k).call('viz.dispatch', { verb: 'reencode', viewId: 'bar', channel: 'x', field: 'id' });
    const port = hoverOf(k);
    expect(await port.prepare('viz.hover', { viewId: 'bar', field: 'id', value: 7 })).toMatchObject({ shows: [{ rows: { table: 'data', ids: ['7'] } }] });
    const yes = await port.prepare('viz.hover', { viewId: 'bar', field: 'id', value: true });
    expect('rows' in (yes as unknown as { shows: object[] }).shows[0]!).toBe(false);
  });

  it('a count the session cannot read is UNREADABLE in its words; one it cannot judge says why', async () => {
    const s = fresh();
    const port = hoverOf(s);
    const prepared = await port.prepare('viz.hover', { viewId: 'bar', field: 'category', value: 'A' });
    s.countMark = async () => ({ ok: false, reason: 'version-moved', rejected: 'table "data" was refreshed while the mark was counted — ask again' });
    expect(await (prepared as { land(): Promise<unknown> }).land()).toEqual({ ok: false, reason: 'UNREADABLE', detail: 'table "data" was refreshed while the mark was counted — ask again' });
    s.countMark = async (q) => ({ ok: true, viewId: q.viewId, table: 'data', notJudged: 'count-refused' });
    expect(await port.call('viz.hover', { viewId: 'bar', field: 'category', value: 'A' })).toEqual({ ok: true, viewId: 'bar', table: 'data', notJudged: 'count-refused', field: 'category', value: 'A' });
  });
});

describe('THE LAW: a hover never reaches the record', () => {
  const ACTS: readonly Record<string, unknown>[] = [
    { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal' },
    { verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 100] },
    { verb: 'reencode', viewId: 'scatter', channel: 'color', field: 'category' },
    { verb: 'select', viewId: 'bar', field: 'category', value: null },
  ];
  const HOVERS: readonly Record<string, unknown>[] = [
    { viewId: 'bar', field: 'category', value: 'Party' }, { viewId: 'scatter', field: 'price', value: 62 },
    { viewId: 'barr', field: 'category', value: 'A' }, { viewId: 'bar', field: 'price', value: 1 }, { viewId: null },
    { viewId: 'bar', field: 'categry', value: 'A' }, { viewId: 5 },
  ];

  it('after any number of hovers, the commits, gaps, whats_here and a checkpoint equal those of a session that never hovered', async () => {
    const [still, hovering] = [fresh(), fresh()];
    const histories = [still, hovering].map((s) => openOrderedHistory(s, { stream: 'law', generation: 'one', dataRevision: '1' }));
    const [plain, pointed] = [vizAsTools(still), vizAsTools(hovering, { gestures: ['hover'] })];
    for (const [i, act] of ACTS.entries()) {
      await plain.call('viz.dispatch', act);
      await pointed.call('viz.dispatch', act);
      const before = await histories[1]!.checkpoint();
      for (let n = 0; n <= i; n++) for (const h of HOVERS) await pointed.call('viz.hover', h);
      const after = await histories[1]!.checkpoint();
      expect(after.body).toBe(before.body);
      expect(after.sha256).toBe(before.sha256);
      expect(JSON.stringify(hovering.commits('anywhere'))).toBe(JSON.stringify(still.commits('anywhere')));
      expect(JSON.stringify(hovering.gaps())).toBe(JSON.stringify(still.gaps()));
      expect(JSON.stringify(await pointed.call('viz.whats_here'))).toBe(JSON.stringify(await plain.call('viz.whats_here')));
      // the checkpoints of the two sessions differ only by the ids each history mints for itself
      expect(after.body.replace(UUID, '<id>')).toBe((await histories[0]!.checkpoint()).body.replace(UUID, '<id>'));
    }
  });
});
