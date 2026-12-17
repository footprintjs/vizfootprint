// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  createSessionView,
  sessionSource,
  mapPollState,
  type SessionLike,
  type RawPollState,
} from '../sessionView.js';
import { RAW } from '../sessionView.coverage.helpers.js';

describe('layer 4 — the link graph rides the wire into state', () => {
  it('a well-shaped links object is carried; a malformed or absent one leaves links undefined (the old rule)', async () => {
    // `frame` (THE FRAME IS ITS LAYERS — vizfootprint/def "Layers" law 6a) is not
    // field-by-field projected here, so it rides verbatim like every other
    // `LinkNodeView` field — proof for the POLL host (`mapPollState`).
    const graph = { default: 'crossfilter', views: [{ viewId: 'bar', voice: ['point', 'match'] }, { viewId: 'net', voice: ['point'], frame: ['net~edges', 'net~nodes'] }], edges: [{ id: 'bar:point→scatter', source: 'bar', kind: 'point', target: 'scatter', response: 'highlight', origin: 'declared' }] };
    const state = mapPollState({ ...RAW, links: graph });
    expect(state.links).toEqual(graph);
    expect(state.links!.views.find((v) => v.viewId === 'net')!.frame).toEqual(['net~edges', 'net~nodes']);
    expect(mapPollState(RAW).links).toBeUndefined();
    expect(mapPollState({ ...RAW, links: { default: 'sometimes', views: [], edges: [] } }).links).toBeUndefined();
    expect(mapPollState({ ...RAW, links: 'nope' }).links).toBeUndefined();
  });

  it('…and it rides the LIVE session host (`mapSession`) the same way — one owner, `session.overview().links` cast, never re-derived', async () => {
    const graph = { default: 'crossfilter' as const, views: [{ viewId: 'net', voice: ['point' as const], frame: ['net~edges', 'net~nodes'] }], edges: [] };
    const live = {
      commits: () => [],
      overview: () => ({
        defaultTable: 'data',
        views: [],
        activeSelections: [],
        analyses: [],
        fdr: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, ledger: [] },
        columns: { data: [] },
        encodings: {},
        gaps: 0,
        currentView: null,
        engines: {},
        time: { cursor: null, head: null, branches: 0, bookmarks: 0, cursorTests: 0, viewingPast: false },
        paths: { current: 'main', detachedAt: null, list: [{ name: 'main', tip: '1', steps: 1, lastTs: 0, active: true }], events: [] },
        links: graph,
      }),
      gaps: () => [],
      branches: () => [],
      paths: () => [],
      bookmarkViews: () => [],
    } as unknown as SessionLike;
    const view = createSessionView(sessionSource(live));
    await view.refresh();
    expect(view.getState().links!.views.find((v) => v.viewId === 'net')!.frame).toEqual(['net~edges', 'net~nodes']);
    view.dispose();
  });
});

describe('layer 4 — a link commit on the wire wears the label link', () => {
  it('labels link:<edgeId> records as "link" and keeps the edge as the value', () => {
    const state = mapPollState({ ...RAW, records: [...RAW.records, { id: '9', parent: '3', viewId: 'link:map:point→bar', kind: 'point', field: 'response', value: { source: 'map', kind: 'point', target: 'bar', response: 'highlight' }, cause: { requestedBy: 'user', intent: 'the map lights the bar' } }] });
    const c = state.commits.find((x) => x.id === '9')!;
    expect(c.label).toBe('link');
    expect(c.value).toEqual({ source: 'map', kind: 'point', target: 'bar', response: 'highlight' });
  });
});

describe('the dashboard words (overview.dashboard)', () => {
  it('rides the state as `dashboard` with the same two mappers a view uses; absent or malformed wires yield nothing invented', () => {
    const prose = [{ slot: 'caption', text: 'Formal items only.', status: 'stale', changed: ['filters'], record: { author: { kind: 'agent', model: 'm' }, levels: ['statistic'], basis: { filters: {} } }, refs: [] }];
    const proposals = [{ slot: 'caption', proposal: 'p1', status: 'open', by: 'agent', record: { text: 'draft', author: { kind: 'agent' } } }];
    const state = mapPollState({ ...RAW, dashboard: { prose, proposals } });
    expect(state.dashboard?.prose.map((p) => [p.slot, p.status, p.text, p.changed])).toEqual([['caption', 'stale', 'Formal items only.', ['filters']]]);
    expect(state.dashboard?.proposals.map((p) => [p.slot, p.proposal, p.status])).toEqual([['caption', 'p1', 'open']]);
    expect(mapPollState(RAW).dashboard).toBeUndefined();
    expect(mapPollState({ ...RAW, dashboard: 'nope' }).dashboard).toEqual({ prose: [], proposals: [] });
    expect(mapPollState({ ...RAW, dashboard: { prose: 'x' } }).dashboard).toEqual({ prose: [], proposals: [] });
  });
});

