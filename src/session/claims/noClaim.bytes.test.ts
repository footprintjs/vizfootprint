/**
 * BYTE-IDENTITY: a record with no claim keeps its bytes, and so does every
 * reply about it. The fixture beside this file was written by THIS scenario
 * run against release 3.1.0 (`43f6d6c`), before claims existed; the test
 * replays it now and compares the JSON character for character. Only clock
 * readings are masked (ISO times and commit `ts`), never a shape.
 *
 * THE FIXTURE IS PINNED by its sha256 below, so it cannot be rewritten
 * silently: `VZF_WRITE_BYTES=1` writes what the head serves, and on any head
 * but 3.1.0 that is no longer 3.1.0's bytes, so the pin fails until someone
 * changes it on purpose (and then the fixture no longer proves 3.1.0's bytes).
 * Re-generate only against 3.1.0: VZF_WRITE_BYTES=1 npx vitest run src/session/claims/noClaim.bytes.test.ts
 *
 * AFTER 3.1.0, MAIN GAINED `reaches` (`fa7bd8e`, #124): every row of
 * `activeSelections` in the overview and in `viz.whats_here` may now list the
 * charts its links reach (`reaches`, and `released` on a cleared selection).
 * This scenario's selections reach charts, so main itself no longer serves
 * 3.1.0's bytes there. Two comparisons say exactly what still holds:
 *   1. with those two keys taken off the `activeSelections` rows, and nothing
 *      else, the replies equal 3.1.0's fixture — where main still equals
 *      3.1.0, so does this branch;
 *   2. the replies, whole, equal what main `fa7bd8e` served for this same
 *      scenario (its sha256, written by this scenario run in a clone at
 *      `fa7bd8e`) — this branch adds nothing to a record without a claim.
 *
 * LATER STILL, MAIN GAINED `rowCount` on a `views` row (the rows a chart
 * keeps under the filters that reach it, `../rowCount.ts`). This scenario's
 * pick filters three charts, so both comparisons take that one key off the
 * `views` rows first, and nothing else. The keys the overview gained after
 * that are taken off the same way (`../overviewAdditions.coverage.helpers.ts`).
 *
 * Historical comparisons put back the 3.x revision for the same definition
 * and the 3.x offer stamp for the same cursor. The original fixture is retained.
 *
 * LATER, A NOTE'S COMMIT NAMED ITS OWNER (`../README.md`, "A note's commit
 * names its owner"): `actorMeta.actor` on a `prose:note:*` commit is the actor
 * that started the note, where it was always `'user'`. This scenario's agent
 * proposes on a note it starts (`note:n3`), so both comparisons put back
 * `'user'` on note commits first, and nothing else; the person's note keeps
 * its bytes untouched.
 */
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { buildDashboard } from '../../def/index.js';
import { vizAsTools } from '../../agent/vizAsTools.js';
import { makeDashboardDef } from '../dashboard.fixture.js';
import { withNames3x } from '../../def/revision.coverage.helpers.js';
import { withoutOverviewAdditions } from '../overviewAdditions.coverage.helpers.js';
import type { Cause } from '../../cause/index.js';

const FIXTURE = new URL('./noClaim.bytes.test.json', import.meta.url);
/** 3.1.0's bytes, written by this scenario at `43f6d6c` (checked again there before this pin was set). */
const FIXTURE_SHA256 = 'd8285741d3d2f78d53a9e8521feaf2914d4304f94b5cfaffbfbf7c1545af6750';
/** The whole masked scenario as main `fa7bd8e` served it (3.1.0 plus `reaches`), written by this scenario in a clone at that commit. */
const MAIN_SHA256 = '8d1515cec9cc0278f1be9fd8584f2a587651a4c1d204267108a963033a7415c6';
/** The keys main added after 3.1.0 on an `activeSelections` row (`src/session/types.ts`, #124). */
const ADDED_SINCE_3_1_0 = new Set(['reaches', 'released']);
const person = (intent: string): Cause => ({ requestedBy: 'user', computedBy: 'user', intent });
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/;
const masked = (value: unknown): string =>
  JSON.stringify(value, (key, v: unknown) => (key === 'ts' && typeof v === 'number' ? 0 : typeof v === 'string' && ISO.test(v) ? '<time>' : v), 1);
/** `keys` taken off every row of the list under `list`, and nothing else. */
const withoutKeys = (value: unknown, list: string, keys: ReadonlySet<string>): unknown =>
  JSON.parse(JSON.stringify(value, (key, v: unknown) =>
    key === list && Array.isArray(v)
      ? v.map((row: unknown) => (row !== null && typeof row === 'object' ? Object.fromEntries(Object.entries(row).filter(([k]) => !keys.has(k))) : row))
      : v));
/** Main's later key on a `views` row (`../rowCount.ts`): what main `fa7bd8e` did not serve. */
const withoutRowCount = (value: unknown): unknown => withoutOverviewAdditions(withoutKeys(value, 'views', new Set(['rowCount'])));
/** A note commit's meta as it was before a note named its owner: `'user'`, on `prose:note:*` commits only. */
const withNoteMetaBefore = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v) && typeof (v as { viewId?: unknown }).viewId === 'string' && (v as { viewId: string }).viewId.startsWith('prose:note:') && 'actorMeta' in v
      ? { ...v, actorMeta: { ...(v as { actorMeta: object }).actorMeta, actor: 'user' } }
      : v));
