/**
 * The two features side by side: a selection's `reaches` (main, #124) and a
 * claim's `check` (this branch) are served by the same overview, on different
 * parts (`activeSelections` and `notes`). Each must be right on its own part,
 * and a `viz.whats_here` delta in which BOTH moved must be rebuilt by
 * `applySurfaceDelta`, in both forms, into the answer read now.
 *
 * | step                                         | `activeSelections[0].reaches`        | claim 2 at the brush | the bookmark ref's `check` (no claim: a claim is made about a commit) | claim 3 at the brush |
 * |----------------------------------------------|--------------------------------------|----------------------|----------------------------------|---------------------------------|
 * | brush A (units 10–40: rows a, b), bookmark, note claiming 2 and 3 at the brush, citing the bookmark | B highlight, C navigate | `holds`, recorded 2 | `cites`, at the brush | `differs`, recorded 2 |
 * | link A→B muted, and the bookmark forgotten by another session | C navigate only        | unchanged: `holds`   | `not-held`                       | unchanged: `differs`            |
 * | delta since the first read, plain port (`asOf`) and budgeted port with a read grant | carried, rebuilt | carried, rebuilt | the rebuilt answer equals the answer read now |
 */
import { describe, expect, it } from 'vitest';
import { applySurfaceDelta, buildDashboard, vizAsTools } from './index.js';
import type { DashboardDef } from '../def/index.js';
import type { InteractionSession } from '../session/index.js';
import type { VizToolsPort } from './index.js';

/** Untyped inline rows: the def is written as a caller would hand it over. */
const DEF = {
  meta: { title: 'claims and reaches' },
  data: { sales: { rows: [{ id: 'a', region: 'North', units: 12, price: 4 }, { id: 'b', region: 'North', units: 30, price: 6 }, { id: 'c', region: 'South', units: 7, price: 4 }], key: 'id' } },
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
type Ref = { check?: unknown };
const cause = { requestedBy: 'user', computedBy: 'user' } as const;
const text = JSON.stringify;
const here = async (port: VizToolsPort, args?: Record<string, unknown>): Promise<Answer> => (await port.call('viz.whats_here', args)) as Answer;
const positionOf = (answer: Answer): string => {
  const basis = answer['basis'] as Record<string, string>;
  return basis['readPosition'] ?? basis['asOf']!;
};
const reachesIn = (answer: Answer): unknown => (answer['activeSelections'] as { reaches?: unknown }[])[0]!.reaches;
const checksIn = (answer: Answer): unknown[] => (answer['notes'] as { prose: { refs: Ref[] }[] }[])[0]!.prose[0]!.refs.map((r) => r.check);
const grantFor = (session: InteractionSession) => Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true });

const BOTH_REACHED = [
  { view: 'B', response: 'highlight', how: 'direct', label: 'Regions' },
  { view: 'C', response: 'navigate', how: 'direct' },
];

/** Brush A, bookmark it, and write a note with two claims on the brush commit, 2 (true) and 3 (false), citing the bookmark beside them. */
async function brushAndClaim(s: InteractionSession): Promise<string> {
  const brushed = await s.dispatch({ verb: 'filter', viewId: 'A', field: 'units', range: [10, 40], cause });
  if (!brushed.ok) throw new Error('brush');
  const mark = s.bookmark('big orders');
  if (!mark.ok) throw new Error('bookmark');
  const brush = brushed.commit!.id;
  const wrote = await s.dispatch({
    verb: 'describe', viewId: 'note:n1', slot: 'caption', cause,
    record: { text: '2 big orders, or 3', author: { kind: 'human' }, refs: [{ span: [0, 1], commit: brush, claim: { measure: 'rows', value: 2 } }, { span: [2, 12], bookmark: mark.bookmark.id }, { span: [17, 18], commit: brush, claim: { measure: 'rows', value: 3 } }] },
  });
  if (!wrote.ok) throw new Error('describe');
  return brush;
}

describe('a selection that reaches charts, and a note whose refs carry claims', () => {
  it('after the selection the overview serves `reaches` on the selection and `check` on each ref, each right', async () => {
    const s = buildDashboard(DEF).createSession();
    const brush = await brushAndClaim(s);
    const overview = (await s.overview()) as unknown as Answer;
    expect(reachesIn(overview)).toEqual(BOTH_REACHED);
    expect(checksIn(overview)).toEqual([{ status: 'holds', recorded: 2, at: brush }, { status: 'cites', at: brush }, { status: 'differs', recorded: 2, at: brush }]);
    expect(text(reachesIn(await here(vizAsTools(s))))).toBe(text(BOTH_REACHED)); // the agent reads the same part
  });

  it.each([[false], [true]])('a delta in which both moved is rebuilt into the answer read now (budgeted: %s)', async (budgeted) => {
    const dash = buildDashboard(DEF);
    const s = dash.createSession();
    const brush = await brushAndClaim(s);
    const grant = grantFor(s);
    const port = budgeted ? vizAsTools(s, { overviewMaxBytes: 1_000_000, readPosition: () => grant }) : vizAsTools(s);
    const held = await here(port);
    expect(reachesIn(held)).toEqual(BOTH_REACHED);
    expect(checksIn(held)).toEqual([{ status: 'holds', recorded: 2, at: brush }, { status: 'cites', at: brush }, { status: 'differs', recorded: 2, at: brush }]);

    expect((await s.dispatch({ verb: 'link', source: 'A', kind: 'interval', target: 'B', response: 'none', cause })).ok).toBe(true);
    expect(dash.createSession().forgetBookmark('big orders').ok).toBe(true);

    const delta = await here(port, { since: positionOf(held) });
    expect((delta['since'] as Answer)['served']).toBe('delta');
    expect(Object.hasOwn(delta, 'activeSelections')).toBe(true);
    expect(Object.hasOwn(delta, 'notes')).toBe(true);
    expect(reachesIn(delta)).toEqual([BOTH_REACHED[1]]);
    expect(checksIn(delta)).toEqual([{ status: 'holds', recorded: 2, at: brush }, { status: 'not-held' }, { status: 'differs', recorded: 2, at: brush }]);

    const rebuilt = budgeted ? applySurfaceDelta(held, delta, { budgetedOverview: true }) : applySurfaceDelta(held, delta);
    expect(rebuilt.ok).toBe(true);
    if (!rebuilt.ok) return;
    const now = await here(port);
    expect(reachesIn(rebuilt.answer)).toEqual([BOTH_REACHED[1]]);
    expect(checksIn(rebuilt.answer)).toEqual([{ status: 'holds', recorded: 2, at: brush }, { status: 'not-held' }, { status: 'differs', recorded: 2, at: brush }]);
    expect(text(rebuilt.answer)).toBe(text(now));
  });
});
