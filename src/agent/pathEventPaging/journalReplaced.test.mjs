/**
 * A cut does not keep a replaced journal alive.
 *
 * A port holds its four newest cuts. On main each cut's prefix closed over the
 * journal it was taken from, so after `session[hydrateNavigation]` replaced
 * the journal, every held cut kept the old one, with all its events, alive
 * until four newer cuts or a grant change dropped it. Since a cut covers
 * every event, that journal could be of any size. Now a cut holds its journal
 * through a `WeakRef` (`../../session/pathEventOverview.ts` · `cutOf`); the
 * session holds the current one, so a cut can read it while it is current.
 *
 * | case                                                              | today                   | after                                   |
 * |-------------------------------------------------------------------|-------------------------|-----------------------------------------|
 * | no cut held, the journal replaced, then garbage collection        | the old journal is freed | the same                               |
 * | four cuts held, the journal replaced, then garbage collection     | the old journal is kept  | the old journal is freed               |
 * | a continuation of such a cut, before and after collection         | the stale-cut sentence   | the same sentence, the same bytes      |
 * | "open a new cut", as the sentence says                            | served, every event      | the same                               |
 * | a cut of the current journal, after collection                    | read to the end          | the same                               |
 */
import { describe, expect, it } from 'vitest';
import { setFlagsFromString } from 'v8';
import { runInNewContext } from 'node:vm';
import { BranchRefs } from 'vizfootprint/branches';
import { hydrateNavigation } from '../../session/orderedHistory/recording.js';
import { fixture, overview, page, readAll, staleCut } from './public.coverage.helpers.mjs';

setFlagsFromString('--expose-gc');
const gc = runInNewContext('gc');

/** A `WeakRef` target is kept to the end of the turn that read it, so collect after a few turns. */
async function collect() {
  for (let i = 0; i < 3; i++) {
    await new Promise(resolve => setTimeout(resolve, 0));
    gc();
  }
}

/** A session of 3 commits and 5,000 renames, its journal held only weakly by the test. */
async function grown() {
  const f = await fixture(3);
  for (let i = 0; i < 5000; i++) f.session.renamePath(i % 2 ? 'nain' : 'main', i % 2 ? 'main' : 'nain');
  return { ...f, old: new WeakRef(f.session.refs) };
}

function replaceJournal({ session, ids }) {
  const replacement = new BranchRefs();
  for (const record of session.log.records) replacement.noteCommit(record);
  session[hydrateNavigation](replacement, ids.at(-1), ids.at(-1), 0);
  return replacement;
}

describe('a replaced journal is freed whether or not cuts of it are held', () => {
  it('no cut held: the old journal is freed (the control)', async () => {
    const f = await grown();
    replaceJournal(f);
    await collect();
    expect(f.old.deref()).toBeUndefined();
    expect((await overview(f.port)).ok).toBe(true);
  });

  it('four cuts held: the old journal is freed, and their continuations get the stale-cut sentence', async () => {
    const f = await grown();
    const cuts = [];
    for (let i = 0; i < 4; i++) cuts.push(await overview(f.port));
    expect(cuts.every(cut => cut.pathEventsPage.eventsTotal === 5003)).toBe(true);
    const replacement = replaceJournal(f);
    const before = await page(f.port, cuts[0].pathEventsPage.after);
    expect(before).toStrictEqual(staleCut);
    await collect();
    expect(f.old.deref()).toBeUndefined();
    for (const cut of cuts) expect(await page(f.port, cut.pathEventsPage.after)).toStrictEqual(staleCut);
    // what the sentence says to do
    const fresh = await overview(f.port);
    expect((await readAll(f.port, fresh)).events).toStrictEqual(replacement.events());
  });

  it('a cut of the current journal is read to the end after a collection', async () => {
    const f = await grown();
    const cut = await overview(f.port);
    await collect();
    expect(f.old.deref()).toBe(f.session.refs);
    expect((await readAll(f.port, cut)).events).toHaveLength(5003);
  });
});
