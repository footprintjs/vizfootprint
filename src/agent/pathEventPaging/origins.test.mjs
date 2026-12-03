import { afterEach, expect, it, vi } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { detachEvent } from '../../branches/switchEvent.js';
import { capturePathEventOverview } from '../../session/pathEventOverview.js';
import { pathMoveInProgress } from '../../session/orderedHistory/pathOrigin/state.js';
import { allow, fresh, other, pointer, recover } from '../../session/orderedHistory/pathOrigin/public.fixture.mjs';
import { journalMoved, nativeCounters, overview, page, readAll, refused } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

function rawPort(session) {
  const grant = Object.freeze({ session, reader: 'raw', revision: '1', overviewPartSizes: true, pathEvents: true });
  return vizAsTools(session, { pathEventPaging: true, overviewMaxBytes: 16000, readPosition: () => grant });
}

function enrichedPort(history) {
  const grant = Object.freeze({ ...allow(history), overviewPartSizes: true });
  return vizAsTools(history.session, { pathEventOrigins: true, overviewMaxBytes: 16000, readPosition: () => grant });
}

async function seed() {
  const result = await fresh();
  for (let i = 1; i < 52; i++) expect((await other(result.session, i % 2 ? 'B' : 'A')).ok).toBe(true);
  return result;
}

it.each([
  { order: 'ref first', refsAdded: 1, actsAdded: 0 },
  { order: 'row first', refsAdded: 0, actsAdded: 1 },
])('guards new paging cuts during the $order half-write and later incomplete-mode passthrough', async ({
  order, refsAdded, actsAdded,
}) => {
  const { session, history } = await seed();
  const raw = rawPort(session);
  const enriched = enrichedPort(history);
  const trusted = pointer(history);
  const checkpoint = await history.checkpoint();
  const held = await overview(raw);
  const heldState = (await readAll(raw, held)).events;
  const expectedPage = await page(raw, held.pathEventsPage.after);
  const count = nativeCounters();
  const failure = new Error('stop the fixture between native appends');
  const orderedLength = history.length;
  const cursor = session.cursor();

  function readWithinMove() {
    count.reset();
    const next = overview(raw);
    const initialWork = count.snapshot();
    return { next, initialWork, earlier: page(raw, held.pathEventsPage.after) };
  }

  let pending;
  function interrupt() {
    pending = readWithinMove();
    throw failure;
  }
  const firstFault = order === 'ref first'
    ? vi.spyOn(crypto, 'randomUUID').mockImplementationOnce(interrupt)
    : vi.spyOn(session.refs, detachEvent).mockImplementationOnce(interrupt);
  try {
    const act = order === 'ref first' ? () => session.switchPath('main', 'agent') : () => session.seek(cursor, 'user');
    expect(act).toThrow(failure);
  } finally {
    firstFault.mockRestore();
  }
  expect(session.cursor()).toBe(cursor);
  expect(history.length).toBe(orderedLength + actsAdded);
  const afterFailure = await overview(raw);
  const afterFailureRows = await readAll(raw, afterFailure);
  expect(afterFailureRows.events).toStrictEqual((await session.overview()).paths.events);
  expect(afterFailure.pathEventsPage.eventsTotal).toBe(heldState.length + refsAdded);
  if (refsAdded) expect(afterFailureRows.events.at(-1)).toMatchObject({ type: 'switch', to: 'main' });
  expect(afterFailureRows.events.every(row => !Object.hasOwn(row, 'origin'))).toBe(true);
  expect(await overview(enriched)).toStrictEqual(refused);
  await expect(history.checkpoint()).rejects.toThrow(/incomplete/);

  // In incomplete mode the native move can still land its ordinary writes without pairing.
  const passthrough = [];
  const detach = session.refs[detachEvent];
  const duringPassthrough = vi.spyOn(session.refs, detachEvent).mockImplementation(function (id) {
    passthrough.push(readWithinMove());
    if (passthrough.length === 1) {
      expect(session.seek(cursor, 'agent').ok).toBe(true);
      passthrough.push(readWithinMove());
    }
    return detach.call(this, id);
  });
  try {
    expect(session.seek(cursor, 'user').ok).toBe(true);
  } finally {
    duringPassthrough.mockRestore();
  }
  const afterLater = await overview(raw);
  expect(afterLater.pathEventsPage.eventsTotal).toBe(heldState.length + refsAdded + 2);
  expect(history.length).toBe(orderedLength + actsAdded + 2);
  const afterLaterRows = (await readAll(raw, afterLater)).events;
  expect(afterLaterRows).toStrictEqual((await session.overview()).paths.events);
  expect(afterLaterRows.slice(-2)).toMatchObject([
    { type: 'switch', to: null, at: cursor }, { type: 'switch', to: null, at: cursor },
  ]);
  expect(await overview(enriched)).toStrictEqual(refused);
  await expect(history.checkpoint()).rejects.toThrow(/incomplete/);

  const recovered = await recover(checkpoint, trusted);
  expect((await overview(enrichedPort(recovered))).ok).toBe(true);
  const recoveredRaw = rawPort(recovered.session);
  expect((await readAll(recoveredRaw, await overview(recoveredRaw))).events).toEqual(heldState);

  const outcomes = await Promise.all([pending, ...passthrough].map(async probe => ({
    reply: await probe.next, work: probe.initialWork, heldPage: await probe.earlier,
  })));
  console.log(JSON.stringify({ order, newCuts: outcomes.map(value => value.reply.ok),
    nativePreflights: outcomes.map(value => value.work.lengths),
    heldRepliesExact: outcomes.map(value => JSON.stringify(value.heldPage) === JSON.stringify(expectedPage)),
    refsAdded, actsAdded }));
  for (const outcome of outcomes) {
    expect(outcome.reply).toStrictEqual(journalMoved);
    expect(outcome.work).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });
    expect(outcome.heldPage).toStrictEqual(expectedPage);
  }
});

