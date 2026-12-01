import { expect, it, vi } from 'vitest';
import { applySurfaceDelta, openWalkSelectionReader, vizAsTools, type WalkSelectionAsk } from '../index.js';
import type { InteractionSession } from '../../session/session.js';
import * as indexed from '../../session/walkSelection/indexed.js';
import { chainSession, edges, selectWalk, walkSession } from './fixture.coverage.helpers.js';

const overview = 'viz.whats_here';
const value = 'viz.selection_value';
const denied = { ok: false, reason: 'WALK_SELECTION_UNAVAILABLE' };
const selection = JSON.stringify({ of: ['activeSelections'], viewId: edges });
const start = (commitId: string, viewId = edges) => JSON.stringify({ viewId, commitId });
const next = (read: unknown, offset: unknown) => JSON.stringify({ read, offset });
const bytes = (reply: unknown) => Buffer.byteLength(JSON.stringify(reply));

function enrollment(session: InteractionSession, allows = (_ask: WalkSelectionAsk) => true, overviewMaxBytes = 16_000) {
  let grant = Object.freeze({ session, reader: 'local reader', allows });
  const reader = openWalkSelectionReader(session, { currentGrant: () => grant, overviewMaxBytes });
  return { reader, replace() { grant = Object.freeze({ ...grant }); } };
}

it('reassembles the original 10,000 ordered IDs with bounded work and exact wire bytes', async () => {
  const { session, ids } = chainSession(10_000);
  const commit = await selectWalk(session, ids[0]);
  const ordinary = await vizAsTools(session).call(overview);
  expect(ordinary.activeSelections).toMatchObject([{ commitId: commit.id, value: commit.value }]);
  const { reader } = enrollment(session);
  const visits = vi.spyOn(indexed, 'readWalkId');
  const overviewReads = vi.spyOn(session, 'overview');
  const logCopies = vi.spyOn(session.log, 'records', 'get');
  try {
    const result = await reader.call(overview, selection);
    expect(result).toEqual({ ok: true, overviewCoverage: 'partial', activeSelections: [{
      viewId: edges, kind: 'neighbourhood', value: { commitId: commit.id, sample: ids.slice(0, 3), count: ids.length },
    }] });
    expect(applySurfaceDelta(ordinary, result, { budgetedOverview: true }).ok).toBe(false);
    expect(visits).toHaveBeenCalledTimes(3);
    visits.mockClear();

    const initial = await reader.call(value, start(commit.id));
    const reconstructed: unknown[] = [];
    let page = initial;
    let pages = 0;
    let maxBytes = 0;
    let maxVisits = 0;
    let priorVisits = 0;
    while (true) {
      const pageIds = page.ids as unknown[];
      expect(page).toMatchObject({ ok: true, read: initial.read, viewId: edges, commitId: commit.id,
        count: ids.length, offset: reconstructed.length });
      const visitsOnPage = visits.mock.calls.length - priorVisits;
      expect(visitsOnPage).toBe(pageIds.length);
      priorVisits = visits.mock.calls.length;
      maxVisits = Math.max(maxVisits, visitsOnPage);
      maxBytes = Math.max(maxBytes, bytes(page));
      expect(maxBytes).toBeLessThanOrEqual(8192);
      expect(maxVisits).toBeLessThanOrEqual(256);
      reconstructed.push(...pageIds);
      pages++;
      if (page.next === null) break;
      expect(page.next).toBe(reconstructed.length);
      page = await reader.call(value, next(initial.read, page.next));
      expect(page.question).toBeUndefined();
    }
    expect({ ...(initial.question as object), ids: reconstructed }).toEqual(commit.value);
    expect(reconstructed).toEqual(ids);
    expect(visits).toHaveBeenCalledTimes(10_000);
    expect(overviewReads).not.toHaveBeenCalled();
    expect(logCopies).not.toHaveBeenCalled();
    console.info(JSON.stringify({ walkIds: reconstructed.length, pages, summaryBytes: bytes(result),
      sampleVisits: 3, pageVisits: visits.mock.calls.length, maxPageBytes: maxBytes, maxPageVisits: maxVisits,
      fullOverviewReads: overviewReads.mock.calls.length, logSnapshots: logCopies.mock.calls.length }));
  } finally {
    vi.restoreAllMocks();
  }
});

