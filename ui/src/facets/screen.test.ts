// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildDashboard, type ViewEncodingDecl } from 'vizfootprint/def';
import type { ViewQueryResult } from 'vizfootprint/session';
import { createDashboardContext, emptySelection, mountFacetGrid, selectionForView, type FacetSource } from '../index.js';
import { MAX_SCREEN_ROWS, type MarkFrame } from '../contract/locate.js';
import { createVizDashboardAssistant } from '../pointer/screenAssistant.js';
import { facetScreen } from './screen.js';

const rows = [
  { id: 'private-zero', cohort: 'A', dose: 2, response: 10 },
  { id: 'private-one', cohort: 'A', dose: 3, response: 15 },
  { id: 'private-two', cohort: 'A', dose: 4, response: 25 },
  { id: 'private-three', cohort: 'B', dose: 3, response: 15 },
  { id: 'private-four', cohort: 'B', dose: 8, response: 100 },
];
const view: ViewEncodingDecl = {
  viewId: 'dots', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'dose', y: 'response' },
  facet: { field: 'cohort', columns: 2 },
};

async function mount({ measured = true, dashboard = true, includeValues = true, positional = false } = {}) {
  const board = buildDashboard({
    defaultTable: 't', data: { t: { rows, ...(!positional && { key: 'id' }) } },
    actors: { dots: { actor: 'user' } }, encodings: [view],
  });
  const session = board.createSession({ as: 'user' });
  const all = await session.viewQuery({ viewId: 'dots', table: 't' });
  if (!all.ok) throw Error(all.rejected);
  let visible: ViewQueryResult = all;
  const source: FacetSource = { cursor: session.cursor(), version: null, viewQuery: vi.fn(() => visible) };
  const current = vi.fn<() => FacetSource | undefined>(() => source);
  const ctx = createDashboardContext({ includeValues });
  const assistant = createVizDashboardAssistant(ctx, {
    charts: [{ viewId: 'dots', field: 'response', title: 'Response', unit: 'units' }],
    facets: ['dots'], revision: () => 'fixed', pages: true,
  });
  const host = document.body.appendChild(document.createElement('div'));
  const emit = vi.fn();
  const grid = mountFacetGrid(host, {
    view, table: 't', current, callbacks: { emit, navigate: vi.fn(), reencodeRequest: vi.fn(), hover: vi.fn() },
    ...(dashboard && { dashboardContext: ctx }),
    ...(measured && { screen: assistant.marks('dots') }),
  });
  const state = {
    encodings: session.viewEncodings('dots'), size: { width: 640, height: 420 },
    hover: null, selection: emptySelection('dots'), theme: {},
  };
  await grid.update(state);
  return {
    host, ctx, source, current, state, emit, all, grid, assistant,
    show(next: ViewQueryResult) { visible = next; return grid.update(state); },
    async close() { grid.unmount(); assistant.dispose(); host.remove(); await board.close(); },
  };
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 40, 40));
});
afterEach(() => { vi.restoreAllMocks(); });

it('F17 retires an interior move with unchanged axes, counts, revision and summary, even between coincident panels', async () => {
  const f = await mount();
  try {
    const before = f.ctx.read();
    const first = await f.assistant.prepareWithMeasurements();
    const facts = first.measurements;
    if (!facts.ok || facts.kind !== 'full') throw Error(JSON.stringify(facts));
    expect(facts.marks.map(mark => [mark.label, mark.measure])).toEqual([
      ['p1 · dose 2 · response 10', 10], ['p1 · dose 3 · response 15', 15], ['p1 · dose 4 · response 25', 25],
      ['p2 · dose 3 · response 15', 15], ['p2 · dose 8 · response 100', 100],
    ]);
    expect(JSON.stringify(facts)).not.toContain('private');
    expect(f.source.viewQuery).toHaveBeenCalledTimes(1);
    first.acknowledge();
    await f.show({ ...f.all, rows: rows.map(row => ({ ...row })) });
    expect(first.current()).toBe(true);
    const same = await f.assistant.prepareWithMeasurements(true);
    expect(same.measurements).toMatchObject({ kind: 'delta', changes: [] });
    same.acknowledge();
    await f.show({ ...f.all, rows: rows.map((row, i) => i === 1 ? { ...row, response: 20 } : row) });
    expect(f.ctx.read()).toBe(before);
    expect(same.current()).toBe(false);
    expect(await same.call('chart_context')).toMatchObject({ ok: false, reason: 'refresh_context' });
    const next = await f.assistant.prepareWithMeasurements(true);
    expect(next.measurements).toMatchObject({
      kind: 'delta', changes: [{ index: 1, label: 'p1 · dose 3 · response 20', measure: 20 }],
    });
    expect(f.emit).not.toHaveBeenCalled();
  } finally { await f.close(); }
});

