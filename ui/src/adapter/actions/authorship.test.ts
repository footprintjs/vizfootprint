// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { createSessionView, sessionSource, pollingSource, mapPollState, type RawPollState } from '../sessionView.js';
import { buildDashboard } from 'vizfootprint/def';
import { makeDashboardDef } from '../../../../src/session/dashboard.fixture.js';
import { commitWords } from '../../panels/format.js';
import { fakeFetch } from '../sessionView.coverage.helpers.js';

describe('the prose plane on the wire', () => {
  it('maps well-formed slots, drops malformed ones, labels a describe commit, and posts describe with the record or null', async () => {
    const raw = {
      records: [{ id: 'p1', parent: null, viewId: 'prose:map', kind: 'point', field: 'title', value: { text: 'T', author: { kind: 'human' } }, cause: { requestedBy: 'user' } }],
      views: [
        {
          viewId: 'map',
          actor: 'user',
          prose: [
            { slot: 'title', text: 'Cases by state', status: 'current', changed: [], record: { author: { kind: 'human', by: 'sanjay' }, levels: ['construction'] } },
            { slot: 'caption', text: 'Oklahoma leads.', status: 'stale', changed: ['filters', 7], record: { author: { kind: 'agent', model: 'm', at: 'now' }, basis: { columns: ['cases'] } } },
            { slot: 'howToRead', status: 'derived', record: { author: { kind: 'derived' }, levels: 'x' } },
            { slot: 'altLong', text: 'Texas leads.', status: 'current', changed: [], refs: [{ span: [0, 5], commit: 'c1', label: 'L' }, { span: [6, 11], bookmark: 'b' }, { span: [0, 1] }, { span: [0, 1], commit: 'x', bookmark: 'y' }, 'nope', null, { span: 'x', commit: 'c' }, { span: [0, 'x'], commit: 'c' }, { span: [0, 1, 2], commit: 'c' }], record: { author: { kind: 'human' } } },
            { slot: 'poem', text: 'x', status: 'current', changed: [], record: { author: { kind: 'human' } } },
            { slot: 'altShort', text: 'x', status: 'weird', changed: [], record: { author: { kind: 'human' } } },
            { slot: 'altLong', text: 'x', status: 'current', changed: [], record: { author: { kind: 'ghost' } } },
            'nope',
          ],
        },
        { viewId: 'bar', actor: 'user', prose: 'x' },
      ],
      cursor: 'p1',
      head: 'p1',
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.views.find((v) => v.viewId === 'map')!.prose).toEqual([
      { slot: 'title', text: 'Cases by state', status: 'current', changed: [], author: { kind: 'human', by: 'sanjay' }, levels: ['construction'] },
      { slot: 'caption', text: 'Oklahoma leads.', status: 'stale', changed: ['filters'], author: { kind: 'agent', model: 'm', at: 'now' }, levels: [], basis: { columns: ['cases'] } },
      { slot: 'howToRead', text: '', status: 'derived', changed: [], author: { kind: 'derived' }, levels: [] },
      { slot: 'altLong', text: 'Texas leads.', status: 'current', changed: [], author: { kind: 'human' }, levels: [], refs: [{ span: [0, 5], commit: 'c1', label: 'L' }, { span: [6, 11], bookmark: 'b' }] },
    ]);
    expect(state.views.find((v) => v.viewId === 'bar')!.prose).toEqual([]);
    expect(state.commits[0]!.label).toBe('describe map.title');

    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }), { refreshOnAction: false });
    await view.refresh();
    await view.describe('map', 'title', { text: 'New', author: { kind: 'human' } }, 'retitle');
    await view.describe('map', 'title', null);
    await view.describe('map', 'caption', { text: 'C', author: { kind: 'human' } });
    const posts = calls.filter((c) => c.url === '/api/dispatch').map((c) => c.body as { verb: string; slot: string; record: unknown; intent: string });
    expect(posts[0]).toMatchObject({ verb: 'describe', slot: 'title', record: { text: 'New' }, intent: 'retitle' });
    expect(posts[1]).toMatchObject({ verb: 'describe', record: null, intent: 'map.title: back to the declaration' });
    expect(posts[2]!.intent).toBe('describe map.caption');
    view.dispose();
  });
});

