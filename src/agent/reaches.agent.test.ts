/**
 * The agent reads `reaches` (and a cleared row's `released`) in `viz.whats_here`, whole, on every
 * serving: the full answer, `of`, `since`, and a port with a byte budget. Nothing in `src/agent`
 * projects a selection row field by field, so the keys ride the part as the session states them;
 * this file is the proof, and it pins the reader-side door (`applySurfaceDelta`, both forms) on a
 * delta whose `activeSelections` part changed in `reaches` alone.
 *
 * `viz.selection_changes` serves committed selections read from the log (`commitId`, `viewId`,
 * `kind`, `field`, `value`, who), not `SelectionInfo`, and a commit is unchanged by this key, so
 * that port carries no `reaches`: pinned below.
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import type { VizToolsPort } from './index.js';

const ROWS = [
  { id: 'a', region: 'North', units: 12, price: 4 },
  { id: 'b', region: 'North', units: 30, price: 6 },
  { id: 'c', region: 'South', units: 7, price: 4 },
];
const DEF = {
  meta: { title: 'reaches' },
  data: { sales: { rows: ROWS, key: 'id' } },
  defaultTable: 'sales',
  actors: { A: { actor: 'user', label: 'Sizes' }, B: { actor: 'user', label: 'Regions' }, C: { actor: 'user' } },
  encodings: [
    { viewId: 'A', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'units', y: 'price' } },
    { viewId: 'B', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
    { viewId: 'C', chartKind: 'bar', channels: ['category'], initial: { category: 'region' } },
  ],
  links: [
    { source: 'A', kind: 'interval', target: 'B', response: 'highlight' },
    { source: 'A', kind: 'interval', target: 'C', response: 'navigate' },
  ],
  linkDefault: 'none',
} as unknown as DashboardDef;

type Answer = Record<string, unknown>;
const text = JSON.stringify;
const bytes = (value: unknown): number => Buffer.byteLength(JSON.stringify(value), 'utf8');
const here = async (p: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await p.call('viz.whats_here', args)) as Answer;
const BRUSH = { verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], intent: 'big orders' };
const MUTE_B = { verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'none', intent: 'stop dimming the regions' };
const REACHES = [
  { view: 'B', response: 'highlight', how: 'direct', label: 'Regions' },
  { view: 'C', response: 'navigate', how: 'direct' },
];
const fresh = (): InteractionSession => buildDashboard(DEF).createSession({ as: 'agent' });
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });
/** A port with a byte budget. The grant is one object for the port's life: a grant that changes between reads discards the port's positions. */
const budgeted = (session: InteractionSession, cap: number, grant: unknown = grantFor(session)): VizToolsPort =>
  vizAsTools(session, { overviewMaxBytes: cap, readPosition: (() => grant) as never });
const positionless = ({ basis, ...rest }: Answer): string => {
  const { readPosition: _position, ...kept } = basis as Answer;
  return text({ ...rest, basis: kept });
};
const selectionsOf = (answer: Answer) => answer['activeSelections'] as readonly { viewId: string; reaches?: unknown }[];

describe('`viz.whats_here` carries `reaches` whole', () => {
  it('the full answer, `of` and `since` hand back the same part, key included', async () => {
    const p = vizAsTools(fresh());
    const before = await here(p);
    expect((await p.call('viz.dispatch', BRUSH)).ok).toBe(true);
    const full = await here(p);
    expect(selectionsOf(full)[0]?.reaches).toEqual(REACHES);
    expect(text((await here(p, { of: ['activeSelections'] }))['activeSelections'])).toBe(text(full['activeSelections']));
    expect(text((await here(p, { since: before['asOf'] as string }))['activeSelections'])).toBe(text(full['activeSelections']));
  });

  it('a cleared row carries `released`', async () => {
    const p = vizAsTools(fresh());
    await p.call('viz.dispatch', BRUSH);
    await p.call('viz.dispatch', { ...BRUSH, range: null, intent: 'clear' });
    expect((await here(p))['clearedSelections']).toEqual([expect.objectContaining({ viewId: 'A', released: ['B', 'C'] })]);
  });

  it('the description says what the key means, and what it does not', async () => {
    const menu = vizAsTools(fresh()).tools();
    const description = menu.find((t) => t.name === 'viz.whats_here')!.description;
    expect(description).toContain('sent by the link; whether a chart draws it is not recorded');
    expect(description).toContain('one hop');
    expect(description).toContain('`released`');
  });
});

