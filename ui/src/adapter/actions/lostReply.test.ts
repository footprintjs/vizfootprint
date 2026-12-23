// @vitest-environment node
/**
 * A write reaches the server and its answer does not come back. Nobody knows
 * then whether it was recorded, and no door may say that it was not: a person
 * who is told "failed" presses again, and the same act is done twice.
 */
import { describe, expect, it, vi } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import type { Cause } from 'vizfootprint/cause';
import { makeDashboardDef } from '../../../../src/session/dashboard.fixture.js';
import { createSessionView, pollingSource } from '../sessionView.js';
import type { SessionView } from '../sessionView.js';

const STATE = {
  records: [{ id: 's1', parent: null, viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', cause: { requestedBy: 'user' } }],
  head: 's1',
  cursor: 's1',
  saved: [{ id: 'p1', name: 'coastal', conditions: [{ viewId: 'bar', kind: 'point', field: 'category', value: 'Formal' }], by: 'user', at: '2026-01-01T00:00:00.000Z' }],
};
const NOT_KNOWN = 'it is not known whether this was recorded, so check before trying again';

type Reply = () => Response | Promise<Response>;
const lost: Reply = () => { throw new TypeError('fetch failed'); };
const json = (status: number, body: unknown): Reply => () => Response.json(body, { status });
const html = (status: number): Reply => () => new Response('<html>gateway</html>', { status });
/** The status line arrived and the connection closed halfway through the body. */
const cut: Reply = () => new Response(new ReadableStream({ start: (c) => { c.enqueue(new TextEncoder().encode('{"ok":tr')); c.error(new TypeError('terminated')); } }));

async function viewOver(reply: Reply): Promise<{ view: SessionView; posts: () => number }> {
  let posts = 0;
  const fetchImpl = (async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return Response.json(STATE);
    posts++;
    return reply();
  }) as unknown as typeof fetch;
  const view = createSessionView(pollingSource({ fetchImpl }), { bookmarkReplies: true });
  await view.refresh();
  return { view, posts: () => posts };
}

interface Told { readonly ok: boolean; readonly sentence?: string; readonly reason?: string; readonly status?: string }
/** One door per shape a write's answer is read in, with the name its sentences give the endpoint. */
const WRITES: readonly (readonly [string, string, (v: SessionView) => Promise<Told>])[] = [
  ['analyze', 'the session', (v) => v.analyze('correlation')],
  ['describe', 'the session', (v) => v.describe('note:n1', 'caption', { text: 'x', author: { kind: 'human' } })],
  ['tryBookmark', 'the session', (v) => v.tryBookmark!('spike')],
  ['saveSelection', 'the saved-selection door', (v) => v.saveSelection('mine')],
  ['renameSaved', 'the saved-selection door', (v) => v.renameSaved('p1', 'mine')],
  ['applySaved', 'the saved-selection door', (v) => v.applySaved('p1')],
  ['adoptPath', 'the paths endpoint', (v) => v.adoptPath('other')],
];
const ask = async (run: (v: SessionView) => Promise<Told>, reply: Reply): Promise<Told & { words?: string }> => {
  const { view } = await viewOver(reply);
  const told = await run(view);
  view.dispose();
  return { ...told, words: told.sentence ?? told.reason };
};

describe.each(WRITES)('%s, a write', (_name, door, run) => {
  it.each<[string, Reply, string]>([
    ['the reply is lost', lost, `${door} did not answer`],
    ['a gateway answers 504 in HTML', html(504), `${door} answered 504`],
    ['a gateway answers 502 in JSON of its own', json(502, { message: 'bad gateway' }), `${door} answered 502`],
    ['the request timed out (408)', html(408), `${door} answered 408`],
    ['the server broke and says only that', json(500, { ok: false }), `${door} answered 500`],
    ['the server broke and says why', json(500, { error: 'boom' }), 'boom'],
    ['the server broke and its reason is empty', json(500, { error: '' }), `${door} answered 500`],
    ['the body is cut off', cut, `the answer from ${door} could not be read`],
    ['the answer is empty', () => new Response(null, { status: 204 }), `the answer from ${door} could not be read`],
    ['the answer is JSON that says nothing', json(200, {}), `the answer from ${door} could not be read`],
    ['the answer is not an object', json(200, null), `the answer from ${door} could not be read`],
  ])('%s: not known, and says to look first', async (_what, reply, said) => {
    const told = await ask(run, reply);
    expect(told).toMatchObject({ ok: false, status: 'unknown', words: `${said} — ${NOT_KNOWN}` });
  });

  it.each<[string, Reply, string]>([
    ['no such endpoint', html(404), `${door} answered 404`],
    ['too many requests', html(429), `${door} answered 429`],
    ['a request it cannot read', json(400, { ok: false, error: 'the body needs a name' }), 'the body needs a name'],
    ['an error the app itself answers with a 200', json(200, { error: 'the body needs a name' }), 'the body needs a name'],
  ])('%s: turned down, in plain words and with no doubt in them', async (_what, reply, said) => {
    const told = await ask(run, reply);
    expect(told).toMatchObject({ ok: false, words: said });
    expect(told).not.toHaveProperty('status');
  });

  const no = 'the session said no';
  it.each([200, 409, 500, 504].flatMap((status) => [
    [status, 'rejection', { rejection: { detail: no } }],
    [status, 'gap', { gap: { detail: no } }],
    [status, 'rejected', { rejected: no }],
  ] as const))('the session said no (status %i, as `%s`): its own sentence stands, and nothing is in doubt', async (status, _shape, refusal) => {
    const told = await ask(run, json(status, { ok: false, ...refusal }));
    expect(told).toMatchObject({ ok: false, words: no });
    expect(told).not.toHaveProperty('status');
  });

  it('a refusal with no words, and a `status` of the server\'s own: still a refusal', async () => {
    const told = await ask(run, json(200, { ok: false, status: 'closed' }));
    expect(told.ok).toBe(false);
    expect(told.words).toMatch(/answered 200|refused/);
    expect(told.status).toBeUndefined();
  });

  it('the session said yes', async () => {
    expect(await ask(run, json(200, { ok: true }))).toMatchObject({ ok: true });
  });
});

describe('what never claims a write', () => {
  it('an act that cannot be put into JSON never left: plain words, and no request', async () => {
    const { view, posts } = await viewOver(json(200, { ok: true }));
    expect(await view.emit('bar', { rawValue: 1n, encoding: { kind: 'point', field: 'n' } })).toEqual({ ok: false, sentence: 'could not reach the session' });
    expect(posts()).toBe(0);
    view.dispose();
  });

  it.each<[string, Reply, string]>([
    ['the reply is lost', lost, 'could not reach the compare endpoint'],
    ['a gateway answers 504', html(504), 'the compare endpoint answered 504'],
    ['the body is cut off', cut, 'could not reach the compare endpoint'],
  ])('compare only reads (%s): it keeps its plain words', async (_what, reply, reason) => {
    const { view } = await viewOver(reply);
    expect(await view.compare('main', 'other')).toEqual({ ok: false, reason });
    view.dispose();
  });

  it.each<[string, Reply, string]>([
    ['the reply is lost', lost, 'could not reach the session'],
    ['a gateway answers 504', html(504), 'the session answered 504'],
    ['the body is cut off', cut, 'could not reach the session'],
  ])('a seek records nothing and may be asked again (%s): it keeps its plain words', async (_what, reply, sentence) => {
    const { view } = await viewOver(reply);
    expect(await view.seek('s1')).toEqual({ ok: false, sentence });
    expect(await view.returnToNow()).toEqual({ ok: false, sentence });
    view.dispose();
  });
});

it('a test whose first answer was lost: the person is told to look, and the refreshed view already shows the step', async () => {
  const session = buildDashboard(makeDashboardDef()).createSession();
  const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
  const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') return Response.json({ records: session.log.records, head: session.head, cursor: session.cursor() });
    await session.dispatch({ verb: 'analyze', analysisId: 'correlation', cause });
    throw new TypeError('fetch failed');
  }) as unknown as typeof fetch;
  const view = createSessionView(pollingSource({ fetchImpl }));
  await view.refresh();
  expect(await view.analyze('correlation')).toEqual({ ok: false, status: 'unknown', sentence: `the session did not answer — ${NOT_KNOWN}` });
  expect(session.ledger()).toHaveLength(1); // it ran, and spent its share of the test budget
  expect(view.getState().commits.map((c) => c.viewId)).toEqual(['analysis:correlation']);
  view.dispose();
});
