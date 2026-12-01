import { afterEach, expect, it, vi } from 'vitest';
import { vizAsTools } from 'vizfootprint/agent';
import { BranchRefs } from 'vizfootprint/branches';
import { pathEventAt } from '../../branches/pathEventAccess.js';
import { pathEventOverview } from '../../session/pathEventOverview.js';
import { hydrateNavigation } from '../../session/orderedHistory/recording.js';
import { bytes, fixture, nativeCounters, overview, page, refused, unavailable } from './public.coverage.helpers.mjs';

afterEach(() => vi.restoreAllMocks());

it('refuses invalid enrollment and withholds a reference when the full overview envelope cannot fit', async () => {
  const f = await fixture(32);
  expect(() => vizAsTools(f.session, { pathEventPaging: true })).toThrow(/requires a budgeted native overview/);
  expect(() => f.portFor(bytes(refused) - 1)).toThrow(RangeError);
  const count = nativeCounters();
  expect(await overview(f.portFor(bytes(refused)))).toStrictEqual(refused);
  expect(count.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 2 });
  expect((await overview(f.port)).pathEventsPage.after).not.toBeNull();
});

it('revokes held cuts when a grant return is malformed or its callback throws', async () => {
  const f = await fixture(32);
  const initial = f.current();
  let throws = false;
  const port = f.portFor(16000, () => {
    if (throws) throw new Error('host lookup unavailable');
    return f.current();
  });

  const first = await overview(port);
  const count = nativeCounters();
  f.grant(Object.freeze({ ...initial, revision: '' }));
  expect(await overview(port)).toStrictEqual(refused);
  expect(await page(port, first.pathEventsPage.after)).toStrictEqual(unavailable);
  expect(count.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });

  f.grant(Object.freeze({ ...initial, revision: '2' }));
  const second = await overview(port);
  count.reset();
  throws = true;
  expect(await overview(port)).toStrictEqual(refused);
  expect(await page(port, second.pathEventsPage.after)).toStrictEqual(unavailable);
  expect(count.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 0 });
  throws = false;
  f.grant(Object.freeze({ ...initial, revision: '3' }));
  expect(await page(port, second.pathEventsPage.after)).toStrictEqual(unavailable);
  expect((await overview(port)).pathEventsPage.cut).not.toBe(second.pathEventsPage.cut);
});

it('discloses selection actors only with the port option and current field grant', async () => {
  const f = await fixture(2);
  const optIn = vizAsTools(f.session, {
    pathEventPaging: true, overviewMaxBytes: 16000, selectionActors: true, readPosition: f.current,
  });
  const request = { of: ['activeSelections'] };
  expect((await overview(optIn, request)).activeSelections[0]).not.toHaveProperty('requestedBy');
  f.grant(Object.freeze({ ...f.current(), selectionActors: true }));
  expect((await overview(optIn, request)).activeSelections[0]).toMatchObject({
    requestedBy: 'user', computedBy: 'user',
  });
  expect((await overview(f.port, request)).activeSelections[0]).not.toHaveProperty('requestedBy');
});

it('withholds a captured prefix if the host replaces the journal before projection', async () => {
  const f = await fixture(32);
  const replacement = new BranchRefs();
  for (const record of f.session.log.records) replacement.noteCommit(record);
  const counts = nativeCounters();
  let swapped = false;
  const port = f.portFor(16000, () => {
    if (!swapped && counts.snapshot().lengths === 2) {
      swapped = true;
      f.session[hydrateNavigation](replacement, f.ids.at(-1), f.ids.at(-1), 0);
    }
    return f.current();
  });
  expect(await overview(port)).toStrictEqual(refused);
  expect(swapped).toBe(true);
  expect(counts.snapshot()).toEqual({ copies: 0, copiedRows: 0, visits: 0, lengths: 2 });
  expect((await overview(port)).pathEventsPage.eventsTotal).toBe(32);
});

it('contains a native row fault without consuming the held page', async () => {
  const f = await fixture(32);
  const ref = (await overview(f.port)).pathEventsPage;
  const previous = await page(f.port, ref.after);
  const row = vi.spyOn(BranchRefs.prototype, pathEventAt);
  const fail = () => { throw new Error('native row unavailable'); };
  row.mockImplementationOnce(fail);
  expect(await overview(f.port)).toStrictEqual(refused);
  row.mockImplementationOnce(fail);
  expect(await page(f.port, ref.after)).toStrictEqual(unavailable);
  expect(await page(f.port, ref.after)).toStrictEqual(previous);
});

it.each([2, 3])('withholds a prepared page when the grant disappears at lookup %i', async revokeAt => {
  const f = await fixture(55);
  let reads = 0;
  let revoking = false;
  const port = f.portFor(16000, () => {
    if (revoking && ++reads === revokeAt) f.grant(undefined);
    return f.current();
  });
  const ref = (await overview(port)).pathEventsPage;
  expect((await page(port, ref.after)).next).not.toBeNull();
  revoking = true;
  expect(await page(port, ref.after)).toStrictEqual(unavailable);
  expect(reads).toBe(revokeAt);
  expect(await page(port, ref.after)).toStrictEqual(unavailable);
});

it('rejects out-of-cut indices before the native journal can read a future row', async () => {
  const f = await fixture(2);
  const { prefix } = await f.session[pathEventOverview](false, true, () => true);
  const heldLast = prefix.at(1);
  await f.select('A');
  const count = nativeCounters();
  expect(() => prefix.at(-1)).toThrow(RangeError);
  expect(() => prefix.at(2)).toThrow(RangeError);
  expect(count.snapshot().visits).toBe(0);
  expect(prefix.at(1)).toBe(heldLast);
});
