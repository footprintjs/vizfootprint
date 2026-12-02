import { expect, it } from 'vitest';
import { openWalkSelectionReader, vizAsTools, type OverviewReadGrant, type WalkSelectionGrant } from '../index.js';
import { edges, selectWalk, walkSession } from './fixture.coverage.helpers.js';

type CutReply = {
  pathEventsPage: { after: string; cut: string; eventsTotal: number; tailFrom: number };
  paths: { events: unknown[] };
};
type PageReply = { ok: true; cut: string; from: number; events: unknown[]; next: string | null };

it('keeps pager cuts and exact walk delivery independent on the same native session', async () => {
  const session = walkSession();
  const historical = await selectWalk(session);
  for (let index = 0; index < 39; index++) await selectWalk(session, index % 2 ? 'flu' : 'strep');
  const native = (await session.overview()).paths.events;
  expect(native).toHaveLength(40);

  const pathAuthority = Object.freeze({ session, reader: 'pager recipient', revision: '1', overviewPartSizes: true, pathEvents: true } as const);
  let pathGrant: OverviewReadGrant | undefined = pathAuthority;
  let walkGrant: WalkSelectionGrant | undefined = Object.freeze({
    session, reader: 'walk recipient', allows: ({ purpose, commitId }) => purpose === 'full' && commitId === historical.id,
  } satisfies WalkSelectionGrant);
  const pager = vizAsTools(session, { overviewMaxBytes: 16_000, readPosition: () => pathGrant, pathEventPaging: true });
  const reader = openWalkSelectionReader(session, { overviewMaxBytes: 16_000, currentGrant: () => walkGrant });
  const overview = () => pager.call('viz.whats_here', { of: ['paths'] });
  const pathPage = (after: string) => pager.call('viz.paths', { action: 'events', after, max: 20 });
  const valueTool = 'viz.selection_value';

  const cut = await overview() as unknown as CutReply;
  expect(cut).toMatchObject({ pathEventsPage: { eventsTotal: 40, tailFrom: 20 } });
  expect(cut).not.toHaveProperty('activeSelections');
  expect(cut).not.toHaveProperty('filters');
  expect(cut.paths.events).toEqual(native.slice(20));
  const token = cut.pathEventsPage.after;
  const firstPage = await pathPage(token) as unknown as PageReply;
  expect(firstPage).toMatchObject({ ok: true, cut: cut.pathEventsPage.cut, from: 0, next: null });
  expect([...firstPage.events, ...cut.paths.events]).toEqual(native);

  const opening = await reader.call(valueTool, JSON.stringify({ viewId: edges, commitId: historical.id }));
  expect(opening).toMatchObject({ ok: true, commitId: historical.id, ids: ['flu', 'cold', 'strep'] });
  const walkArgs = JSON.stringify({ read: opening.read, offset: 1 });
  const pending = await reader.prepare(valueTool, walkArgs);
  expect(pending).toBeDefined();
  expect(session.seek(historical.id).ok).toBe(true);
  expect(await pathPage(token)).toEqual(firstPage);

  pathGrant = undefined;
  expect(await pathPage(token)).toEqual({ ok: false, reason: 'PATH_EVENTS_UNAVAILABLE' });
  expect(reader.send(pending!)).toBe(true);
  const delivered = reader.receive();
  expect(JSON.parse(delivered!)).toMatchObject({ ok: true, commitId: historical.id, ids: ['cold', 'strep'] });
  expect(JSON.stringify(await reader.call(valueTool, walkArgs))).toBe(delivered);

  pathGrant = Object.freeze({ ...pathAuthority, revision: '2' });
  const refreshed = await overview() as unknown as CutReply;
  expect(refreshed.pathEventsPage.eventsTotal).toBe(41);
  const refreshedToken = refreshed.pathEventsPage.after;
  const refreshedPage = await pathPage(refreshedToken);
  expect(refreshedPage).toMatchObject({ ok: true, cut: refreshed.pathEventsPage.cut });
  const retiring = await reader.prepare(valueTool, walkArgs);
  expect(retiring).toBeDefined();
  walkGrant = undefined;
  expect(reader.send(retiring!)).toBe(false);
  expect(reader.receive()).toBeUndefined();
  expect(await pathPage(refreshedToken)).toEqual(refreshedPage);
});