describe('prose commit labels', () => {
  it('a describe commit is "describe view.slot"; a proposal-lane commit is "propose view.slot"', () => {
    const state = mapPollState({
      ...RAW,
      records: [
        ...RAW.records,
        { id: '4', parent: '3', viewId: 'prose:dashboard', kind: 'point', field: 'caption', value: { text: 'x', author: { kind: 'human' } } },
        { id: '5', parent: '4', viewId: 'prose:map', kind: 'point', field: 'caption:proposal', value: { text: 'y', author: { kind: 'agent' } } },
      ],
    });
    expect(state.commits.slice(-2).map((c) => c.label)).toEqual(['describe dashboard.caption', 'propose map.caption']);
  });
});

describe('the declared tables and the data journal (overview.tables, overview.journal)', () => {
  it('ride the state; a table always counts (an unreadable source is unstated), an outcome off its three arms is dropped; absent on an older wire', () => {
    const tables = [
      { name: 'cells', source: { format: 'rows', via: 'inline' }, engine: 'memory', key: 'id', absence: { field: 'state', states: ['present', 'unknown'] }, grain: { bucket: 'week', reducer: 7, collapsedFrom: 3, note: 'n' }, declaredColumns: 3 },
      { name: 'plain', source: { inline: 'rows', rows: 40 }, engine: 'memory', declaredColumns: 0 },
      { name: 'remote', source: { format: 'csv', via: 'http', at: 'https://x/y.csv' }, engine: 'memory', declaredColumns: 2 },
      { name: 'text', source: { inline: 'csv' }, engine: 'memory', declaredColumns: 0 },
      { name: 'broken', source: { nothing: true }, engine: 'memory', declaredColumns: 1, grain: 'weekly' },
      { name: 'nosrc', engine: 'memory', declaredColumns: 0, grain: { bucket: 'week', reducer: 'sum' } },
      { name: 'noted', source: { inline: 'csv' }, engine: 'memory', declaredColumns: 0, grain: { note: 'only a note' } },
      { name: 'ghost' },
      // silence belongs to a COLUMN: a LIST of state columns rides the wire, and every entry that is
      // not one — `null`, a word, an object with no `field` — is dropped rather than rendered
      { name: 'measurements', source: { inline: 'csv' }, engine: 'memory', declaredColumns: 2, absence: [{ field: 'radius_state', states: ['present', 'unknown'] }, { field: 'mass_state', states: ['present', 'unknown'] }, null, 'nope', { states: ['present'] }] },
      // …and a table whose whole `absence` is unreadable carries none at all, rather than an empty list
      { name: 'unreadable', source: { inline: 'csv' }, engine: 'memory', declaredColumns: 0, absence: null },
    ];
    const journal = [
      { at: '2026-09-02T10:00:00Z', asked: ['cells'], tables: { cells: { unchanged: true, version: 'v1' } } },
      {
        at: '2026-09-02T11:00:00Z',
        tables: {
          remote: { refused: true, reason: 'unavailable', message: '503' },
          keyed: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: true, key: 'id', added: 1, updated: 1, removed: 1, unkeyed: 0 }, materialisedLost: ['x'] },
          replaced: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: false, replaced: 3, keyAbsent: 'id' } },
          plain: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: false, replaced: 3 } },
          bare: 5,
          half: { changed: true },
          nodelta: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: 'maybe' } },
        },
      },
      { tables: {} },
      'nope',
    ];
    const state = mapPollState({ ...RAW, tables, journal });
    expect(state.tables?.map((t) => t.name)).toEqual(['cells', 'plain', 'remote', 'text', 'broken', 'nosrc', 'noted', 'measurements', 'unreadable']);
    expect(state.tables?.[7]?.absence).toEqual([{ field: 'radius_state', states: ['present', 'unknown'] }, { field: 'mass_state', states: ['present', 'unknown'] }]);
    expect(state.tables?.[8]).not.toHaveProperty('absence');
    expect(state.tables?.[6]?.grain).toEqual({ note: 'only a note' }); // a grain may state only its note
    expect(state.tables?.[5]).toEqual({ name: 'nosrc', source: { unstated: true }, engine: 'memory', grain: { bucket: 'week', reducer: 'sum' }, declaredColumns: 0 }); // no source at all is unstated too
    expect(state.tables?.[0]).toEqual({ name: 'cells', source: { format: 'rows', via: 'inline' }, engine: 'memory', key: 'id', absence: [{ field: 'state', states: ['present', 'unknown'] }], grain: { bucket: 'week', collapsedFrom: 3, note: 'n' }, declaredColumns: 3 }); // a reducer that is not a string is dropped
    expect(state.tables?.[1]?.source).toEqual({ inline: 'rows', rows: 40 });
    expect(state.tables?.[2]?.source).toEqual({ format: 'csv', via: 'http', at: 'https://x/y.csv' });
    expect(state.tables?.[3]?.source).toEqual({ inline: 'csv' });
    expect(state.tables?.[4]).toEqual({ name: 'broken', source: { unstated: true }, engine: 'memory', declaredColumns: 1 }); // a grain that is not a record is dropped
    expect(state.journal).toEqual([
      { at: '2026-09-02T10:00:00Z', asked: ['cells'], tables: { cells: { unchanged: true, version: 'v1' } } },
      {
        at: '2026-09-02T11:00:00Z',
        asked: ['remote', 'keyed', 'replaced', 'plain', 'bare', 'half', 'nodelta'], // asked falls back to every table that answered
        tables: {
          remote: { refused: true, reason: 'unavailable', message: '503' },
          keyed: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: true, key: 'id', added: 1, updated: 1, removed: 1, unkeyed: 0 }, materialisedLost: ['x'] },
          replaced: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: false, replaced: 3, keyAbsent: 'id' } },
          plain: { changed: true, from: 'a', to: 'b', retrievedAt: 't', rows: 3, delta: { keyed: false, replaced: 3 } },
          bare: { unreadable: true }, // an answer off its three arms is kept as a fact that could not be read, never dropped
          half: { unreadable: true },
          nodelta: { unreadable: true },
        },
      },
    ]);
    // a table an ACT cut rides the same wire: the computed source, and the act
    // that cut it — dropped WHOLE when any part of it is unreadable, because
    // half an origin is a claim about an act nobody can check
    const cutTables = [
      { name: 'by_region', source: { computed: 'aggregate' }, engine: 'memory', key: 'region', declaredColumns: 2, derived: { of: 'cells', groupBy: ['region'], measures: ['total'], at: 's12' } },
      { name: 'half', source: { computed: 'aggregate' }, engine: 'memory', declaredColumns: 1, derived: { of: 'cells', groupBy: ['region'], at: 's12' } },
      { name: 'nonsense', source: { computed: 'aggregate' }, engine: 'memory', declaredColumns: 1, derived: 'from somewhere' },
    ];
    const withCut = mapPollState({ ...RAW, tables: cutTables });
    expect(withCut.tables?.[0]).toEqual({ name: 'by_region', source: { computed: 'aggregate' }, engine: 'memory', key: 'region', declaredColumns: 2, derived: { of: 'cells', groupBy: ['region'], measures: ['total'], at: 's12' } });
    expect(withCut.tables?.[1]).toEqual({ name: 'half', source: { computed: 'aggregate' }, engine: 'memory', declaredColumns: 1 });
    expect(withCut.tables?.[2]).toEqual({ name: 'nonsense', source: { computed: 'aggregate' }, engine: 'memory', declaredColumns: 1 });

    expect(mapPollState(RAW).tables).toBeUndefined();
    expect(mapPollState(RAW).journal).toBeUndefined();
    expect(mapPollState({ ...RAW, tables: 'x', journal: 'y' })).toMatchObject({ tables: [], journal: [] });
    expect(mapPollState({ ...RAW, journal, journalTotal: 80 }).journalTotal).toBe(80);
    expect(mapPollState({ ...RAW, journal, journalTotal: 'many' }).journalTotal).toBeUndefined();
  });
});

