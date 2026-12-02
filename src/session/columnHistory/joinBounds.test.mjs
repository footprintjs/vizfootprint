import { expect, it } from 'vitest';
import { LAYER_MARKER, layerAddress } from '../../def/layerAddress.js';
import { digest } from '../orderedHistory/journal.js';
import { extension, identity, source, unavailable } from './joinCase.fixture.mjs';
import { openJoinHistory, reopenJoinHistory } from './join.js';
import { host, native } from './joinHost.fixture.mjs';
import { joinProfile } from './joinProfile.js';
import { MAX_HISTORY } from './profile.js';

it('recognizes the canonical single-layer address and refuses a reserved marker in either ID', () => {
  const definition = extension().definition;
  delete definition.defaultTable;
  definition.analyses.byCase.id = 'byCase';
  expect(joinProfile(definition).addition.layerView).toBe(layerAddress('scores', 'observations'));

  const badLayer = extension().definition;
  badLayer.encodings[1].layers[0].layerId += LAYER_MARKER;
  expect(() => joinProfile(badLayer)).toThrow('column history proof unavailable');

  const badView = extension().definition;
  const reserved = 'scores' + LAYER_MARKER;
  badView.actors[reserved] = badView.actors.scores;
  delete badView.actors.scores;
  badView.encodings[1].viewId = reserved;
  expect(() => joinProfile(badView)).toThrow('column history proof unavailable');
});

it('refuses work outside the selected profile and native journal limit', async () => {
  const app = host();
  const owner = openJoinHistory(source(), identity, app.options);
  expect(await owner.analyze()).toEqual(unavailable);
  expect(await owner.brush('score', [3, 6])).toEqual(unavailable);
  expect(await owner.rows('unknown')).toEqual(unavailable);
  expect((await owner.select('category', 'A')).ok).toBe(true);

  for (let i = 1; i < MAX_HISTORY; i++) expect((await owner.seek('s1')).ok).toBe(true);
  const before = await owner.checkpoint();
  expect(native(before).entries).toHaveLength(MAX_HISTORY);
  expect(await owner.seek('s1')).toEqual(unavailable);
  expect(await owner.bookmark('out of room')).toEqual(unavailable);
  expect(await owner.select('category', 'B')).toEqual(unavailable);
  expect(await owner.checkpoint()).toEqual(before);
});

it('retains the native safe-next-allocation limit when reopening a source', async () => {
  const app = host();
  const owner = openJoinHistory(source(), identity, app.options);
  expect((await owner.select('category', 'A')).ok).toBe(true);
  const capsule = JSON.parse((await owner.checkpoint()).body);
  capsule.commitFloor = Number.MAX_SAFE_INTEGER - 1;
  const nativeSaved = JSON.parse(capsule.original.body);
  nativeSaved.bookmarkCounter = Number.MAX_SAFE_INTEGER - 1;
  const nativeBody = JSON.stringify(nativeSaved);
  capsule.original = { body: nativeBody, sha256: await digest(nativeBody) };
  const body = JSON.stringify(capsule);
  const reopened = await reopenJoinHistory(source(), identity, app.options, { body, sha256: await digest(body) });
  expect((await reopened.rows('cases')).rowIds).toEqual(['case-a', 'case-b']);
  expect(await reopened.select('category', 'B')).toEqual(unavailable);
  expect(await reopened.bookmark('out of ids')).toEqual(unavailable);
  expect(native(await reopened.checkpoint()).entries).toEqual(nativeSaved.entries);
});

it('distinguishes a drained cut from stale ownership and an unreconciled original inbox', async () => {
  const app = host();
  const owner = openJoinHistory(source(), identity, app.options);
  expect((await owner.select('category', 'A')).ok).toBe(true);
  await app.save(owner);
  expect(await owner.qualify()).toBe('ready');
  const id = await owner.issue();
  const body = await owner.page(id);
  app.apply(id, body);
  expect(await owner.accept(id)).toBe('accepted');
  const data = app.snapshot();
  const key = Object.keys(data.keys)[0];
  const cut = { key, ...app.position() };
  expect(app.options.cutStamp(cut)).toBeDefined();
  expect(app.options.cutStamp({ ...cut, position: 0 })).toBeUndefined();
  expect(app.options.hasApplied({ key: 'another reader' })).toBe(false);

  const unmatched = structuredClone(data);
  unmatched.inbox[JSON.stringify([key, 'late delivery'])] = data.inbox[JSON.stringify([key, id])];
  expect(host(unmatched).options.cutStamp(cut)).toBeUndefined();

  const fresh = app.cold();
  expect(fresh.options.cutStamp(cut)).toBeDefined();
  expect(app.options.cutStamp(cut)).toBeUndefined();
  const before = app.snapshot();
  expect(() => app.options.store.transaction(key, tx => tx.read())).toThrow('stale holder');
  expect(app.options.hasApplied({ key })).toBe(false);
  expect(app.snapshot()).toEqual(before);
});