it('authorizes the summary and the exact historical value separately', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const summaryOnly = enrollment(session, ask => ask.purpose === 'summary').reader;
  expect(await summaryOnly.call(overview, selection)).toMatchObject({ ok: true });
  expect(await summaryOnly.call(value, start(a.id))).toEqual(denied);
  const fullOnly = enrollment(session, ask => ask.purpose === 'full').reader;
  expect(await fullOnly.call(overview, selection)).toEqual(denied);
  const opening = await fullOnly.call(value, start(a.id));
  expect(opening).toMatchObject({ ok: true, commitId: a.id, ids: ['flu', 'cold', 'strep'] });
  const activeOnly = enrollment(session, ask => ask.active).reader;
  const activeOpening = await activeOnly.call(value, start(a.id));
  const b = await selectWalk(session, 'strep');
  expect(await activeOnly.call(value, next(activeOpening.read, 1))).toEqual(denied);
  expect(await fullOnly.call(value, next(opening.read, 1))).toMatchObject({ ok: true, commitId: a.id, ids: ['cold', 'strep'] });
  expect(await summaryOnly.call(overview, selection)).toMatchObject({ activeSelections: [{ value: { commitId: b.id } }] });
  expect(await fullOnly.call(value, start(a.id, 'net~nodes'))).toEqual(denied);
  expect(await fullOnly.call(value, start('absent'))).toEqual(denied);
  expect(await fullOnly.call(value, next(opening.read, 3))).toEqual(denied);
  expect(await fullOnly.call(value, next(opening.read, 1.5))).toEqual(denied);
  await selectWalk(session, null);
  expect(await summaryOnly.call(overview, selection)).toEqual(denied);
  expect(await fullOnly.call(value, next(opening.read, 1))).toMatchObject({ ok: true });
});

it('keeps denial uniform and rejects unrelated routes and unbounded arguments before visiting IDs', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const { reader } = enrollment(session, () => false);
  const allowed = enrollment(session).reader;
  const visit = vi.spyOn(indexed, 'readWalkId');
  const trapped = vi.fn(() => { throw Error('untrusted input'); });
  try {
    expect(await reader.call(overview, selection)).toEqual(denied);
    expect(await reader.call(value, start(a.id))).toEqual(denied);
    const b = await selectWalk(session, 'unknown-isolated');
    expect(await reader.call(overview, selection)).toEqual(denied);
    expect(await reader.call(value, start(b.id))).toEqual(denied);
    expect(await allowed.call('viz.compare', '{"read":"wrong","offset":0}')).toEqual(denied);
    expect(await allowed.call('viz.paths', '{}')).toEqual(denied);
    expect(await allowed.call(overview, JSON.stringify({ of: ['filters'], viewId: edges }))).toEqual(denied);
    expect(await allowed.call(overview, '{}')).toEqual(denied);
    expect(await allowed.call(value, '[invalid')).toEqual(denied);
    expect(await allowed.call(value, new Proxy({}, { ownKeys: trapped }))).toEqual(denied);
    expect(await allowed.call(value, ' '.repeat(2049))).toEqual(denied);
    expect(trapped).not.toHaveBeenCalled();
    expect(visit).not.toHaveBeenCalled();
    expect(reader.tools().map(t => t.name)).toEqual([overview, value]);
    expect(vizAsTools(session).tools()).toHaveLength(9);
  } finally {
    vi.restoreAllMocks();
  }
});

it('refuses when the summary envelope cannot fit before reading a sample', async () => {
  const session = walkSession();
  await selectWalk(session);
  const { reader } = enrollment(session, undefined, bytes(denied));
  const visit = vi.spyOn(indexed, 'readWalkId');
  try {
    expect(await reader.call(overview, selection)).toEqual(denied);
    expect(visit).not.toHaveBeenCalled();
  } finally {
    vi.restoreAllMocks();
  }
});

it('retires authority permanently and refuses use of another registration’s handle', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const { reader, replace } = enrollment(session);
  const opening = await reader.call(value, start(a.id));
  expect((await reader.call(value, start(a.id))).read).toBe(opening.read);
  const foreign = enrollment(session).reader;
  expect(await foreign.call(value, next(opening.read, 0))).toEqual(denied);
  replace();
  expect(await reader.call(value, next(opening.read, 0))).toEqual(denied);
  expect(await reader.call(overview, selection)).toEqual(denied);
  expect(await reader.prepare(value, start(a.id))).toBeUndefined();
  expect(await foreign.call(value, start(a.id))).toMatchObject({ ok: true, commitId: a.id });
});

it('rejects invalid enrollment and quietly withholds a throwing policy', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  const options = {
    currentGrant: () => undefined, overviewMaxBytes: 16_000,
  };
  expect(() => openWalkSelectionReader(session, options)).toThrow('immutable reader grant');
  expect(() => openWalkSelectionReader(session, { ...options, overviewMaxBytes: 1 })).toThrow('byte limit');
  const throwing = enrollment(session, () => { throw new Error('private policy detail'); }).reader;
  expect(await throwing.call(value, start(a.id))).toEqual(denied);
  expect(await throwing.prepare(value, start(a.id))).toBeUndefined();
});

it('refuses a summary that loses its active commit before authorization', async () => {
  const session = walkSession();
  const a = await selectWalk(session);
  await selectWalk(session, 'strep');
  const allows = vi.fn(() => true);
  const grant = Object.freeze({ session, reader: 'summary', allows });
  let checks = 0;
  const reader = openWalkSelectionReader(session, {
    overviewMaxBytes: 16_000,
    currentGrant: () => {
      if (++checks === 3) session.seek(a.id);
      return grant;
    },
  });
  expect(await reader.call(overview, selection)).toEqual(denied);
  expect(allows).not.toHaveBeenCalled();
  expect(await reader.call(overview, selection)).toMatchObject({ activeSelections: [{ value: { commitId: a.id } }] });
});