it('keeps same-tip actor evidence separate from raw paging, including an automatic switch and cold restore', async () => {
  const { session, history } = await seed();
  expect(session.newPathAt('s40', 'alternate').ok).toBe(true);
  expect(session.switchPath('main', 'agent').ok).toBe(true);
  expect(session.switchPath('main', 'user').ok).toBe(true);
  expect(session.seek('s44', 'user').ok).toBe(true);
  expect(session.discardFromHere({ at: 's45', as: 'user' }).ok).toBe(true);

  async function verify(current) {
    const raw = rawPort(current.session);
    const { events } = await readAll(raw, await overview(raw));
    const enriched = (await overview(enrichedPort(current))).paths.events;
    const originOnly = Object.freeze({ ...allow(current), overviewPartSizes: true });
    const rawOnly = Object.freeze({ session: current.session, reader: 'raw', revision: '1',
      overviewPartSizes: true, pathEvents: true });
    expect(await overview(vizAsTools(current.session, {
      pathEventPaging: true, overviewMaxBytes: 16000, readPosition: () => originOnly,
    }))).toStrictEqual(refused);
    const withoutOrigins = await overview(vizAsTools(current.session, {
      pathEventOrigins: true, overviewMaxBytes: 16000, readPosition: () => rawOnly,
    }));
    expect(withoutOrigins.ok).toBe(true);
    expect(withoutOrigins.paths.events).toStrictEqual(events);
    expect(withoutOrigins).not.toHaveProperty('pathEventsPage');
    const sameTip = enriched.filter(row => row.type === 'switch' && row.to === 'main' && row.at === 's52');
    expect(sameTip.map(row => row.origin.by)).toEqual(['agent', 'user']);
    expect(new Set(sameTip.map(row => row.origin.actId)).size).toBe(2);
    expect(enriched.at(-1)).toMatchObject({ type: 'switch', to: 'main', at: 's45' });
    expect(enriched.at(-1)).not.toHaveProperty('origin');
    expect(events).toStrictEqual(enriched.map(({ origin, ...rawRow }) => rawRow));
    expect(events).toStrictEqual((await current.session.overview()).paths.events);
    const client = [...enriched];
    events.forEach((row, index) => { client[index] = row; });
    expect(client).toStrictEqual(events);
  }
  await verify(history);
  await verify(await recover(await history.checkpoint(), pointer(history)));
});

it('checks move availability again at the synchronous native capture boundary', async () => {
  const { session } = await seed();
  const counts = nativeCounters();
  let readAtCapture;
  let completeBuild;
  const build = readPaths => {
    readAtCapture = readPaths;
    return new Promise(resolve => { completeBuild = resolve; });
  };
  const pending = capturePathEventOverview(() => session.refs, () => session.paths(), build, true,
    () => true, () => !pathMoveInProgress(session));
  expect(counts.snapshot().lengths).toBe(0);

  let metadata;
  const detach = session.refs[detachEvent];
  const compareAtCapture = vi.spyOn(session.refs, detachEvent).mockImplementationOnce(function (id) {
    metadata = readAtCapture();
    return detach.call(this, id);
  });
  try {
    expect(session.seek(session.cursor(), 'user').ok).toBe(true);
  } finally {
    compareAtCapture.mockRestore();
    completeBuild({ paths: metadata });
  }
  const result = await pending;
  console.log(JSON.stringify({ captureDuringMove: result !== undefined, countReads: counts.snapshot().lengths }));
  expect(result).toBeUndefined();
  expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });
});
