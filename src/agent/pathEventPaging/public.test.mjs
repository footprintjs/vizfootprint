import { createHash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { vizAsTools, applySurfaceDelta } from 'vizfootprint/agent';
import { bytes, fixture, nativeCounters, overview, page, readAll, refused, unavailable } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

it('reconstructs exactly 500 native events and preserves an actual outstanding ordered page', async () => {
  const { session, ids, port, select, ordered } = await fixture(500);
  const counters = nativeCounters();
  const native = (await session.overview()).paths.events;
  expect(counters.snapshot()).toEqual({ copies: 1, copiedRows: 500, visits: 0, lengths: 0 });
  expect(native).toHaveLength(500);
  expect(native[0].type).toBe('create');
  expect(native.slice(1).every(row => row.type === 'advance')).toBe(true);
  counters.reset();
  expect(ordered.acts.qualify()).toBe('pending');
  expect(ordered.acts.qualify()).toBe('ready');
  const id = ordered.acts.issue();
  const originalPage = ordered.acts.page(id);
  expect(JSON.parse(originalPage).acts).toHaveLength(20);
  const pending = ordered.state();

  const reply = await overview(port);
  expect(reply.pathEventsPage).toMatchObject({ eventsTotal: 500, tailFrom: 480 });
  expect(reply.paths.events).toStrictEqual(native.slice(-20));
  const initialWork = counters.snapshot();
  expect(bytes(reply)).toBeLessThanOrEqual(16000);
  expect(reply.basis.readPosition).toBeUndefined();
  expect(applySurfaceDelta(undefined, reply, { budgetedOverview: true }).ok).toBe(false);
  const first = await page(port, reply.pathEventsPage.after);
  await select('A');
  session.seek(ids[18]);
  expect(await page(port, reply.pathEventsPage.after)).toStrictEqual(first);

  counters.reset();
  const all = await readAll(port, reply);
  expect(all.events).toStrictEqual(native);
  expect(all.pages).toHaveLength(24);
  expect(counters.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 480, lengths: 0 });
  expect(ordered.state()).toStrictEqual(pending);
  expect(ordered.acts.page(id)).toBe(originalPage);
  const fresh = await overview(port);
  expect(fresh.pathEventsPage.eventsTotal).toBe(502);
  const normalized = JSON.stringify([reply, ...all.pages], (key, value) =>
    ['after', 'cut', 'next'].includes(key) && typeof value === 'string'
      ? '00000000-0000-4000-8000-000000000000' : value);
  const wireDigest = createHash('sha256').update(normalized).digest('hex');
  console.log(JSON.stringify({ fixture: 500, initialWork, pageVisits: 480, wireDigest,
    overviewBytes: bytes(reply), maxPageBytes: Math.max(...all.pages.map(bytes)), pages: all.pages.length }));
  expect(initialWork).toEqual({ copies: 0, copiedRows: 0, visits: 20, lengths: 2 });
});

it('interleaves two actual planned tails and keeps their paging boundaries and retry bytes', async () => {
  const { session, portFor, select } = await fixture(40, 16000,
    Object.fromEntries(Array.from({ length: 24 }, (_, i) => ['measure_column_' + i, i])));
  const native = (await session.overview()).paths.events;
  const broad = { of: ['paths', 'views', 'columns', 'links', 'time', 'sources', 'effectiveEncodings', 'layouts'] };
  const survey = await overview(portFor(16000), broad);
  const projectedFive = { ...survey, paths: { ...survey.paths, events: native.slice(-5) },
    pathEventsPage: { ...survey.pathEventsPage, tailFrom: 35 } };
  const cap = bytes(projectedFive);
  const port = portFor(cap);
  const left = await overview(port);
  const right = await overview(port, broad);
  expect(left.pathEventsPage.tailFrom).toBe(20);
  expect(right.pathEventsPage.tailFrom).toBe(35);
  expect(left.pathEventsPage.cut).not.toBe(right.pathEventsPage.cut);
  expect(bytes(left)).toBeLessThanOrEqual(cap);
  expect(bytes(right)).toBeLessThanOrEqual(cap);
  const [a, b] = await Promise.all([page(port, left.pathEventsPage.after), page(port, right.pathEventsPage.after)]);
  expect(a.events).toStrictEqual(native.slice(0, 20));
  expect(b.events).toStrictEqual(a.events);
  expect(a.next).toBeNull();
  expect(b.next).not.toBeNull();
  await select('A');
  expect(JSON.stringify(await page(port, right.pathEventsPage.after))).toBe(JSON.stringify(b));
  expect(JSON.stringify(await page(port, left.pathEventsPage.after))).toBe(JSON.stringify(a));
  const rest = await page(port, b.next);
  expect(rest.from).toBe(20);
  expect(rest.next).toBeNull();
  expect([...a.events, ...left.paths.events]).toStrictEqual(native);
  expect([...b.events, ...rest.events, ...right.paths.events]).toStrictEqual(native);
  console.log(JSON.stringify({ fixture: 40, cap, leftTail: left.paths.events.length, rightTail: right.paths.events.length,
    leftBytes: bytes(left), rightBytes: bytes(right), firstPageBytes: bytes(a), secondPrefixPageBytes: bytes(rest) }));
});

it('retires a live reference on grant replacement, eviction, disposal and foreign registration', async () => {
  const f = await fixture(30);
  const { port, portFor, current } = f;
  const first = await overview(port);
  const token = first.pathEventsPage.after;
  expect((await page(port, token, 1)).events).toHaveLength(1);
  expect(await page(portFor(16000), token)).toStrictEqual(unavailable);
  const counters = nativeCounters();
  const original = current();
  f.grant(Object.freeze({ ...original }));
  expect(await page(port, token)).toStrictEqual(unavailable);
  f.grant(original);
  expect(await page(port, token)).toStrictEqual(unavailable);
  expect(counters.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });
  const next = await overview(port);
  for (let i = 0; i < 4; i++) await overview(port);
  expect(await page(port, next.pathEventsPage.after)).toStrictEqual(unavailable);
  const last = await overview(port);
  port.pathEventPaging.dispose();
  expect(await page(port, last.pathEventsPage.after)).toStrictEqual(unavailable);
  expect(await overview(port)).toStrictEqual(refused);
});

it('leaves opt-out descriptors and path actions unchanged', async () => {
  const { session, port } = await fixture(2);
  const ordinary = vizAsTools(session);
  expect(ordinary.tools()).toHaveLength(9);
  expect(port.tools().filter(tool => tool.name !== 'viz.paths'))
    .toStrictEqual(ordinary.tools().filter(tool => tool.name !== 'viz.paths'));
  expect(ordinary.tools().find(tool => tool.name === 'viz.paths').inputSchema.properties.action.enum.includes('events'))
    .toBe(false);
  expect(port.tools().find(tool => tool.name === 'viz.paths').inputSchema.properties.action.enum.includes('events'))
    .toBe(true);
  const args = { action: 'list' };
  expect(await port.call('viz.paths', args)).toStrictEqual(await ordinary.call('viz.paths', args));
  expect((await ordinary.call('viz.whats_here', { of: ['paths'] })).paths.events)
    .toStrictEqual((await session.overview()).paths.events);
  const output = await overview(port);
  expect(output.pathEventsPage.after).toBeNull();
  expect(output.paths.events).toHaveLength(2);
  expect(await page(port, '00000000-0000-4000-8000-000000000000')).toStrictEqual(unavailable);
});