/** Main's later key on a `views` row (`../rowCount.ts`) and a note's owner: what main `fa7bd8e` did not serve. */
const asMainServed = (value: unknown): unknown => withoutRowCount(withNoteMetaBefore(value));
/** Only the keys main added since 3.1.0, and only on `activeSelections` and `views` rows, and a note's owner; everything else as served. */
const without310Additions = (value: unknown): unknown => withoutKeys(asMainServed(value), 'activeSelections', ADDED_SINCE_3_1_0);

async function scenario(): Promise<Record<string, unknown>> {
  const s = buildDashboard(makeDashboardDef()).createSession();
  const out: Record<string, unknown> = {};
  const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: person('formal') });
  const drag = await s.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 120], cause: person('mid prices') });
  const bookmark = s.bookmark('Formal mid prices');
  const saved = s.saveSelection('formal', { viewId: 'bar' });
  const pickId = pick.ok ? pick.commit!.id : 'never';
  const bookmarkId = bookmark.ok ? bookmark.bookmark.id : 'never';
  const savedId = saved.ok ? saved.saved.id : 'never';
  out.note = await s.dispatch({
    verb: 'describe', viewId: 'note:n1', slot: 'caption', cause: person('write it down'),
    record: { text: 'Formal wear, mid prices: 12 dresses. See the pick, the mark and the picture.', author: { kind: 'human', by: 'an analyst' }, refs: [{ span: [41, 49], commit: pickId, label: 'the pick' }, { span: [51, 59], bookmark: bookmarkId }, { span: [68, 75], saved: savedId, label: 'formal' }] },
  });
  out.view = await s.dispatch({ verb: 'describe', viewId: 'bar', slot: 'caption', cause: person('caption'), record: { text: 'Counts by category.', author: { kind: 'human' }, refs: [{ span: [0, 6], commit: drag.ok ? drag.commit!.id : 'never' }] } });
  out.refused = await s.dispatch({ verb: 'describe', viewId: 'note:n2', slot: 'caption', cause: person('bad'), record: { text: 'x', author: { kind: 'human' }, refs: [{ span: [0, 9], commit: pickId }] } });
  const agent = vizAsTools(s, { as: 'agent' });
  out.agentDescribe = await agent.call('viz.dispatch', { verb: 'describe', viewId: 'dashboard', slot: 'caption', intent: 'sum up', record: { text: 'Mid-priced formal wear.', author: { kind: 'agent', model: 'm' }, levels: ['statistic'], basis: { filters: {} }, refs: [{ span: [0, 11], commit: pickId }] } });
  out.agentPropose = await agent.call('viz.dispatch', { verb: 'describe', viewId: 'note:n3', slot: 'caption', intent: 'propose', proposal: true, record: { text: 'Formal rises with price.', author: { kind: 'agent', model: 'm' }, levels: ['trend'], basis: {}, refs: [{ span: [0, 6], bookmark: bookmarkId }] } });
  out.overview = await s.overview();
  out.whatsHere = await agent.call('viz.whats_here');
  s.forgetBookmark('Formal mid prices');
  out.afterForget = (await s.overview()).notes;
  return out;
}

describe('a record with no claim keeps its bytes, and so does every reply about it', () => {
  it('the fixture is still 3.1.0\'s bytes: its sha256 is the pinned one', () => {
    expect(createHash('sha256').update(readFileSync(FIXTURE)).digest('hex')).toBe(FIXTURE_SHA256);
  });

  it('JSON drops a key whose value is undefined, so the served objects are asked too: no ref of a record without a claim has a `check` key', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession();
    const pick = await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause: person('formal') });
    const r = await s.dispatch({ verb: 'describe', viewId: 'note:n1', slot: 'caption', cause: person('w'), record: { text: 'Formal wear.', author: { kind: 'human' }, refs: [{ span: [0, 6], commit: pick.ok ? pick.commit!.id : 'never' }] } });
    const served = [...(r.ok && r.described ? r.described.refs : []), ...(await s.overview()).notes.flatMap((n) => n.prose.flatMap((p) => p.refs))];
    expect(served).toHaveLength(2);
    expect(served.some((ref) => Object.hasOwn(ref, 'check'))).toBe(false);
  });

  it('describe replies, a refusal, the overview and whats_here equal what 3.1.0 served, but for the `reaches` main added on a selection row, the `rowCount` on a view row and the revision and offer spellings', async () => {
    const served = await scenario();
    if (process.env.VZF_WRITE_BYTES === '1') writeFileSync(FIXTURE, masked(served));
    const now = masked(without310Additions(withNames3x(served, makeDashboardDef())));
    expect(now).toBe(readFileSync(FIXTURE, 'utf8'));
    expect(masked(served)).not.toBe(now); // this scenario's selections DO reach charts, so the narrowing is not idle
  });

  it('the same replies, whole but for `views[].rowCount` and the revision and offer spellings, equal what main `fa7bd8e` served: the branch adds nothing to a record without a claim', async () => {
    const served = await scenario();
    expect(createHash('sha256').update(masked(asMainServed(withNames3x(served, makeDashboardDef())))).digest('hex')).toBe(MAIN_SHA256);
    expect(masked(served)).not.toBe(masked(withoutRowCount(served))); // the pick DOES filter charts, so the narrowing is not idle
    // the agent started note n3, so its commit names the agent: putting back 'user' is not idle either
    expect((served.agentPropose as { commit: { actorMeta: unknown } }).commit.actorMeta).toEqual({ actor: 'agent', label: 'a note' });
    expect(masked(withoutRowCount(served))).not.toBe(masked(asMainServed(served)));
  });
});
