// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { createElement } from 'react';
import { VizBar } from '../charts/VizBar.js';
import { describe, expect, it, vi } from 'vitest';
import type { VizToolResult } from 'vizfootprint/agent';
import { createVizScreenContext, type ScreenContextResult } from './screenContext.js';
import { createVizScreenTools, MAX_BYTES } from './screenTools.js';

type Full = Extract<ScreenContextResult, { kind: 'full' }>;
type Delta = Extract<ScreenContextResult, { kind: 'delta' }>;
const scope = 'private grant';
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
function frame(snapshot: string, labels = ['North', 'South', 'West', 'East']) {
  return {
    ok: true as const, snapshot,
    charts: [{ chart: 'c1', title: 'Sales', unit: 'items', omitted: 0 }],
    marks: labels.map((label, index) => ({ mark: snapshot + '-' + index, chart: 'c1', label, measure: index + 1, outline: 'none' as const })),
  };
}

function start(...answers: VizToolResult[]) {
  const call = vi.fn(async (_name: string, _args?: unknown) => answers.shift()!);
  return { call, ...createVizScreenContext({ call }) };
}

// A host (or a retained prompt) needs only the preceding picture and this delta.
function apply(prev: Full, delta: Delta): Full {
  expect(delta.base).toBe(prev.snapshot);
  const marks = delta.markIds.map((mark, i) => {
    const { chart, label, measure, outline } = delta.changes.find(row => row.index === i) ?? prev.marks[i]!;
    return { mark, chart, label, measure, outline };
  });
  return { ...prev, snapshot: delta.snapshot, marks };
}

describe('only a host-confirmed previous picture can shorten a fresh chart read', () => {
  it('prefers a full read for a marginal byte saving on one changed mark', async () => {
    const a = frame('a'.repeat(32), ['A']);
    const b = frame('b'.repeat(32), ['A']);
    const c = frame('c'.repeat(32), ['A']);
    const changed = { ...c, marks: [{ ...c.marks[0]!, outline: 'selected' as const }] };
    const api = start(a, b, changed);
    await api.read({ scope });
    expect(await api.read({ scope, retained: a.snapshot })).toMatchObject({ kind: 'delta', changes: [] });
    expect(await api.read({ scope, retained: b.snapshot })).toEqual({ kind: 'full', ...changed });
  });

  it('sends fresh IDs for stable data and reconstructs changed, reordered, inserted and removed marks', async () => {
    const a = frame('a');
    const b = frame('b');
    const c = frame('c', ['North', 'West', 'South']);
    const d = frame('d', ['North', 'West', 'South', 'East', 'Southwest']);
    const e = frame('e', []);
    const f = { ...d, snapshot: 'f', marks: d.marks.map((row, i) => ({
      ...row, mark: 'f-' + i, ...(i === 1 && { measure: 21, outline: 'selected' as const }),
    })) };
    const api = start(a, b, c, d, f, e);
    let picture = await api.read({ scope }) as Full;
    expect(picture).toEqual({ kind: 'full', ...a });
    for (const next of [b, c, d, f]) {
      const delta = await api.read({ scope, retained: picture.snapshot }) as Delta;
      expect(delta.kind).toBe('delta');
      expect(JSON.stringify(delta)).not.toContain(scope);
      expect(bytes(delta)).toBeLessThan(bytes({ kind: 'full', ...next }));
      if (next === b) expect(delta.changes).toEqual([]);
      picture = apply(picture, delta);
      expect(picture).toEqual({ kind: 'full', ...next });
    }
    expect(await api.read({ scope, retained: picture.snapshot })).toEqual({ kind: 'full', ...e });
    expect(api.call.mock.calls).toEqual(Array(6).fill(['chart_context', {}]));
  });

  it('starts over after compaction, incorrect acknowledgment, changed scope, changed metadata or explicit reset', async () => {
    const other = frame('e');
    other.charts[0]!.omitted = 1;
    const api = start(frame('a'), frame('b'), frame('c'), frame('d'), other, frame('f'));
    expect(await api.read({ scope })).toMatchObject({ kind: 'full' });
    expect(await api.read({ scope })).toMatchObject({ kind: 'full' });
    expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: 'full' });
    const second = 'another private grant';
    const changed = await api.read({ scope: second, retained: 'c' });
    expect(changed).toEqual({ kind: 'full', ...frame('d') });
    expect(await api.read({ scope: second, retained: 'd' })).toEqual({ kind: 'full', ...other });
    api.reset();
    expect(await api.read({ scope: second, retained: 'e' })).toMatchObject({ kind: 'full' });
  });

  it('never sends a delta as large as a full read', async () => {
    const labels = Array.from({ length: 16 }, (_, i) => 'bar ' + i);
    const after = frame('b', labels.reverse());
    const api = start(frame('a', [...labels].reverse()), after);
    await api.read({ scope });
    expect(await api.read({ scope, retained: 'a' })).toEqual({ kind: 'full', ...after });
  });

  it('keeps the envelope within the UTF-8 byte limit, including the full tag', async () => {
    const edge = frame('a');
    const pad = MAX_BYTES - bytes({ kind: 'full', ...edge });
    edge.charts[0]!.title += 'µ'.repeat(Math.floor(pad / 2)) + 'x'.repeat(pad % 2);
    const over = structuredClone(edge);
    over.charts[0]!.title += 'x';
    const api = start(edge, over, frame('b'));
    expect(bytes(await api.read({ scope }))).toBe(MAX_BYTES);
    expect(await api.read({ scope, retained: 'a' })).toEqual({ ok: false, reason: 'context_too_large' });
    expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: 'full' });
  });

  it('drops evidence on invalid scope, refusal, exceptions or unreadable responses', async () => {
    const api = start(frame('a'), frame('b'), { ok: false, reason: 'closed' }, frame('c'),
      { ok: false }, { ok: true }, { ok: true, snapshot: '' }, frame('end'));
    await api.read({ scope });
    for (const bad of ['', null as unknown as string]) {
      expect(await api.read({ scope: bad })).toEqual({ ok: false, reason: 'unavailable' });
    }
    expect(api.call).toHaveBeenCalledTimes(1);
    expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: 'full' });
    expect(await api.read({ scope, retained: 'b' })).toEqual({ ok: false, reason: 'closed' });
    expect(await api.read({ scope, retained: 'b' })).toMatchObject({ kind: 'full' });
    api.call.mockRejectedValueOnce(Error('private'));
    for (let i = 0; i < 4; i++) expect(await api.read({ scope })).toEqual({ ok: false, reason: 'unavailable' });
    expect(await api.read({ scope, retained: 'c' })).toMatchObject({ kind: 'full' });
  });
});

