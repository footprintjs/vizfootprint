// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { createSessionView, pollingSource, mapPollState, type RawPollState } from './sessionView.js';
import { RAW } from './sessionView.coverage.helpers.js';

describe('mapPollState — normalization + derivations', () => {
  const s = mapPollState(RAW);
  it('derives per-commit flags (onBranch / isCursor / label) from cursor+head', () => {
    const c1 = s.commits.find((c) => c.id === '1')!;
    const c2 = s.commits.find((c) => c.id === '2')!;
    const c3 = s.commits.find((c) => c.id === '3')!;
    expect(c1.isCursor).toBe(true);
    expect(c3.isHead).toBe(true);
    expect(c1.onBranch).toBe(true); // on root→head(3) path
    expect(c3.onBranch).toBe(true);
    expect(c2.onBranch).toBe(false); // the abandoned sibling
    expect(c1.actor).toBe('user');
    expect(c2.actor).toBe('agent');
    expect(s.activePathIds).toEqual(['1', '3']);
  });
  it('projects the two-truths ledger with the verbatim honesty line', () => {
    expect(s.ledger.tests).toBe(2); // global
    expect(s.ledger.cursorTests).toBe(0); // cursor-local
    expect(s.ledger.discoveries).toBe(1);
    expect(s.ledger.honesty).toBe('alpha spent on abandoned branches is never refunded');
  });
  it('maps UI-0 view shapes: selectionKinds, per-view encoding, derived top-level encodings', () => {
    const scatter = s.views.find((v) => v.viewId === 'scatter')!;
    expect(scatter.selectionKinds).toEqual(['interval']);
    expect(scatter.encoding).toEqual({ x: 'price', y: 'rating' });
    // a view carries no copy of the table's column list — the picker reads `columns[table]` (below)
    expect('columns' in scatter).toBe(false);
    // no top-level encodings in the payload → derived from views[].encodings
    expect(s.encodings['scatter']).toEqual({ x: 'price', y: 'rating' });
  });
  it('carries WHY a view is outside the grammar — the typed reason, and the declaration’s own words only when they are words', () => {
    const viewer = (raw: unknown) =>
      mapPollState({ ...RAW, views: [{ viewId: 'viewer', actor: 'user', canProbe: false, selectionKinds: [], silent: raw }] } as RawPollState).views[0]!;
    expect(viewer({ reason: 'declared', words: 'the camera is the viewer’s own' }).silent).toEqual({ reason: 'declared', words: 'the camera is the viewer’s own' });
    // the typed reason alone, when the def wrote none
    expect(viewer({ reason: 'declared' }).silent).toEqual({ reason: 'declared' });
    expect(viewer({ reason: 'declared', words: '' }).silent).toEqual({ reason: 'declared' });
    expect(viewer({ reason: 'declared', words: 7 }).silent).toEqual({ reason: 'declared' });
    // a picture view is silent by what it is (no rows to select), with the declaration's words when it wrote any
    expect(viewer({ reason: 'picture' }).silent).toEqual({ reason: 'picture' });
    expect(viewer({ reason: 'picture', words: 'a photograph of the sample' }).silent).toEqual({ reason: 'picture', words: 'a photograph of the sample' });
    // a half-read row is DROPPED, never repaired: this sentence goes on a screen beside a count
    for (const bad of [undefined, null, 'declared', { reason: 'guessed' }, {}]) expect(viewer(bad).silent).toBeUndefined();
    // and a view with a voice has no silence at all (the older wire, and every ordinary view)
    expect(mapPollState(RAW).views[0]!.silent).toBeUndefined();
  });

  it('carries columns, gaps, readiness, branches, bookmarks', () => {
    expect(s.columns['data']!.map((c) => c.field)).toEqual(['price', 'category']);
    expect(s.columns['data']!.map((c) => c.role)).toEqual(['measure', undefined]);
    expect(s.gaps[0]!.code).toBe('needs-column');
    expect(s.readiness[0]!.ready).toBe(true);
    expect(s.branches.filter((b) => b.active)).toHaveLength(1);
    expect(s.bookmarks[0]!.label).toBe('before-cluster');
    expect(s.viewingPast).toBe(true);
  });

  it('D30: a cell commit + cell selection carry kind/fields/value through the poll wire verbatim', () => {
    const withCell = mapPollState({
      ...RAW,
      records: [
        ...RAW.records,
        {
          id: '4',
          parent: '3',
          viewId: 'heatmap',
          kind: 'cell',
          field: 'price × category',
          fields: ['price', 'category'],
          value: [[100, 150], 'Formal'],
          cause: { requestedBy: 'user', intent: 'click the 100–150 × Formal cell' },
        },
      ],
      activeSelections: [
        { viewId: 'heatmap', field: 'price × category', kind: 'cell', value: [[100, 150], 'Formal'], fields: ['price', 'category'] },
      ],
    });
    const c4 = withCell.commits.find((c) => c.id === '4')!;
    expect(c4.kind).toBe('cell');
    expect(c4.fields).toEqual(['price', 'category']);
    expect(c4.value).toEqual([[100, 150], 'Formal']);
    expect(c4.label).toBe('price 100 – 150 and category = Formal'); // the chip says what was chosen
    const sel = withCell.selections[0]!;
    expect(sel.kind).toBe('cell');
    expect(sel.fields).toEqual(['price', 'category']);
  });
});

