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
    const delta = await here(p, { since: held['asOf'] as string });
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
