/**
 * The agent reads `activeSelections[i].keeps` in `viz.whats_here` on every serving: the full
 * answer, `of`, the `since` delta, `applySurfaceDelta` (both forms) and a port with a byte budget,
 * which drops it only with the `activeSelections` part and names that part on `omitted`. Nothing
 * in `src/agent` projects a selection row field by field: this file is the proof. The numbers are
 * the test's own filter over the fixture rows.
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { VizToolsPort } from './index.js';
import { makeDashboardDef, SAMPLE_ROWS } from '../session/dashboard.fixture.js';
import type { InteractionSession } from '../session/index.js';
import { memoryProvider } from '../data/index.js';
import type { DataProvider, Row as DataRow } from '../data/index.js';

type Answer = Record<string, unknown>;
type Row = { readonly viewId: string; readonly keeps?: unknown; readonly keepsNotJudged?: unknown };
const text = JSON.stringify;
const here = async (p: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await p.call('viz.whats_here', args)) as Answer;
const rowsOf = (answer: Answer) => answer['activeSelections'] as readonly Row[];
const FORMAL = { verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', intent: 'the formal ones' };
const PRICEY = { verb: 'filter', viewId: 'scatter', field: 'price', range: [80, null], intent: 'the dear ones' };
const keeps = (rows: number) => ({ table: 'data', rows, of: SAMPLE_ROWS.length });
const FORMAL_KEEPS = keeps(SAMPLE_ROWS.filter((r) => r.category === 'Formal').length);
const PRICEY_KEEPS = keeps(SAMPLE_ROWS.filter((r) => Number(r.price) >= 80).length);
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
const budgeted = (session: InteractionSession, cap: number, grant: unknown = grantFor(session)): VizToolsPort =>
  vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never });

/** A session over the fixture whose engine counts its own count calls, with two selections in force. */
async function counting(): Promise<{ session: InteractionSession; counts: () => number }> {
  const real = memoryProvider(SAMPLE_ROWS as unknown as DataRow[], { tableName: 'data' });
  let n = 0;
  const provider: DataProvider = {
    ...real,
    evaluate: async (table, clause, options) => {
      if (options?.mode === 'count') n++;
      return real.evaluate(table, clause, options);
    },
  };
  const session = buildDashboard(makeDashboardDef(), { providers: { data: provider } }).createSession({ as: 'agent' });
  const p = vizAsTools(session);
  await p.call('viz.dispatch', FORMAL);
  await p.call('viz.dispatch', PRICEY);
  return { session, counts: () => n };
}

/** The engine counts one read makes, on a fresh session with the same acts. */
async function countsFor(read: (session: InteractionSession) => Promise<unknown>): Promise<number> {
  const { session, counts } = await counting();
  const before = counts();
  await read(session);
  return counts() - before;
}

describe('the counts are not computed for a reply that cannot carry them', () => {
  const COUNTS_PER_READ = 3; // two selections on one table: one count each, one of the whole table

  it('`of` without `activeSelections` costs three engine counts fewer than the whole answer; with it, the same', async () => {
    // the session's own price of the counts, the oracle for every port below
    const without = await countsFor((s) => s.overview({ rowCounts: true }));
    expect(await countsFor((s) => s.overview({ rowCounts: true, selectionCounts: true })) - without).toBe(COUNTS_PER_READ);
    const positioned = (s: InteractionSession) => {
      const grant = grantFor(s); // one grant for the registration, as a host holds it
      return vizAsTools(s, { readPosition: (() => grant) as never });
    };
    for (const [name, port] of [['plain', (s: InteractionSession) => vizAsTools(s)], ['read position', positioned],
      ['byte budget', (s: InteractionSession) => budgeted(s, 1_000_000)]] as const) {
      const whole = await countsFor((s) => here(port(s)));
      expect(await countsFor((s) => here(port(s), { of: ['paths'] })), name).toBe(whole - COUNTS_PER_READ);
      expect(await countsFor((s) => here(port(s), { of: ['paths', 'views'] })), name).toBe(whole - COUNTS_PER_READ);
      expect(await countsFor((s) => here(port(s), { of: ['activeSelections'] })), name).toBe(whole);
    }
  });

  it('an answer without the counts and one with them at the same position are one answer to `since`, in either order', async () => {
    for (const order of [['paths-first'], ['whole-first']] as const) {
      const p = vizAsTools(fresh());
      await p.call('viz.dispatch', FORMAL);
      const first = order[0] === 'paths-first' ? await here(p, { of: ['paths'] }) : await here(p);
      const second = order[0] === 'paths-first' ? await here(p) : await here(p, { of: ['paths'] });
      const asOf = (answer: Answer) => (answer['basis'] as Answer)['asOf'] as string;
      expect(asOf(second)).toBe(asOf(first));
      await p.call('viz.dispatch', PRICEY);
      const delta = await here(p, { since: asOf(first) });
      expect((delta['since'] as Answer)['served'], order[0]).toBe('delta');
      expect(rowsOf(delta).map((r) => r.keeps), order[0]).toEqual([FORMAL_KEEPS, PRICEY_KEEPS]);
      // the base the delta was made from held the counts, so the door rebuilds the whole answer
      const whole = order[0] === 'paths-first' ? second : first;
      const rebuilt = applySurfaceDelta(whole, delta) as { ok: true; answer: Answer };
      expect(text(rebuilt.answer), order[0]).toBe(text(await here(p)));
    }
  });

  it('a held answer without the counts is a base too: the delta sends the selections whole', async () => {
    const p = vizAsTools(fresh());
    await p.call('viz.dispatch', FORMAL);
    const held = await here(p, { of: ['paths'] });
    const delta = await here(p, { since: (held['basis'] as Answer)['asOf'] as string });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    expect(rowsOf(delta).map((r) => r.keeps)).toEqual([FORMAL_KEEPS]);
  });
});