describe('latest snapshot owns all pointing IDs', () => {
  it('isolates mutations and rejects a stale pair, a mixed pair or a point after reset', async () => {
    const source = frame('a');
    const shown = { ok: true, action: 'point_only', display: 'shown', mark: 'b-0' };
    const api = start(source, frame('b'), shown);
    const first = await api.read({ scope }) as Full;
    source.marks[0]!.label = 'changed at source';
    expect(first.marks[0]!.label).toBe('North');
    Object.assign(first.marks[0]!, { label: 'changed by caller' });
    Object.assign(first.charts[0]!, { title: 'changed by caller' });
    const next = await api.read({ scope, retained: 'a' }) as Delta;
    expect(next.changes).toEqual([]);
    Object.assign(next.markIds, { 0: 'a-0' });
    expect(await api.point('a', 'a-0')).toEqual({ ok: false, reason: 'refresh_context' });
    expect(await api.point('b', 'a-0')).toEqual({ ok: false, reason: 'unknown_mark' });
    expect(await api.point('b', 'b-0')).toEqual(shown);
    expect(api.call).toHaveBeenLastCalledWith('point_at_mark', { snapshot: 'b', mark: 'b-0' });
    api.reset();
    expect(await api.point('b', 'b-0')).toEqual({ ok: false, reason: 'refresh_context' });
    expect(api.call).toHaveBeenCalledTimes(3);
  });

  it('rejects overlapping points until the current one completes, then accepts a new point', async () => {
    const shown = { ok: true, display: 'shown' };
    const api = start(frame('a'), shown);
    await api.read({ scope });
    let complete!: (answer: VizToolResult) => void;
    api.call.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    const first = api.point('a', 'a-0');
    expect(await api.point('a', 'a-1')).toEqual({ ok: false, reason: 'busy' });
    expect(api.call).toHaveBeenCalledTimes(2);
    complete(shown);
    expect(await first).toEqual(shown);
    expect(await api.point('a', 'a-1')).toEqual(shown);
    expect(api.call).toHaveBeenCalledTimes(3);
  });

  it('a late point failure cannot release a newer lock or poison the new chain after a read or reset', async () => {
    for (const reset of [false, true]) {
      const api = start(frame('a'), frame('b'), frame('c'));
      await api.read({ scope });
      let failLate!: () => void;
      api.call.mockImplementationOnce(() => new Promise((_, reject) => { failLate = () => reject(Error('late')); }));
      const old = api.point('a', 'a-0');
      if (reset) api.reset();
      expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: reset ? 'full' : 'delta' });
      let complete!: (answer: VizToolResult) => void;
      api.call.mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
      const current = api.point('b', 'b-0');
      failLate();
      expect(await old).toEqual({ ok: false, reason: 'refresh_context' });
      expect(await api.point('b', 'b-1')).toEqual({ ok: false, reason: 'busy' });
      complete({ ok: true, display: 'shown' });
      expect(await current).toEqual({ ok: true, display: 'shown' });
      expect(await api.read({ scope, retained: 'b' })).toMatchObject({ kind: 'delta', base: 'b' });
    }
  });

  it('native stale and throwing pointers retire their baselines', async () => {
    const api = start(frame('a'), { ok: false, reason: 'refresh_context' }, frame('b'), frame('c'));
    await api.read({ scope });
    expect(await api.point('a', 'a-0')).toEqual({ ok: false, reason: 'refresh_context' });
    expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: 'full' });
    api.call.mockRejectedValueOnce(Error('private'));
    expect(await api.point('b', 'b-0')).toEqual({ ok: false, reason: 'unavailable' });
    expect(await api.read({ scope, retained: 'b' })).toMatchObject({ kind: 'full' });
  });

  it('a newer read or reset invalidates earlier pending work, even during a reply copy', async () => {
    const abandoned = frame('a');
    const inspect = vi.fn(() => true);
    Object.defineProperty(abandoned, 'ok', { get: inspect });
    const api = start(abandoned, frame('b'), { ok: true }, frame('c'));
    const slow = api.read({ scope });
    const fast = api.read({ scope: 'second' });
    expect(await slow).toEqual({ ok: false, reason: 'refresh_context' });
    expect(inspect).not.toHaveBeenCalled();
    expect(await fast).toEqual({ kind: 'full', ...frame('b') });
    const pending = api.point('b', 'b-0');
    api.reset();
    expect(await pending).toEqual({ ok: false, reason: 'refresh_context' });
    expect(await api.read({ scope: 'second', retained: 'b' })).toMatchObject({ kind: 'full' });
    const hostile = frame('d');
    Object.defineProperty(hostile.marks[0], 'label', { get() { api.reset(); return 'changed'; } });
    api.call.mockResolvedValueOnce(hostile);
    expect(await api.read({ scope })).toEqual({ ok: false, reason: 'refresh_context' });
  });
});

