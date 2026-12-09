/**
 * The agent reads `views[].chartKind` in `viz.whats_here` on every serving: the full answer, `of`,
 * the `since` delta (where `views` comes back by id), `applySurfaceDelta` (both forms) and a port
 * with a byte budget, which drops it only with the `views` part and names that part on `omitted`.
 * Nothing in `src/agent` projects a view's kind on its own: this file is the proof.
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { VizToolsPort } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import type { InteractionSession } from '../session/index.js';

type Answer = Record<string, unknown>;
type View = { readonly viewId: string; readonly chartKind?: string };
const text = JSON.stringify;
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), 'utf8');
const here = async (p: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await p.call('viz.whats_here', args)) as Answer;
const kinds = (views: unknown): Record<string, string | undefined> => Object.fromEntries((views as View[]).map((v) => [v.viewId, v.chartKind]));
const DECLARED = { scatter: 'point', bar: 'bar', cluster: undefined, display: undefined };
const REBIND = { verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating', intent: 'rating across' };
const fresh = (): InteractionSession => buildDashboard(makeDashboardDef()).createSession({ as: 'agent' });
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
const budgeted = (session: InteractionSession, cap: number, grant: unknown = grantFor(session)): VizToolsPort =>
  vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never });

describe('`viz.whats_here` carries `views[].chartKind`', () => {
  it('the full answer and `of: [views]` say each declared kind, and no key where none is declared', async () => {
    const p = vizAsTools(fresh());
    const full = await here(p);
    expect(kinds(full['views'])).toEqual(DECLARED);
    expect((full['views'] as Answer[]).filter((v) => 'chartKind' in v).map((v) => v['viewId'])).toEqual(['scatter', 'bar']);
    expect(text((await here(p, { of: ['views'] }))['views'])).toBe(text(full['views']));
  });

  it('a `since` delta carries it on every changed view, and the door rebuilds the whole answer', async () => {
    const p = vizAsTools(fresh());
    const held = await here(p);
    expect((await p.call('viz.dispatch', REBIND)).ok).toBe(true);
    const delta = await here(p, { since: held['asOf'] as string });
    const views = delta['views'] as { delta: string; changed: View[] };
    expect(views.delta).toBe('by-id');
    expect(views.changed.map((v) => [v.viewId, v.chartKind])).toEqual([['scatter', 'point']]);
    const rebuilt = applySurfaceDelta(held, delta) as { ok: true; answer: Answer };
    expect(rebuilt.ok).toBe(true);
    expect(kinds(rebuilt.answer['views'])).toEqual(DECLARED);
    expect(text(rebuilt.answer)).toBe(text(await here(p)));
  });

  it('a budgeted port serves it inside `views`, and a budget too small for `views` names the part, never the key', async () => {
    const session = fresh();
    const roomy = budgeted(session, 1_000_000);
    const whole = await here(roomy);
    expect(whole['overviewCoverage']).toBe('complete');
    expect(kinds(whole['views'])).toEqual(DECLARED);
    // the budget's own count of the part, with the kinds in it
    const viewBytes = bytes(whole['views']);
    const tight = await here(budgeted(session, 2_000)); // on this fixture the packer leaves `views` out at 2,000 bytes
    expect(tight['overviewCoverage']).toBe('partial');
    expect(tight['views']).toBeUndefined();
    expect(tight['omitted']).toContainEqual({ part: 'views', reason: 'over-budget', bytes: viewBytes });
    // the reader's door: a later delta from the complete answer still lays the kinds back
    await roomy.call('viz.dispatch', REBIND);
    const delta = await here(roomy, { since: (whole['basis'] as Answer)['readPosition'] as string });
    expect(delta['overviewCoverage']).toBe('delta');
    const rebuilt = applySurfaceDelta(whole, delta, { budgetedOverview: true }) as { ok: true; answer: Answer };
    expect(rebuilt.ok).toBe(true);
    expect(kinds(rebuilt.answer['views'])).toEqual(DECLARED);
  });

  it('the description names the key in one clause', () => {
    const description = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.whats_here')!.description;
    expect(description).toContain('`chartKind`: the kind the definition declares');
  });
});