describe('`viz.whats_here` carries `activeSelections[].keeps`', () => {
  it('the full answer and `of` say each selection\'s own count, of the table\'s rows', async () => {
    const p = vizAsTools(fresh());
    await p.call('viz.dispatch', FORMAL);
    await p.call('viz.dispatch', PRICEY);
    const full = await here(p);
    expect(rowsOf(full).map((r) => [r.viewId, r.keeps])).toEqual([['bar', FORMAL_KEEPS], ['scatter', PRICEY_KEEPS]]);
    // the two together keep fewer than either alone: `selectedRowCount` is the together count
    expect(full['selectedRowCount']).toBe(SAMPLE_ROWS.filter((r) => r.category === 'Formal' && Number(r.price) >= 80).length);
    expect(text((await here(p, { of: ['activeSelections'] }))['activeSelections'])).toBe(text(full['activeSelections']));
  });

  it('a `since` delta carries the part when a count moved, and the door rebuilds the answer the port serves whole', async () => {
    const p = vizAsTools(fresh());
    await p.call('viz.dispatch', FORMAL);
    const held = await here(p);
    expect((await p.call('viz.dispatch', PRICEY)).ok).toBe(true);
    const delta = await here(p, { since: (held['basis'] as Answer)['asOf'] as string });
    expect(rowsOf(delta).map((r) => r.keeps)).toEqual([FORMAL_KEEPS, PRICEY_KEEPS]);
    const rebuilt = applySurfaceDelta(held, delta) as { ok: true; answer: Answer };
    expect(text(rebuilt.answer)).toBe(text(await here(p)));
  });

  it('a budgeted port serves it inside the part; a budget too small for the part names it on `omitted`', async () => {
    const session = fresh();
    const roomy = budgeted(session, 1_000_000);
    await roomy.call('viz.dispatch', FORMAL);
    const whole = await here(roomy);
    expect(whole['overviewCoverage']).toBe('complete');
    expect(rowsOf(whole)[0]?.keeps).toEqual(FORMAL_KEEPS);
    await roomy.call('viz.dispatch', PRICEY);
    const delta = await here(roomy, { since: (whole['basis'] as Answer)['readPosition'] as string });
    expect(delta['overviewCoverage']).toBe('delta');
    const rebuilt = applySurfaceDelta(whole, delta, { budgetedOverview: true }) as { ok: true; answer: Answer };
    expect(rowsOf(rebuilt.answer).map((r) => r.keeps)).toEqual([FORMAL_KEEPS, PRICEY_KEEPS]);
    // the part alone is over a budget only just big enough for the reply that names it
    const part = (await here(roomy))['activeSelections'];
    const bytes = Buffer.byteLength(text(part), 'utf8');
    for (let cap = 1_000; cap <= 20_000; cap += 250) {
      const reply = await here(budgeted(session, cap));
      if (reply['ok'] !== true || reply['activeSelections'] !== undefined) continue;
      expect(reply['omitted']).toContainEqual({ part: 'activeSelections', reason: 'over-budget', bytes });
      return;
    }
    throw new Error('no budget left the part out');
  });

  it('the description names the key in one clause', () => {
    const description = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.whats_here')!.description;
    expect(description).toContain('`keeps`: the rows it keeps on its own, of its table\'s rows');
  });
});
