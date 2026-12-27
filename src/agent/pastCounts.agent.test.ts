/**
 * The agent reads the fact where a past position's counts are not judged:
 * `time.notJudged`, with `selectedRowCount` null and no `rowCount` or
 * `selectedRows` beside it — on every serving of `viz.whats_here` (whole,
 * `of`, `since`, a port with a byte budget) and through the reader-side door
 * (`applySurfaceDelta`, both forms), byte for byte. The fact rides the part
 * `time`: it is never served without that part, and no count over the
 * replaced table is served at all.
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, vizAsTools } from './index.js';
import { buildDashboardAsync } from '../def/index.js';
import type { DashboardDef, SourceAdapter } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import type { VizToolsPort } from './index.js';
import { linkedDef, SALES } from '../session/rowCount.fixture.js';
import { allCalculations } from '../calculations/index.js';

type Answer = Record<string, unknown>;
const text = JSON.stringify;
const here = async (p: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await p.call('viz.whats_here', args)) as Answer;
const pick = (value: string) => ({ verb: 'select', viewId: 'B', field: 'region', value, intent: 'a region' });
const FACT = [{ table: 'sales', reason: 'data-replaced' }];

/** A source-backed linked dashboard whose rows the test replaces; the commit made over the first rows. */
async function replacedBehind(): Promise<{ session: InteractionSession; first: string; replace: () => Promise<void> }> {
  let current = { rows: SALES as readonly Record<string, unknown>[], version: 'v1' };
  const carrier: SourceAdapter = {
    via: 'http',
    open: async () => ({ capabilities: { live: false, pushdown: false as const }, snapshot: async () => ({ rows: current.rows.map((r) => ({ ...r })), version: current.version, retrievedAt: 'now' }), close: async () => {} }),
  };
  const def = { ...linkedDef(), data: { sales: { source: { format: 'rows', via: 'http', at: 'https://example.test/sales' }, key: 'id' } }, analyses: { revenue: { builtin: 'formula', expression: 'units * price', name: 'revenue', table: 'sales' } } } as unknown as DashboardDef;
  const dash = await buildDashboardAsync(def, { analyses: allCalculations, sources: [carrier] });
  const session = dash.createSession({ as: 'agent' });
  const first = ((await vizAsTools(session).call('viz.dispatch', pick('North'))) as { commit: { id: string } }).commit.id;
  return { session, first, replace: async () => { current = { rows: SALES.slice(0, 6), version: 'v2' }; await dash.refresh(['sales']); } };
}
const counted = (answer: Answer) => ({
  selectedRowCount: answer['selectedRowCount'],
  rowCounts: (answer['views'] as { viewId: string; rowCount?: number }[]).filter((v) => v.rowCount !== undefined).map((v) => v.viewId),
  selectedRows: (answer['analyses'] as { selectedRows?: number }[]).map((a) => a.selectedRows),
  notJudged: (answer['time'] as { notJudged?: unknown }).notJudged,
});

describe('`viz.whats_here` says where a past position\'s counts are not judged', () => {
  it('the whole answer and `of: [\'time\']`: the fact, and no count beside it; at the head neither', async () => {
    const { session, first, replace } = await replacedBehind();
    const p = vizAsTools(session);
    await p.call('viz.dispatch', pick('South'));
    await replace();
    expect(counted(await here(p))).toEqual({ selectedRowCount: 2, rowCounts: ['C', 'D', 'E'], selectedRows: [2], notJudged: undefined }); // the head reads today's rows: 2 of the 6 are South
    session.seek(first);
    expect(counted(await here(p))).toEqual({ selectedRowCount: null, rowCounts: [], selectedRows: [undefined], notJudged: FACT });
    expect((await here(p, { of: ['time'] }))['time']).toMatchObject({ viewingPast: true, notJudged: FACT });
  });

  it('a `since` delta into the replaced position and back out: the ordinary door rebuilds each whole answer byte for byte', async () => {
    const { session, first, replace } = await replacedBehind();
    const p = vizAsTools(session);
    await p.call('viz.dispatch', pick('South'));
    const atHead = await here(p);
    await replace();
    session.seek(first);
    const into = await here(p, { since: atHead['asOf'] as string });
    expect((into['since'] as Answer)['served']).toBe('delta');
    expect(into['time']).toMatchObject({ notJudged: FACT });
    expect(into['selectedRowCount']).toBeNull(); // a top-level part never comes and goes, so a rebuilt answer keeps the served key order
    const behind = applySurfaceDelta(atHead, into) as { ok: true; answer: Answer };
    expect(text(behind.answer)).toBe(text(await here(p)));
    session.seek(session.head!);
    const out = await here(p, { since: behind.answer['asOf'] as string });
    expect((out['since'] as Answer)['served']).toBe('delta');
    const back = applySurfaceDelta(behind.answer, out) as { ok: true; answer: Answer };
    expect(text(back.answer)).toBe(text(await here(p)));
    expect(counted(back.answer).notJudged).toBeUndefined();
  });

  it('the budgeted door (`budgetedOverview: true`) serves the delta and rebuilds it too', async () => {
    const { session, first, replace } = await replacedBehind();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
    const p = vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: (() => grant) as never });
    await p.call('viz.dispatch', pick('South'));
    const held = await here(p);
    await replace();
    session.seek(first);
    const delta = await here(p, { since: (held['basis'] as Answer)['readPosition'] as string });
    expect(delta['overviewCoverage']).toBe('delta');
    const rebuilt = applySurfaceDelta(held, delta, { budgetedOverview: true }) as { ok: true; answer: Answer };
    expect(counted(rebuilt.answer)).toEqual({ selectedRowCount: null, rowCounts: [], selectedRows: [undefined], notJudged: FACT });
  });

  it('a budget that drops `time` drops the fact with it, and serves no count over the replaced table', async () => {
    const { session, first, replace } = await replacedBehind();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
    await vizAsTools(session).call('viz.dispatch', pick('South'));
    await replace();
    session.seek(first);
    const whole = await here(vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: (() => grant) as never }));
    expect(text(whole)).toContain('notJudged');
    const carried = new Set<boolean>();
    for (const cap of [2_000, 4_000, 8_000, 16_000, Buffer.byteLength(text(whole)) - 1]) {
      const reply = await here(vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never }));
      expect(text(reply).includes('notJudged'), `cap ${cap}`).toBe('time' in reply);
      expect(text(reply)).not.toContain('"rowCount"');
      expect(text(reply)).not.toContain('"selectedRows"');
      carried.add('time' in reply);
    }
    expect([...carried].sort()).toEqual([false, true]); // the budgets tried both drop `time` and keep it
  });
});