it.each([{ dashboard: false }, { measured: false }, { includeValues: false }])(
  'keeps screen values private without each grant %j', async options => {
    const f = await mount(options);
    try {
      expect(f.host.querySelectorAll('.vzf-dot')).toHaveLength(5);
      const turn = await f.assistant.prepareWithMeasurements();
      expect(turn.measurements).toEqual({ ok: false, reason: 'unavailable' });
      expect(await turn.call('chart_context', { chart: 'c1' })).toMatchObject({ ok: false });
      if (options.includeValues === false) expect(JSON.stringify(turn.packet)).not.toMatch(/"label":"A"|domains/);
    } finally { await f.close(); }
  },
);

it('keeps the true positional ID private and retires off-page moves even with the same Y value', async () => {
  const f = await mount({ positional: true });
  try {
    const turn = f.assistant.prepare();
    const page = await turn.call('chart_context', { chart: 'c1', limit: 1 });
    expect(page).toMatchObject({ ok: true, marks: [{ measure: 10 }] });
    expect(JSON.stringify(page)).not.toContain(f.all.rowIds[0]);
    const moved = rows.map((r, i) => i === 3 ? { ...r, dose: 5 } : r);
    await f.show({ ...f.all, rows: moved });
    expect(turn.current()).toBe(false);
    const next = await f.assistant.prepareWithMeasurements();
    expect(next.measurements).toMatchObject({ kind: 'full', marks: expect.arrayContaining([
      expect.objectContaining({ label: 'p2 · dose 5 · response 15' }),
    ]) });
    await f.show({ ...f.all, rows: moved, rowIds: ['other', ...f.all.rowIds.slice(1)] });
    expect(next.current()).toBe(false);
  } finally { await f.close(); }
});

it('joins coincident marks by the typed panel dictionary and retires its IDs on scope replacement', async () => {
  const f = await mount();
  try {
    await f.show({ ...f.all, rows: rows.map(r => ({ ...r, cohort: r.cohort === 'A' ? 1 : '1' })) });
    const before = f.ctx.read().charts[0]!.facets!.panels;
    expect(before.map(p => p.label)).toEqual(['1 (number)', '1 (string)']);
    const turn = await f.assistant.prepareWithMeasurements();
    const facts = turn.measurements;
    if (!facts.ok || facts.kind !== 'full') throw Error(JSON.stringify(facts));
    expect(facts.marks.filter(m => m.measure === 15).map(m => m.label))
      .toEqual(before.map(p => p.id + ' · dose 3 · response 15'));
    f.current.mockReturnValue({ ...f.source });
    await f.grid.update(f.state);
    expect(turn.current()).toBe(false);
    const after = f.ctx.read().charts[0]!.facets!.panels;
    expect(after.some(p => before.some(old => p.id === old.id))).toBe(false);
  } finally { await f.close(); }
});

it('withholds absent and crossed identities, duplicate labels, missing panels and stale windows', async () => {
  const f = await mount();
  try {
    for (const rowIds of [['', ...f.all.rowIds.slice(1)], ['wrong', ...f.all.rowIds.slice(1)],
      [f.all.rowIds[1]!, ...f.all.rowIds.slice(1)]]) {
      await f.show({ ...f.all, rowIds });
      expect((await f.assistant.prepareWithMeasurements()).measurements).toMatchObject({ ok: false, reason: 'ambiguous' });
    }
    await f.show({ ...f.all, rows: rows.map((r, i) => i === 1 ? { ...r, dose: 2, response: 10 } : r) });
    expect((await f.assistant.prepareWithMeasurements()).measurements).toMatchObject({ ok: false, reason: 'ambiguous' });
    await f.show(f.all);
    f.host.querySelector('figure')!.remove();
    expect((await f.assistant.prepareWithMeasurements()).measurements).toMatchObject({ ok: false, reason: 'unavailable' });
    await f.show({ ...f.all, version: 'old' });
    expect((await f.assistant.prepareWithMeasurements()).measurements).toMatchObject({ ok: false, reason: 'unavailable' });
    await f.show({ ok: false, reason: 'engine', rejected: 'no rows' });
    expect(f.host.querySelector('.vzf-dot')).toBeNull();
  } finally { await f.close(); }
});