it('a real VizBar points with fresh delta IDs and refuses the old picture after a change of grant', async () => {
  let revision = 'v1';
  const port = createVizScreenTools({
    charts: [{ viewId: 'sales', field: 'region', title: 'Sales by region', unit: 'items' }],
    revision: () => revision,
  });
  const context = createVizScreenContext(port);
  const emit = vi.fn();
  const view = render(createElement(VizBar, {
    viewId: 'sales', field: 'region', screen: port.bar('sales'), onEmit: emit,
    data: frame('a').marks.map(({ label, measure }) => ({ category: label, count: measure })),
  }));
  const svg = view.container.querySelector('svg')!;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 360, height: 340 }) as DOMRect;
  document.elementFromPoint = () => svg;
  try {
    const first = await context.read({ scope }) as Full;
    const delta = await context.read({ scope, retained: first.snapshot }) as Delta;
    expect(delta.kind).toBe('delta');
    const current = apply(first, delta);
    expect(current.marks[1]!.label).toBe('South');
    expect(current.marks[1]!.mark).not.toBe(first.marks[1]!.mark);
    expect(await context.point(current.snapshot, current.marks[1]!.mark)).toMatchObject({ ok: true, display: 'shown' });
    expect(document.querySelector('.vzf-pointer-note')?.textContent).toContain('South');
    revision = 'v2';
    expect(await context.point(current.snapshot, current.marks[1]!.mark)).toEqual({ ok: false, reason: 'refresh_context' });
    expect(await context.read({ scope, retained: current.snapshot })).toMatchObject({ kind: 'full' });
    expect(emit).not.toHaveBeenCalled();
  } finally {
    port.dispose();
    view.unmount();
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
  }
});

it('checks both held IDs and forwards the ordered pair with the actual per-mark result', async () => {
  const outcome = { ok: false, reason: 'stopped', points: [{ display: 'shown' }, { display: 'not_attempted' }] };
  const api = start(frame('a'), outcome, frame('b'));
  await api.read({ scope });
  expect(await api.point('a', 'a-0', 'a-0')).toEqual({ ok: false, reason: 'bad_arguments' });
  expect(await api.point('a', 'a-0', 'other')).toEqual({ ok: false, reason: 'unknown_mark' });
  expect(await api.point('a', 'other', 'a-0')).toEqual({ ok: false, reason: 'unknown_mark' });
  expect(api.call).toHaveBeenCalledTimes(1);
  expect(await api.point('a', 'a-0', 'a-1')).toEqual(outcome);
  expect(api.call).toHaveBeenLastCalledWith('point_at_mark', { snapshot: 'a', mark: 'a-0', secondMark: 'a-1' });
  expect(await api.read({ scope, retained: 'a' })).toMatchObject({ kind: 'full' });
});
