import { expect, vi } from 'vitest';
import { BranchRefs } from 'vizfootprint/branches';
import { buildDashboard, vizAsTools } from 'vizfootprint/agent';
import { openHistoryReader, openOrderedHistory } from 'vizfootprint/session';
import { pathEventAt, pathEventCount } from '../../branches/pathEventAccess.js';
import { refusalSentence } from '../overviewBudget/refusal.js';

export const bytes = object => Buffer.byteLength(JSON.stringify(object));
export const refused = { ok: false, reason: 'OVERVIEW_REPLY_UNAVAILABLE' };
export const unavailable = { ok: false, reason: 'PATH_EVENTS_UNAVAILABLE' };
export const pathsOnly = { of: ['paths'] };
/** A refusal that says why. The sentences themselves are pinned word for word in `../overviewBudget/refusal.test.mjs`. */
export const because = (bare, cause) => ({ ...bare, detail: refusalSentence(cause) });
export const journalMoved = because(refused, { why: 'journal' });
export const notHeld = because(unavailable, { why: 'not-held', overview: 'viz.whats_here', cuts: 4, continuations: 1024 });
export const staleCut = because(unavailable, { why: 'stale-cut', overview: 'viz.whats_here' });
export const tooLarge = index => because({ ok: false, reason: 'PATH_EVENT_TOO_LARGE' }, { why: 'row', index, pageBytes: 8192 });

export function nativeCounters() {
  let copiedRows = 0;
  const ordinary = BranchRefs.prototype.events;
  const copies = vi.spyOn(BranchRefs.prototype, 'events').mockImplementation(function () {
    const rows = ordinary.call(this);
    copiedRows += rows.length;
    return rows;
  });
  const visits = vi.spyOn(BranchRefs.prototype, pathEventAt);
  const lengths = vi.spyOn(BranchRefs.prototype, pathEventCount);
  return {
    snapshot: () => ({ copies: copies.mock.calls.length, copiedRows, visits: visits.mock.calls.length,
      lengths: lengths.mock.calls.length }),
    reset() { copiedRows = 0; copies.mockClear(); visits.mockClear(); lengths.mockClear(); },
  };
}

export async function fixture(count, cap = 16000, fields = {}) {
  const session = buildDashboard({
    data: { data: { rows: [{ category: 'A', ...fields }, { category: 'B', ...fields }] } },
    defaultTable: 'data', actors: { bar: { actor: 'user' } },
    encodings: [{ viewId: 'bar', chartKind: 'bar', channels: ['x'], initial: { x: 'category' } }],
  }).createSession();
  const history = openOrderedHistory(session, { stream: 'paths', generation: 'g1', dataRevision: 'data1' });
  const cause = { requestedBy: 'user', computedBy: 'user' };
  async function select(value) {
    const result = await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value, cause }, { as: 'user' });
    expect(result.ok).toBe(true);
    return result.commit.id;
  }
  const ids = [];
  for (let i = 0; i < count; i++) ids.push(await select(i % 2 ? 'B' : 'A'));

  let grant = Object.freeze({ session, reader: 'reader', revision: '1', overviewPartSizes: true, pathEvents: true });
  const current = () => grant;
  const storeState = { value: undefined };
  const store = { transaction: (_key, task) => task({
    read: () => storeState.value, write: next => { storeState.value = structuredClone(next); },
    accepted: () => undefined, rememberAcceptance: () => {},
  }) };
  const actsGrant = Object.freeze({ session, reader: 'acts', revision: '1', allows: () => true });
  const acts = openHistoryReader(history, store, () => actsGrant);
  const portFor = (limit, readPosition = current) =>
    vizAsTools(session, { overviewMaxBytes: limit, readPosition, pathEventPaging: true, acts });
  return {
    session, ids, select, port: portFor(cap), portFor,
    current, grant: next => { grant = next; },
    ordered: { acts, state: () => structuredClone(storeState.value) },
  };
}

export const overview = (port, args = pathsOnly) => port.call('viz.whats_here', args);
export const page = (port, after, max = 20) => port.call('viz.paths', { action: 'events', after, max });

export async function readAll(port, reply, max = 20) {
  const { cut, tailFrom, after, eventsTotal } = reply.pathEventsPage;
  const result = [];
  const pages = [];
  for (let token = after; token !== null;) {
    if (pages.length >= eventsTotal) throw new Error('reference did not advance');
    const next = await page(port, token, max);
    expect(next.ok).toBe(true);
    expect(next.cut).toBe(cut);
    expect(next.from).toBe(result.length);
    expect(bytes(next)).toBeLessThanOrEqual(8192);
    pages.push(next);
    result.push(...next.events);
    token = next.next;
  }
  expect(result).toHaveLength(tailFrom);
  result.push(...(reply.paths?.events ?? []));
  expect(result).toHaveLength(eventsTotal);
  return { events: result, pages };
}