describe('createSessionView — poll source with injected fetch', () => {
  function fakeFetch() {
    const calls: { url: string; body?: unknown }[] = [];
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (!init || init.method !== 'POST') return { ok: true, json: async () => RAW } as unknown as Response;
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    });
    return { impl: impl as unknown as typeof fetch, calls };
  }

  it('describe answers with what the door said: landed, the session\'s rejection sentence, a plain error, or that nobody knows', async () => {
    const answers: unknown[] = [];
    const impl = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init || init.method !== 'POST') return { ok: true, json: async () => RAW } as unknown as Response;
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return next as Response;
    });
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    const record = { text: 'x', author: { kind: 'human' } };
    answers.push({ ok: true, status: 200, json: async () => ({ ok: true, verb: 'describe' }) });
    expect(await view.describe('note:n1', 'caption', record)).toEqual({ ok: true });
    answers.push({ ok: true, status: 200, json: async () => ({ ok: false, verb: 'describe', rejection: { code: 'guard-failed', detail: 'a note carries a title and a caption — "howToRead" is not a note slot' } }) });
    expect(await view.describe('note:n1', 'howToRead', record)).toEqual({ ok: false, sentence: 'a note carries a title and a caption — "howToRead" is not a note slot' });
    answers.push({ ok: false, status: 400, json: async () => ({ ok: false, error: 'describe needs viewId' }) });
    expect(await view.describe('', 'caption', record)).toEqual({ ok: false, sentence: 'describe needs viewId' });
    answers.push({ ok: false, status: 500, json: async () => ({ ok: false }) });
    expect(await view.describe('note:n1', 'caption', record)).toEqual({ ok: false, status: 'unknown', sentence: 'the session answered 500 — it is not known whether this was recorded, so check before trying again' });
    answers.push(new Error('offline'));
    expect(await view.describe('note:n1', 'caption', null)).toEqual({ ok: false, status: 'unknown', sentence: 'the session did not answer — it is not known whether this was recorded, so check before trying again' });
    view.dispose();
  });

  it('seek answers with what the door said — a typed GAP\'s sentence is a refusal like any other', async () => {
    const answers: unknown[] = [];
    const impl = vi.fn(async (_url: string, init?: RequestInit) => {
      if (!init || init.method !== 'POST') return { ok: true, json: async () => RAW } as unknown as Response;
      const next = answers.shift();
      if (next instanceof Error) throw next;
      return next as Response;
    });
    const view = createSessionView(pollingSource({ fetchImpl: impl as unknown as typeof fetch }));
    await view.refresh();
    answers.push({ ok: true, status: 200, json: async () => ({ ok: true, cursor: 'c1' }) });
    expect(await view.seek('c1')).toEqual({ ok: true });
    // the navigation doors refuse with a typed gap, not a `rejection` — one reader knows both shapes
    answers.push({ ok: true, status: 200, json: async () => ({ ok: false, gap: { code: 'guard-failed', op: 'seek', detail: 'no commit "c9" to seek to' } }) });
    expect(await view.seek('c9')).toEqual({ ok: false, sentence: 'no commit "c9" to seek to' });
    answers.push(new Error('offline'));
    expect(await view.seek('c1')).toEqual({ ok: false, sentence: 'could not reach the session' });
    view.dispose();
  });

  it('refreshes on construction and notifies subscribers', async () => {
    const { impl } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    const seen: number[] = [];
    view.subscribe(() => seen.push(view.getState().commits.length));
    await view.refresh();
    expect(view.getState().commits).toHaveLength(3);
    expect(seen.at(-1)).toBe(3);
    view.dispose();
  });

  it('emit(interval) posts a filter dispatch; emit(point) posts a select', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.emit('scatter', { rawValue: [20, 80], encoding: { kind: 'interval', field: 'price' } }, 'brush');
    await view.emit('bar', { rawValue: 'Party', encoding: { kind: 'point', field: 'category' } });
    const posts = calls.filter((c) => c.body);
    expect(posts[0]!.body).toMatchObject({ verb: 'filter', viewId: 'scatter', field: 'price', range: [20, 80] });
    expect(posts[1]!.body).toMatchObject({ verb: 'select', viewId: 'bar', field: 'category', value: 'Party' });
    view.dispose();
  });

  it('emit(cell) posts the SELECT verb\'s cell form — fields + values, one dispatch (D30)', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.emit('heatmap', { rawValue: [[100, 150], 'Formal'], encoding: { kind: 'cell', fields: ['price', 'category'] } });
    await view.emit('heatmap', { rawValue: null, encoding: { kind: 'cell', fields: ['price', 'category'] } }, 'clear the cell');
    const posts = calls.filter((c) => c.body);
    expect(posts).toHaveLength(2); // one gesture = ONE dispatch, and the clear is one more
    expect(posts[0]!.body).toEqual({
      verb: 'select',
      viewId: 'heatmap',
      fields: ['price', 'category'],
      values: [[100, 150], 'Formal'],
    });
    expect(posts[1]!.body).toMatchObject({ verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: null, intent: 'clear the cell' });
    view.dispose();
  });

  it('seek + stepBack post to the seek endpoint using the tree rule', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh(); // cursor=1, head=3
    await view.stepForward(); // 1 → 3 (active child)
    const seekCall = calls.find((c) => c.url === '/api/seek');
    expect(seekCall?.body).toMatchObject({ commitId: '3' });
    view.dispose();
  });

  it('reencode rides the DISPATCH endpoint as the 8th verb (UI-0, fe6e5b5)', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.reencode('scatter', 'y', 'rating');
    const re = calls.find((c) => c.url === '/api/dispatch' && (c.body as { verb?: string })?.verb === 'reencode');
    expect(re?.body).toMatchObject({ verb: 'reencode', viewId: 'scatter', channel: 'y', field: 'rating' });
    view.dispose();
  });

  it('navigate rides the DISPATCH endpoint with the view state serialized into the intent (RP-1)', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.navigate('scatter', { x: [0, 100], y: ['2026-05-01', '2026-06-30'] });
    const nav = calls.find((c) => c.url === '/api/dispatch' && (c.body as { verb?: string })?.verb === 'navigate');
    expect(nav?.body).toMatchObject({ verb: 'navigate', viewId: 'scatter' });
    expect((nav?.body as { intent?: string }).intent).toBe('navigate scatter x:[0, 100] y:[2026-05-01, 2026-06-30]');
    // the view state is the whole window the view is asked to show next: it rides as `window`, the session's own ask
    expect((nav?.body as { window?: unknown }).window).toEqual({ x: [0, 100], y: ['2026-05-01', '2026-06-30'] });
    view.dispose();
  });

  it('bookmark posts to its OWN endpoint (endpoints.bookmark), never endpoints.dispatch (UI-2 regression — found dogfooding)', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.bookmark('opening brush');
    const bookmarkCall = calls.find((c) => c.url === '/api/bookmark');
    expect(bookmarkCall?.body).toMatchObject({ label: 'opening brush' });
    // never fell through to the generic dispatch endpoint
    expect(calls.some((c) => c.url === '/api/dispatch' && (c.body as { label?: string } | undefined)?.label === 'opening brush')).toBe(false);
    view.dispose();
  });

  it('bookmark honors a custom endpoints override, same as seek/dispatch', async () => {
    const { impl, calls } = fakeFetch();
    const view = createSessionView(pollingSource({ fetchImpl: impl, endpoints: { bookmark: '/custom/bookmark' } }));
    await view.refresh();
    await view.bookmark('custom point');
    expect(calls.some((c) => c.url === '/custom/bookmark' && (c.body as { label?: string })?.label === 'custom point')).toBe(true);
    view.dispose();
  });
});