describe('a delta whose `activeSelections` changed in `reaches` alone', () => {
  it('the ordinary door rebuilds the answer the port would serve whole', async () => {
    const session = fresh();
    const p = vizAsTools(session);
    await p.call('viz.dispatch', BRUSH);
    const held = await here(p);
    expect((await p.call('viz.dispatch', MUTE_B)).ok).toBe(true);
    const delta = await here(p, { since: held['asOf'] as string });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    // the part moved, and the only key of its one row that moved is `reaches`
    const [was] = selectionsOf(held);
    const [now] = selectionsOf(delta);
    expect(Object.keys(now!).filter((key) => text((now as Answer)[key]) !== text((was as Answer)[key]))).toEqual(['reaches']);
    expect(now!.reaches).toEqual([REACHES[1]]);
    const rebuilt = applySurfaceDelta(held, delta);
    expect(text(rebuilt)).toBe(text({ ok: true, answer: await here(p) }));
  });

  it('the budgeted door (`budgetedOverview: true`) does the same', async () => {
    const session = fresh();
    const p = budgeted(session, 1_000_000);
    await p.call('viz.dispatch', BRUSH);
    const held = await here(p);
    expect(held['overviewCoverage']).toBe('complete');
    await p.call('viz.dispatch', MUTE_B);
    const delta = await here(p, { since: (held['basis'] as Answer)['readPosition'] as string });
    expect(delta['overviewCoverage']).toBe('delta');
    expect(selectionsOf(delta)[0]?.reaches).toEqual([REACHES[1]]);
    const rebuilt = applySurfaceDelta(held, delta, { budgetedOverview: true }) as { ok: boolean; answer: Answer };
    expect(rebuilt.ok).toBe(true);
    expect(positionless(rebuilt.answer)).toBe(positionless(await here(budgeted(session, 1_000_000))));
  });
});

describe('a budget counts the new bytes; a caller with no grant learns nothing new', () => {
  it('a budget the answer fitted without `reaches` no longer serves it whole', async () => {
    const session = fresh();
    const roomy = budgeted(session, 1_000_000);
    await roomy.call('viz.dispatch', BRUSH);
    const whole = await here(roomy);
    const withoutReaches = { ...whole, activeSelections: selectionsOf(whole).map(({ reaches: _r, ...row }) => row) };
    const tight = await here(budgeted(session, bytes(withoutReaches)));
    expect(tight['overviewCoverage']).not.toBe('complete');
    expect(bytes(whole) - bytes(withoutReaches)).toBe(bytes(selectionsOf(whole)[0]!.reaches) + ',"reaches":'.length);
  });

  it('no grant: the bare refusal, the same bytes before and after a brush', async () => {
    const session = fresh();
    const port = vizAsTools(session, { overviewMaxBytes: 1_000_000, readPosition: () => undefined });
    const before = text(await here(port));
    await vizAsTools(session).call('viz.dispatch', BRUSH);
    const after = text(await here(port));
    expect(after).toBe(before);
    expect(JSON.parse(after)).toEqual({ ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' });
  });
});

describe('`viz.selection_changes` serves commits, so it carries no `reaches`', () => {
  it('its entries name the committed selection only, while the overview row of the same selection lists `reaches`', async () => {
    const session = fresh();
    const grant = { session, revision: '1', reader: 'agent' as const, allows: () => true };
    const p = vizAsTools(session, { selectionHistory: () => grant });
    // a scalar selection (the port serves scalar ones only) that a link sends on
    await p.call('viz.dispatch', { verb: 'link', source: 'A', kind: 'point', target: 'B', response: 'filter', intent: 'a pick filters the regions' });
    const start = JSON.parse(p.selectionHistory.read({})) as { to: string };
    await p.call('viz.dispatch', { verb: 'select', viewId: 'A', field: 'region', value: 'North', intent: 'the north' });
    const changes = JSON.parse(p.selectionHistory.read({ after: start.to })) as { status: string; entries: readonly Answer[] };
    expect(changes.status).toBe('ready');
    expect(changes.entries).toEqual([expect.objectContaining({ viewId: 'A', kind: 'point', field: 'region', value: 'North' })]);
    expect(text(changes)).not.toContain('reaches');
    expect(selectionsOf(await here(p))[0]?.reaches).toEqual([{ view: 'B', response: 'filter', how: 'direct', label: 'Regions' }]);
  });
});
