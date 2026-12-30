import { MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { afterEach, expect, it, vi } from 'vitest';
import { vizAgentTools } from 'vizfootprint/agent';
import { BranchRefs } from 'vizfootprint/branches';
import { hydrateNavigation } from '../../session/orderedHistory/recording.js';
import { fixture, nativeCounters, notHeld, overview, page, readAll, refused, staleCut, unavailable } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

it('uses exact native shape for all seven kinds and replaces an enriched row in full', async () => {
  const { session, ids, port } = await fixture(26);
  expect(session.discardFromHere({ at: ids[14], as: 'user' }).ok).toBe(true);
  expect(session.newPathAt(ids[14], 'alternate').ok).toBe(true);
  expect(session.switchPath('main', 'user').ok).toBe(true);
  expect(session.archivePath('alternate', { as: 'user' }).ok).toBe(true);
  expect(session.restorePath('alternate', { as: 'user' }).ok).toBe(true);
  expect(session.renamePath('alternate', 'renamed', 'user').ok).toBe(true);
  session.seek(ids[10]);
  const native = (await session.overview()).paths.events;
  const { events } = await readAll(port, await overview(port));
  expect(events).toStrictEqual(native);
  expect([...new Set(events.map(row => row.type))].sort()).toEqual([
    'advance', 'archive', 'create', 'discard', 'rename', 'restore', 'switch',
  ]);
  const sameTip = events.findIndex(row => row.type === 'switch' && row.at === ids[14]);
  expect(sameTip).toBeGreaterThan(-1);
  expect(events.some(row => row.type === 'switch' && row.to === null && row.at === ids[10])).toBe(true);
  expect(events.find(row => row.type === 'rename')).not.toHaveProperty('at');
  expect(events.filter(row => ['archive', 'restore', 'discard'].includes(row.type)).map(row => row.by))
    .toEqual(['user', 'user', 'user', 'user']);
  const previouslyProjected = [...native];
  previouslyProjected[sameTip] = { ...native[sameTip], origin: { by: 'user', actId: 'prior-enriched-act' } };
  events.forEach((row, index) => { previouslyProjected[index] = row; });
  expect(previouslyProjected).toStrictEqual(native);
  expect(previouslyProjected[sameTip]).not.toHaveProperty('origin');
});

it('refuses an overview when the grant is withdrawn during its awaited build', async () => {
  const f = await fixture(35);
  const { after } = (await overview(f.port)).pathEventsPage;
  const grant = f.current();
  const counts = nativeCounters();
  const inFlight = overview(f.port);
  f.grant(undefined);
  expect(await inFlight).toStrictEqual(refused);
  expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });
  f.grant(grant);
  // the grant stands again, so the refusal says why: the withdrawal dropped the continuation
  expect(await page(f.port, after)).toStrictEqual(notHeld);
});

it('uses the original recipient and grant at an actual host enqueue', async () => {
  const f = await fixture(32);
  expect(f.ordered.acts.qualify()).toBe('ready');
  const pendingId = f.ordered.acts.issue();
  const pendingPage = f.ordered.acts.page(pendingId);
  const history = f.ordered.state();
  const grant = f.current();
  let { after } = (await overview(f.port)).pathEventsPage;
  const channels = [new MessageChannel(), new MessageChannel()];
  let currentRecipient = channels[0];
  async function prepare() {
    const recipient = currentRecipient;
    const permission = f.current();
    const reply = await page(f.port, after);
    expect(reply.ok).toBe(true);
    const body = JSON.stringify(reply);
    return {
      body,
      enqueue() {
        if (recipient !== currentRecipient || permission !== f.current()) return false;
        recipient.port1.postMessage(body);
        return true;
      },
    };
  }
  try {
    const replacedRecipient = await prepare();
    currentRecipient = channels[1];
    expect(replacedRecipient.enqueue()).toBe(false);
    expect(receiveMessageOnPort(channels[0].port2)).toBeUndefined();
    expect(receiveMessageOnPort(channels[1].port2)).toBeUndefined();
    const withdrawn = await prepare();
    f.grant(undefined);
    expect(withdrawn.enqueue()).toBe(false);
    expect(receiveMessageOnPort(channels[1].port2)).toBeUndefined();
    const old = after;
    f.grant(Object.freeze({ ...grant, revision: '2' }));
    expect(await page(f.port, old)).toStrictEqual(notHeld);
    after = (await overview(f.port)).pathEventsPage.after;
    const replacedGrant = await prepare();
    f.grant(Object.freeze({ ...f.current() }));
    expect(replacedGrant.enqueue()).toBe(false);
    expect(receiveMessageOnPort(channels[1].port2)).toBeUndefined();
    expect(await page(f.port, after)).toStrictEqual(notHeld);
    after = (await overview(f.port)).pathEventsPage.after;
    const sentFirst = await prepare();
    expect(sentFirst.enqueue()).toBe(true);
    f.grant(undefined);
    expect(receiveMessageOnPort(channels[1].port2)?.message).toBe(sentFirst.body);
    expect(receiveMessageOnPort(channels[1].port2)).toBeUndefined();
    expect(await page(f.port, after)).toStrictEqual(unavailable);
    expect(f.ordered.state()).toStrictEqual(history);
    expect(f.ordered.acts.page(pendingId)).toBe(pendingPage);
    console.log(JSON.stringify({ actualEnqueue: [0, 0, 0, 1], pendingOrderedPageUnchanged: true }));
  } finally {
    for (const channel of channels) {
      channel.port1.close();
      channel.port2.close();
    }
  }
});