describe('the notes and the basis-shaped filters (overview.notes, overview.filters)', () => {
  it('ride the state through the same word mappers a view uses; a note without an id is dropped; filters must be a record', () => {
    const notes = [
      { id: 'n1', prose: [{ slot: 'caption', text: 'See #s1', status: 'current', changed: [], record: { author: { kind: 'human', by: 'me' } }, refs: [{ span: [4, 7], commit: 's1', label: 'first' }] }], proposals: [] },
      { id: '', prose: [] },
      { prose: [] },
      { id: 'n2' },
    ];
    const state = mapPollState({ ...RAW, notes, filters: { bar: { field: 'category', kind: 'point', value: 'Formal' } } });
    expect(state.notes?.map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(state.notes?.[0]?.prose[0]?.refs).toEqual([{ span: [4, 7], commit: 's1', label: 'first' }]);
    expect(state.notes?.[1]).toEqual({ id: 'n2', prose: [], proposals: [] });
    expect(state.filters).toEqual({ bar: { field: 'category', kind: 'point', value: 'Formal' } });
    expect(mapPollState({ ...RAW, filters: ['no'] }).filters).toBeUndefined();
    expect(mapPollState(RAW).notes).toBeUndefined();
    expect(mapPollState({ ...RAW, notes: 'x' }).notes).toEqual([]);
  });
});

describe('mapPollState — a note ref to a SAVED selection rides the wire', () => {
  it('keeps a saved ref (by name), and drops a ref that names two targets or none', () => {
    const st = mapPollState({
      ...RAW,
      notes: [
        {
          id: 'n1',
          prose: [{ slot: 'caption', text: 'see @[coastal] and #s1', status: 'current', changed: [], record: { author: { kind: 'human' } }, refs: [{ span: [4, 14], saved: 'coastal', label: 'coastal' }, { span: [19, 22], commit: 's1' }, { span: [0, 1], saved: 'x', bookmark: 'y' }, { span: [0, 1] }] }],
          proposals: [],
        },
      ],
    } as RawPollState);
    expect(st.notes?.[0]?.prose[0]?.refs).toEqual([
      { span: [4, 14], saved: 'coastal', label: 'coastal' },
      { span: [19, 22], commit: 's1' },
    ]);
  });
});

describe('`narrowedFor` on a live selection rides through entry by entry, each only when the wire carried it WHOLE', () => {
  const reason = 'table "years" has no column "radii" — a sentence about a column these rows do not have is not a claim about these rows';
  const whole = { year: { column: 'radii', reason, label: 'Years' }, 'net~edges': { column: 'radii', reason } };
  const selections = [
    { viewId: 'whole', field: 'radii', kind: 'interval', value: [1, 5], narrowedFor: whole },
    // one whole entry beside three half ones: only the whole one survives
    { viewId: 'mixed', field: 'radii', kind: 'interval', value: [1, 5], narrowedFor: { year: { column: 'radii', reason }, half: { column: 'radii' }, junk: 'radii', named: { column: 'radii', reason, label: 7 } } },
    // nothing whole at all: the key itself is absent, never `{}`
    { viewId: 'empty', field: 'radii', kind: 'interval', value: [1, 5], narrowedFor: { half: { column: 'radii' } } },
    { viewId: 'junk', field: 'radii', kind: 'interval', value: [1, 5], narrowedFor: 'radii' },
    { viewId: 'list', field: 'radii', kind: 'interval', value: [1, 5], narrowedFor: [{ column: 'radii', reason }] },
    { viewId: 'none', field: 'radii', kind: 'interval', value: [1, 5] },
  ];
  const s = mapPollState({ ...RAW, activeSelections: selections });
  const by = (viewId: string) => s.selections.find((x) => x.viewId === viewId)!;

  it('every entry with a column AND a reason (and a label that is a string, or none) — carried as-is, keyed by the consumer\'s address', () => {
    expect(by('whole').narrowedFor).toEqual(whole);
    expect('label' in by('whole').narrowedFor!['net~edges']!).toBe(false); // no label on the wire = no label here, never invented
  });

  it('half an entry (a column with no sentence) or a non-object — that ENTRY is dropped; a label that is not a name only drops the LABEL', () => {
    // a chip that met an entry with no reason would say "filtered nothing" with nothing to quote — `half`/`junk` are gone;
    // `named`'s label (7, not a string) degrades to absent — the SAME state an undeclared label already is — and its column/reason stand
    expect(by('mixed').narrowedFor).toEqual({ year: { column: 'radii', reason }, named: { column: 'radii', reason } });
    expect('label' in by('mixed').narrowedFor!['named']!).toBe(false);
  });

  it('nothing whole, a non-object, a list, or nothing at all — NO key, never `undefined` and never `{}`', () => {
    for (const viewId of ['empty', 'junk', 'list', 'none']) expect('narrowedFor' in by(viewId), viewId).toBe(false);
  });

  it('the in-process session host comes through the same reader — both hosts, one law', async () => {
    const session = {
      commits: () => [],
      overview: () => ({ defaultTable: 'data', views: [], activeSelections: selections, clearedSelections: [{ ...selections[0], viewId: 'gone', clearedBy: 's9' }, { ...selections[2], viewId: 'gone-empty', clearedBy: 's9' }], analyses: [], fdr: { procedure: 'LORD++', alpha: 0.05, tests: 0, discoveries: 0, wealth: 0, ledger: [] }, columns: {}, encodings: {}, gaps: 0, currentView: null, engines: {}, time: { cursor: null, head: null, branches: 0, bookmarks: 0, cursorTests: 0, viewingPast: false }, paths: { current: 'main', detachedAt: null, list: [], events: [] } }),
      gaps: () => [],
      branches: () => [],
      bookmarkViews: () => [],
      paths: () => [],
    } as unknown as SessionLike;
    const view = createSessionView(sessionSource(session));
    await view.refresh();
    const state = view.getState();
    const at = (viewId: string) => state.selections.find((x) => x.viewId === viewId)!;
    expect(at('whole').narrowedFor).toEqual(whole);
    expect(at('mixed').narrowedFor).toEqual({ year: { column: 'radii', reason }, named: { column: 'radii', reason } });
    for (const viewId of ['empty', 'junk', 'list', 'none']) expect('narrowedFor' in at(viewId), viewId).toBe(false);
    // …and a CLEARED source carries it the same way (`mapCleared` rides `mapSelections`)
    expect(state.cleared!.find((c) => c.viewId === 'gone')!.narrowedFor).toEqual(whole);
    expect('narrowedFor' in state.cleared!.find((c) => c.viewId === 'gone-empty')!).toBe(false);
    view.dispose();
  });

  it('`activeSelections` of a fixture whose clauses were judged everywhere never carries the key', () => {
    // RAW's own selections are the session's shape with no `narrowedFor` — the key is absent, not `undefined`
    for (const sel of mapPollState(RAW).selections) expect('narrowedFor' in sel).toBe(false);
  });
});

describe('a cited bookmark or saved selection is named by the name the same read holds for it', () => {
  const words = (refs: unknown[]) => [{ slot: 'caption', text: 'see the mark and the picture', status: 'current', changed: [], refs, record: { author: { kind: 'human' } } }];
  const REFS = [
    { span: [4, 12], bookmark: 'b1', label: 'old name' },
    { span: [21, 28], saved: 'p1' },
    { span: [0, 3], bookmark: 'b9', label: 'let go' },
    { span: [0, 3], commit: '1' },
  ];
  const s = mapPollState({
    ...RAW,
    views: [{ ...RAW.views![0]!, prose: words(REFS) }],
    dashboard: { prose: words(REFS) },
    notes: [{ id: 'n1', prose: words(REFS) }],
    bookmarks: [{ id: 'b1', label: 'Opening', commitId: '1', ts: 100, by: 'user' as const, madeAt: '2026-01-01T00:00:00.000Z' }],
    saved: [{ id: 'p1', name: 'coastal', conditions: [], by: 'user', at: '2026-01-01T00:00:00.000Z' }],
  } as RawPollState);
  it.each([
    ['a view', () => s.views[0]!.prose![0]!.refs],
    ['the dashboard', () => s.dashboard!.prose[0]!.refs],
    ['a note', () => s.notes![0]!.prose[0]!.refs],
  ])('%s: held targets carry their name now; a target let go and a commit carry none', (_place, refsOf) => {
    expect(refsOf()!.map((r) => r.named)).toEqual(['Opening', 'coastal', undefined, undefined]);
    expect(refsOf()![0]!.label).toBe('old name'); // the name the ref carried is kept as served
  });
});
