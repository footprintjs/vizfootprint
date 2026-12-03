/**
 * The agent reads `views[].rowCount` in `viz.whats_here` on every serving: the full answer, `of`,
 * `since` (where `views` comes back narrowed by id), and a port with a byte budget. Nothing in
 * `src/agent` projects a view row field by field for the key, so it rides the part as the session
 * states it; this file is the proof, and it pins the reader-side door (`applySurfaceDelta`, both
 * forms) on a delta whose `views` part changed in `rowCount` alone.
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { InteractionSession } from '../session/index.js';
import type { VizToolsPort } from './index.js';
import { linkedDef } from '../session/rowCount.fixture.js';

type Answer = Record<string, unknown>;
type ViewRow = { viewId: string; rowCount?: number };
const text = JSON.stringify;
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), 'utf8');
const here = async (p: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await p.call('viz.whats_here', args)) as Answer;
const brush = (range: [number, number]) => ({ verb: 'filter', viewId: 'A', field: 'units', range, intent: 'sizes' });
const fresh = (): InteractionSession => buildDashboard(linkedDef()).createSession({ as: 'agent' });
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
const budgeted = (session: InteractionSession, cap: number, grant: unknown = grantFor(session)): VizToolsPort =>
  vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never });
const positionless = ({ basis, ...rest }: Answer): string => {
  const { readPosition: _position, ...kept } = basis as Answer;
  return text({ ...rest, basis: kept });
};
const viewsOf = (answer: Answer) => answer['views'] as readonly ViewRow[];
const countsOf = (answer: Answer): Record<string, number> => Object.fromEntries(viewsOf(answer).filter((v) => v.rowCount !== undefined).map((v) => [v.viewId, v.rowCount!]));

describe('`viz.whats_here` carries `rowCount` on the views a filter reaches', () => {
  it('the full answer and `of` hand back the same `views`, counts included; `since` names the view whose count moved', async () => {
    const p = vizAsTools(fresh());
    const before = await here(p);
    expect(countsOf(before)).toEqual({});
    expect((await p.call('viz.dispatch', brush([10, 40]))).ok).toBe(true);
    const full = await here(p);
    expect(countsOf(full)).toEqual({ B: 7 });
    expect(text((await here(p, { of: ['views'] }))['views'])).toBe(text(full['views']));
    const delta = await here(p, { since: before['asOf'] as string });
    expect(delta['views']).toMatchObject({ delta: 'by-id', by: 'viewId', changed: [expect.objectContaining({ viewId: 'B', rowCount: 7 })] });
  });

  it('the agent always asks: the paging door carries the counts too, while the session\'s own overview, asked without the option, carries none', async () => {
    const session = fresh();
    const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true } as const);
    const paging = vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: (() => grant) as never, pathEventPaging: true });
    await paging.call('viz.dispatch', brush([10, 40]));
    expect(countsOf(await here(paging, { of: ['views'] }))).toEqual({ B: 7 });
    expect((await session.overview()).views.some((v) => 'rowCount' in v)).toBe(false);
  });

  it('the description says what the key means', () => {
    const description = vizAsTools(fresh()).tools().find((t) => t.name === 'viz.whats_here')!.description;
    expect(description).toContain('rows this chart keeps under the filters that reach it; absent when no filter reaches it or it could not be read');
    expect(description).toContain('at a past position where a table a count reads — its own, or one a filter travelled a relation from — was replaced since, or is one the record names no version for, that count is not judged: its `rowCount` is absent (over the default table `analyses[].selectedRows` is absent too and `selectedRowCount` is null), and `time.notJudged` lists each such table and why');
  });
});

describe('a delta whose `views` changed in `rowCount` alone', () => {
  it('the ordinary door rebuilds the answer the port would serve whole', async () => {
    const p = vizAsTools(fresh());
    await p.call('viz.dispatch', brush([10, 40]));
    const held = await here(p);
    await p.call('viz.dispatch', brush([10, 30]));
    const delta = await here(p, { since: held['asOf'] as string });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    const changed = (delta['views'] as { changed: readonly ViewRow[] }).changed;
    expect(changed.map((v) => v.viewId)).toEqual(['B']);
    const was = viewsOf(held).find((v) => v.viewId === 'B')!;
    expect(Object.keys(changed[0]!).filter((key) => text((changed[0] as Answer)[key]) !== text((was as Answer)[key]))).toEqual(['rowCount']);
    expect(changed[0]!.rowCount).toBe(5);
    expect(text(applySurfaceDelta(held, delta))).toBe(text({ ok: true, answer: await here(p) }));
  });

  it('the budgeted door (`budgetedOverview: true`) does the same', async () => {
    const session = fresh();
    const p = budgeted(session, 1_000_000);
    await p.call('viz.dispatch', brush([10, 40]));
    const held = await here(p);
    expect(held['overviewCoverage']).toBe('complete');
    await p.call('viz.dispatch', brush([10, 30]));
    const delta = await here(p, { since: (held['basis'] as Answer)['readPosition'] as string });
    expect(delta['overviewCoverage']).toBe('delta');
    const rebuilt = applySurfaceDelta(held, delta, { budgetedOverview: true }) as { ok: boolean; answer: Answer };
    expect(rebuilt.ok).toBe(true);
    expect(countsOf(rebuilt.answer)).toEqual({ B: 5 });
    expect(positionless(rebuilt.answer)).toBe(positionless(await here(budgeted(session, 1_000_000))));
  });
});

describe('a budget counts the bytes; `rowCount` never rides without its `views`; no grant learns nothing', () => {
  it('a budget the answer fitted without `rowCount` no longer serves it whole, by exactly the key\'s bytes', async () => {
    const session = fresh();
    const roomy = budgeted(session, 1_000_000);
    await roomy.call('viz.dispatch', brush([10, 40]));
    const whole = await here(roomy);
    const withoutCounts = { ...whole, views: viewsOf(whole).map(({ rowCount: _n, ...row }) => row) };
    expect(bytes(whole) - bytes(withoutCounts)).toBe(',"rowCount":7'.length);
    const tight = await here(budgeted(session, bytes(withoutCounts)));
    expect(tight['overviewCoverage']).not.toBe('complete');
  });

  it('when the plan drops `views`, no count is served anywhere in the answer', async () => {
    const session = fresh();
    const roomy = budgeted(session, 1_000_000);
    await roomy.call('viz.dispatch', brush([10, 40]));
    const whole = await here(roomy);
    // room for `basis` (every reply carries it) and as many bytes again as `views` holds: so for much of the answer, and
    // never for `views` with its key beside `basis` and the reply's other keys
    const tight = await here(budgeted(session, bytes(whole['basis']) + bytes(whole['views'])));
    expect(tight['views']).toBeUndefined();
    expect(tight['omitted']).toEqual(expect.arrayContaining([expect.objectContaining({ part: 'views', reason: 'over-budget' })]));
    expect(text(tight)).not.toContain('rowCount');
    const asked = await here(vizAsTools(session), { of: ['activeSelections'] });
    expect(text(asked)).not.toContain('rowCount');
  });

  it('no grant: the bare refusal, the same bytes before and after a brush', async () => {
    const session = fresh();
    const port = vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => undefined });
    const before = text(await here(port));
    await vizAsTools(session).call('viz.dispatch', brush([10, 40]));
    expect(text(await here(port))).toBe(before);
    expect(JSON.parse(before)).toEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
  });
});