it('guards the tools of an assistant until there is a host enqueue bridge and supports an empty native cut in process', async () => {
  const f = await fixture(0);
  expect(() => vizAgentTools(f.session, { pathEventPaging: true, overviewMaxBytes: 16000, readPosition: f.current }))
    .toThrow('host-authorized delivery port');
  const reply = await overview(f.port);
  expect(reply.pathEventsPage).toMatchObject({ eventsTotal: 0, tailFrom: 0, after: null });
  expect(reply.paths.events).toEqual([]);
});

it('retires a cut after same-session native journal replacement with the same head and length', async () => {
  const { session, port, ids } = await fixture(27);
  const reply = await overview(port);
  const replacement = new BranchRefs();
  for (const record of session.log.records) replacement.noteCommit(record);
  expect(replacement.events()).toHaveLength(27);
  session[hydrateNavigation](replacement, ids.at(-1), ids.at(-1), 0);
  expect(await page(port, reply.pathEventsPage.after)).toStrictEqual(staleCut);
  const fresh = await overview(port); // what the refusal says to do
  expect(fresh.pathEventsPage.eventsTotal).toBe(reply.pathEventsPage.eventsTotal);
  expect(fresh.pathEventsPage.cut).not.toBe(reply.pathEventsPage.cut);
  expect((await readAll(port, fresh)).events).toEqual(replacement.events());
});

it('serves a standalone full request and keeps a since position out of paging state', async () => {
  const { port } = await fixture(25);
  const snapshot = await port.call('viz.whats_here');
  expect(snapshot).toMatchObject({ ok: true, overviewCoverage: 'partial' });
  expect(snapshot.paths.events).toHaveLength(20);
  const retry = await port.call('viz.whats_here', { since: snapshot.pathEventsPage.cut });
  expect(retry.since).toMatchObject({ served: 'partial', reason: 'not-held' });
  expect(retry.basis.readPosition).toBeUndefined();
  expect(retry.pathEventsPage.cut).not.toBe(snapshot.pathEventsPage.cut);
});

it.each([
  { projection: 'with a prefix', request: { of: ['paths'] } },
  { projection: 'without paths', request: { of: ['time'] } },
])('refuses a pending overview $projection when the final grant callback disposes the port', async ({ request }) => {
  const f = await fixture(32);
  const grant = f.current();
  let grantReads = 0;
  let disposeAt = Infinity;
  const port = f.portFor(16000, () => {
    if (++grantReads === disposeAt) port.pathEventPaging.dispose();
    return grant;
  });

  const live = await overview(port, request);
  expect(live.ok).toBe(true);
  const previous = live.pathEventsPage?.after;
  if (previous) expect((await page(port, previous)).ok).toBe(true);

  // Schedule disposal on the same grant lookup as the live overview's final authorization.
  disposeAt = (previous ? 5 : 3);
  grantReads = 0;
  const pending = overview(port, request);
  expect(grantReads).toBeLessThan(disposeAt);
  const result = await pending;
  expect(grantReads).toBe(disposeAt);
  expect(result).toStrictEqual(refused);
  if (previous) expect(await page(port, previous)).toStrictEqual(unavailable);
  expect(await overview(port, request)).toStrictEqual(refused);
});
