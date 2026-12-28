import { beforeAll, describe, expect, it } from 'vitest';
import { vizAsTools } from 'vizfootprint';
import { createSessionView, sessionSource } from '../../ui/src/adapter/index.ts';
import { section, person, smallSession } from './fixture.mjs';

describe('docs/guide/limits.md: each pinned "Not yet" line is still a gap in the code', () => {
  const notYet = section('Not yet');

  it('a navigate with no window is accepted and lands no commit', async () => {
    expect(notYet).toContain('**Date zoom needs a continuous axis.**');
    expect(notYet).toContain('A `navigate` action without a window adds no commit.');
    const session = smallSession();
    const moved = await session.dispatch({ verb: 'navigate', viewId: 'chart', cause: person('zoom in') });
    expect(moved.ok).toBe(true);
    expect(session.commits('anywhere')).toHaveLength(0);
  });

  describe('going back, bookmarking and renaming a path', () => {
    const reasons = ['go back and try again', 'worth keeping'];
    let session, commits, kept, events;

    beforeAll(async () => {
      session = smallSession();
      const first = await session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value: 1, cause: person('pick one') });
      const second = await session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value: 2, cause: person('pick two') });
      commits = session.commits('anywhere').length;
      const sought = [session.seek(first.commit.id, 'agent').ok, session.seek(second.commit.id, 'agent').ok];
      expect(sought).toEqual([true, true]);
      const back = await session.dispatch({ verb: 'fork', fromCommitId: first.commit.id, cause: person(reasons[0], 'agent') });
      const named = await session.dispatch({ verb: 'bookmark', label: 'A moment', cause: person(reasons[1], 'agent') });
      const renamed = session.renamePath('main', 'first-try', 'agent');
      const created = session.newPathAt(first.commit.id, 'second-try', 'agent');
      const switched = session.switchPath('first-try', 'agent');
      expect([back.ok, named.ok, renamed.ok, created.ok, switched.ok]).toEqual([true, true, true, true, true]);
      const overview = await session.overview({ selectionActors: true });
      events = overview.paths.events;
      kept = JSON.stringify([overview, session.bookmarks(), session.commits('anywhere')]);
    });

    it('none of them lands a commit', () => {
      expect(notYet).toContain('**Going back, bookmarking and renaming a path are not commits.**');
      expect(commits).toBe(2);
      expect(session.commits('anywhere')).toHaveLength(commits);
    });

    it('a bookmark keeps who made it, and the reason given for either act is kept nowhere', () => {
      expect(notYet).toContain('A bookmark is kept beside the log with who made it; the reason given is not kept.');
      expect(notYet).toContain('By default nothing keeps who went back, or why.');
      expect(session.bookmarks().map((bookmark) => [bookmark.name, bookmark.by])).toEqual([['A moment', 'agent']]);
      for (const reason of reasons) expect(kept).not.toContain(reason);
    });

    it('a switch, a rename and a new path are journaled without an author — the two sentences that say so', () => {
      expect(notYet).toContain('A path rename is written to a journal of path events, without who did it or why.');
      expect(section('Named paths over your analysis history')).toContain('A switch, a rename and a new path\n  are each written to a journal in order, without the name of who made it.');
      const keysOf = (type, pick = () => true) => Object.keys(events.filter((event) => event.type === type && pick(event)).at(-1)).sort();
      expect(keysOf('rename')).toEqual(['from', 'to', 'ts', 'type']);
      expect(keysOf('switch')).toEqual(['at', 'to', 'ts', 'type']);
      expect(keysOf('create', (event) => event.auto === false)).toEqual(['at', 'auto', 'name', 'ts', 'type']);
      // going back by `fork` is journaled as a switch to no path: the same shape, so no author either
      expect(events.some((event) => event.type === 'switch' && event.to === null)).toBe(true);
    });
  });

  describe('a yes to bring over a path', () => {
    /** `side` picked 2 and `other` picked 3, beside the path that the person is on. */
    async function held(options = () => ({}), onSide = async () => {}) {
      const session = smallSession();
      const pick = (value) => session.dispatch({ verb: 'select', viewId: 'chart', field: 'a', value, cause: person(`pick ${value}`) });
      const { commit: first } = await pick(1);
      for (const [name, value] of [['side', 2], ['other', 3]]) {
        session.newPathAt(first.id, name);
        await pick(value);
        if (name === 'side') await onSide(session, pick);
      }
      session.switchPath('main');
      const call = await vizAsTools(session, options(session)).prepare('viz.paths', { action: 'adopt', name: 'side' });
      expect(call.status).toBe('ready');
      const land = async () => {
        const before = session.commits('anywhere').length;
        const answer = await call.land({ approval: { by: 'user', approver: 'Kim' } });
        return { answer, values: session.commits('anywhere').slice(before).map(({ value }) => value) };
      };
      return { session, pick, call, land };
    }

    it('counts for the steps that the path had, and for nothing else', async () => {
      const same = await held();
      expect((await same.land()).values).toEqual([2]);

      const longer = await held();
      longer.session.switchPath('side');
      await longer.pick(3);
      longer.session.switchPath('main');
      expect(longer.call.stale()).toBe(true);
      expect(await longer.land()).toMatchObject({ answer: { ok: false }, values: [] });

      const renamed = await held();
      renamed.session.renamePath('side', 'was-side');
      renamed.session.renamePath('other', 'side');
      expect(renamed.call.stale()).toBe(true);
      expect(await renamed.land()).toMatchObject({ answer: { ok: false }, values: [] });
    });

    it('does not land when the dashboard has moved, with `pathEventPaging` too', async () => {
      const moved = await held((session) => {
        const grant = Object.freeze({ session, reader: 'reader', revision: session.revision, overviewPartSizes: true, pathEvents: true });
        return { overviewMaxBytes: 1_000_000, pathEventPaging: true, readPosition: () => grant };
      });
      await moved.pick(3);
      expect(moved.call.stale()).toBe(true);
      expect(await moved.land()).toMatchObject({ answer: { ok: false, reason: 'POSITION_MOVED' }, values: [] });
    });

    it('stops at a proposed chart (two commits), also where the later steps do not need it', async () => {
      expect(notYet).toContain('**A yes to bring over a path can bring only a part of it.**');
      expect(notYet).toContain('the adopt stops at the first one that cannot: a proposed chart, say');
      expect(notYet).toContain('The later ones stay behind too, also where they do not need that step.');
      const charted = await held(undefined, async (session, pick) => {
        const spec = { mark: 'point', encoding: { x: { field: 'a' }, y: { field: 'a' } } };
        expect(await vizAsTools(session).call('viz.propose_chart', { id: 'proposed', spec, rationale: 'to see it' })).toMatchObject({ ok: true });
        await pick(3);
      });
      expect(charted.call.stale()).toBe(false);
      const { answer, values } = await charted.land();
      expect([values, answer.applied, answer.steps.map(({ applied }) => applied)]).toEqual([[2], 1, [true, false, false, false]]);
    });
  });

  it('distinguishes a standalone table sort from the table and sheet sorts a host records', async () => {
    expect(notYet).toContain('**A standalone table keeps its sort locally.**');
    expect(notYet).toContain('wiring `onArrange` to `setLayoutNote`');
    expect(notYet).toContain('A `Sheet` host records its sort with `setSheetSort`');
    expect(section('Where it is going: data → research → story')).toContain('A host can record table header sorts.');

    const session = smallSession();
    const view = createSessionView(sessionSource(session));
    const sort = [{ field: 'a', dir: 'asc' }];
    const value = JSON.stringify(sort);
    try {
      expect(await view.setLayoutNote({ scope: 'table:chart', prop: 'sort', value, words: 'Sort by a' })).toEqual({ ok: true });
      expect(session.commits('anywhere')).toHaveLength(1);
      expect(await view.setSheetSort('chart', sort)).toEqual({ ok: true });
      expect(session.commits('anywhere')).toHaveLength(2);
      expect((await session.overview()).layouts).toMatchObject({
        'table:chart': { sort: value },
        'sheet:chart': { sort: value },
      });
    } finally {
      view.dispose();
    }
  });
});