describe('the author port on the wire', () => {
  it('maps proposals, drops malformed ones, and posts propose / accept / decline', async () => {
    const raw = {
      records: [],
      views: [
        {
          viewId: 'map',
          actor: 'user',
          proposals: [
            { slot: 'caption', proposal: 'p1', status: 'open', by: 'agent', record: { text: 'Draft.', author: { kind: 'agent', model: 'm', at: 'now', by: 'bot' }, levels: ['trend'], basis: { columns: ['a'] } } },
            { slot: 'title', proposal: 'p0', status: 'declined', reason: 'no', record: { author: { kind: 'human' }, levels: 'x' } },
            { slot: 'poem', proposal: 'p9', status: 'open', record: { author: { kind: 'human' } } },
            { slot: 'caption', status: 'open', record: { author: { kind: 'human' } } },
            { slot: 'caption', proposal: 'p3', status: 'maybe', record: { author: { kind: 'human' } } },
            { slot: 'caption', proposal: 'p4', status: 'open', record: { author: { kind: 'ghost' } } },
            null,
          ],
        },
        { viewId: 'bar', actor: 'user', proposals: 'x' },
      ],
      cursor: null,
      head: null,
    } as unknown as RawPollState;
    const state = mapPollState(raw);
    expect(state.views.find((v) => v.viewId === 'map')!.proposals).toEqual([
      { slot: 'caption', proposal: 'p1', text: 'Draft.', status: 'open', author: { kind: 'agent', by: 'bot', model: 'm', at: 'now' }, levels: ['trend'], basis: { columns: ['a'] }, by: 'agent' },
      { slot: 'title', proposal: 'p0', text: '', status: 'declined', author: { kind: 'human' }, levels: [], reason: 'no' },
    ]);
    expect(state.views.find((v) => v.viewId === 'bar')!.proposals).toEqual([]);
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }), { refreshOnAction: false });
    await view.refresh();
    await view.propose('map', 'caption', { text: 'D', author: { kind: 'human' } });
    await view.propose('map', 'caption', { text: 'D2', author: { kind: 'human' } }, 'a named draft');
    await view.acceptProposal('map', 'caption', 'p1', 'take it');
    await view.declineProposal('map', 'caption', 'p1', 'no');
    await view.acceptProposal('map', 'title', 'p0');
    const posts = calls.filter((c) => c.url === '/api/dispatch').map((c) => c.body as Record<string, unknown>);
    expect(posts[0]).toMatchObject({ verb: 'describe', proposal: true, intent: 'propose map.caption' });
    expect(posts[1]).toMatchObject({ verb: 'describe', proposal: true, intent: 'a named draft' });
    expect(posts[2]).toMatchObject({ verb: 'describe', accept: 'p1', record: null, intent: 'take it' });
    expect(posts[3]).toMatchObject({ verb: 'describe', decline: { proposal: 'p1', reason: 'no' }, intent: 'decline the proposal for map.caption' });
    expect(posts[4]).toMatchObject({ verb: 'describe', accept: 'p0', intent: 'accept the proposal for map.title' });
    view.dispose();
  });
});

describe('a clear of several selections in one commit, as the chips read it', () => {
  const CLEARED = [{ viewId: 'scatter', kind: 'interval', field: 'price' }, { viewId: 'bar', kind: 'point', field: 'category' }] as const;
  const RAW: RawPollState = {
    records: [
      { id: 's1', parent: null, viewId: 'selections:clear', kind: 'point', field: '*', value: null, clears: CLEARED, cause: { requestedBy: 'user', intent: 'clear all' } },
      // a wire that sends something other than a list for `clears` sends none
      { id: 's2', parent: 's1', viewId: 'selections:clear', kind: 'point', field: '*', value: null, clears: 'all' as never, cause: { requestedBy: 'user' } },
    ],
    views: [],
  };

  it('is labelled "clear all" and carries what it cleared; a wire with no list carries none, and is no clear of several selections', () => {
    const s = mapPollState(RAW);
    // the label keys on the id AND what it cleared (`isClearAll`), never the id alone
    expect(s.commits.map((c) => [c.id, c.label, c.clears])).toEqual([['s1', 'clear all', CLEARED], ['s2', '* (cleared)', undefined]]);
    expect('clears' in s.commits[1]!).toBe(false);
  });

  it('the in-process source carries it too, and the chip says what was cleared', async () => {
    const session = buildDashboard(makeDashboardDef()).createSession();
    const cause = { requestedBy: 'user', computedBy: 'user' } as const;
    await session.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Work', cause }, { as: 'user' });
    await session.dispatch({ verb: 'filter', viewId: 'scatter', field: 'price', range: [60, 90], cause }, { as: 'user' });
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    expect((await view.clearAll()).ok).toBe(true);
    const commit = view.getState().commits.at(-1)!;
    expect(commit).toMatchObject({ label: 'clear all', clears: [{ viewId: 'bar', field: 'category' }, { viewId: 'scatter', field: 'price' }] });
    expect(commitWords(commit)).toBe('cleared 2 selections: category, price');
    view.dispose();
  });
});