it('counts real omissions, preserves a selection as context and drops filtered panels', async () => {
  const f = await mount();
  try {
    const state = { ...f.state, selection: selectionForView([{ viewId: 'dots', field: 'dose', kind: 'interval', value: [2, 3] }], 'dots') };
    await f.grid.update(state);
    const selected = await f.assistant.prepareWithMeasurements();
    expect(f.ctx.read().charts[0]?.selections).toMatchObject([{ field: 'dose', value: [2, 3] }]);
    expect(selected.measurements).toMatchObject({ marks: Array.from({ length: 5 }, () => ({ outline: 'none' })) });
    await f.show({ ...f.all, rowIds: f.all.rowIds.slice(0, 3), count: 3, rows: [rows[0]!, { ...rows[1], response: null }, rows[2]!] });
    expect(selected.current()).toBe(false);
    const filtered = await f.assistant.prepareWithMeasurements();
    expect(filtered.measurements).toMatchObject({ charts: [{ omitted: 1 }], marks: [{ measure: 10 }, { measure: 25 }] });
    expect(f.ctx.read().charts[0]?.facets?.panels).toMatchObject([{ id: 'p1', omitted: 1 }]);
    expect(f.emit).not.toHaveBeenCalled();
    f.grid.unmount();
    expect(filtered.current()).toBe(false);
    expect(f.ctx.read().charts).toEqual([]);
    expect((await f.assistant.prepareWithMeasurements()).measurements.ok).toBe(false);
  } finally { await f.close(); }
});

it('retires the entire picture on a late read or a withdrawn scope, even before a second paint', async () => {
  const f = await mount();
  try {
    const old = await f.assistant.prepareWithMeasurements();
    let resolve!: (value: ViewQueryResult) => void;
    f.current.mockReturnValue({ ...f.source, viewQuery: () => new Promise<ViewQueryResult>(r => { resolve = r; }) });
    const pending = f.grid.update(f.state);
    expect(old.current()).toBe(false);
    expect((await f.assistant.prepareWithMeasurements()).measurements.ok).toBe(false);
    f.current.mockReturnValue(f.source);
    await f.show(f.all);
    const fresh = await f.assistant.prepareWithMeasurements();
    expect(fresh.measurements.ok).toBe(true);
    resolve(f.all);
    await pending;
    expect(fresh.current()).toBe(true);
    f.current.mockReturnValue(undefined);
    expect(fresh.current()).toBe(false);
    f.current.mockReturnValue(f.source);
    expect((await f.assistant.prepareWithMeasurements()).measurements.ok).toBe(false);
    expect(f.host.querySelector('.vzf-dot')).toBeNull();
  } finally { await f.close(); }
});

it('bounds the whole grid before paging even when both panels individually fit', async () => {
  const f = await mount();
  try {
    for (const count of [MAX_SCREEN_ROWS, MAX_SCREEN_ROWS + 1]) {
      const data = Array.from({ length: count }, (_, i) => ({
        id: 'k' + i, dose: i, response: i + 1, cohort: i % 2 ? 'A' : 'B',
      }));
      await f.show({ ...f.all, count, rows: data, rowIds: data.map(row => row.id) });
      const page = await f.assistant.prepare().call('chart_context', { chart: 'c1', limit: 1 });
      expect(page).toMatchObject(count === MAX_SCREEN_ROWS
        ? { ok: true, charts: [{ total: count }] }
        : { ok: false, reason: 'context_too_large' });
    }
  } finally { await f.close(); }
});

it('publishes child changes after the whole draw and preserves a panel refusal without borrowing its sibling', async () => {
  const f = await mount({ measured: false });
  try {
    let read!: () => MarkFrame | undefined;
    const changed = vi.fn();
    const outer = facetScreen(f.host, { attach(callback) { read = callback; return vi.fn(); }, changed });
    const panel = { id: 'p1', context: f.ctx };
    const empty = { id: 'p2', context: f.ctx };
    const child = outer.mount(panel);
    const remove = child.attach(() => ({ element: f.host, marks: 'ambiguous', omitted: 0 }));
    child.changed!();
    expect(changed).not.toHaveBeenCalled();
    outer.publish([{ panel: empty, rows: 0, label: 'Empty' }, { panel, rows: 5, label: 'Group' }], f.all, () => true);
    expect(read()?.marks).toBe('ambiguous');
    child.changed!();
    expect(changed).toHaveBeenCalledTimes(2);
    remove();
    expect(read()).toBeUndefined();
    outer.detach();
  } finally { await f.close(); }
});
