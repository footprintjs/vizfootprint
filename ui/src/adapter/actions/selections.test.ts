// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { createSessionView, pollingSource, type RawPollState } from '../sessionView.js';
import { RAW } from '../sessionView.coverage.helpers.js';

describe('SET-1 — emit(match), clear, clearAll, setPolarity', () => {
  const STATE: RawPollState = {
    ...RAW,
    activeSelections: [
      { viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' },
      { viewId: 'scatter', field: 'price', kind: 'interval', value: [40, 60] },
      { viewId: 'heatmap', field: 'price × category', kind: 'cell', value: [[100, 150], 'Formal'], fields: ['price', 'category'] },
      { viewId: 'map', field: 'region', kind: 'match', value: { values: ['North', 'South'], exclude: true } },
      { viewId: 'line', field: 'date', kind: 'point', value: '2026-05-01' },
      // a cleared clause never reaches the fold — it is here so the doors can prove they skip one, and
      // `null` is its ONE spelling now, whatever the kind (src/session/README.md, beside law 6)
      { viewId: 'cleared', field: 'region', kind: 'match', value: null },
    ],
  };
  function fetchOf(state: RawPollState) {
    const posts: Record<string, unknown>[] = [];
    const impl = vi.fn(async (url: string, init?: RequestInit) => {
      if (!init || init.method !== 'POST') return { ok: true, json: async () => state } as unknown as Response;
      posts.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    });
    return { impl: impl as unknown as typeof fetch, posts };
  }
  it('emit(match) posts the select verb\'s values form — polarity only when excluding, null to clear', async () => {
    const { impl, posts } = fetchOf(RAW);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.emit('bar', { rawValue: { values: ['Formal', 'Party'] }, encoding: { kind: 'match', field: 'category' } });
    await view.emit('bar', { rawValue: { values: ['Formal'], exclude: true }, encoding: { kind: 'match', field: 'category' } }, 'all but Formal');
    await view.emit('bar', { rawValue: null, encoding: { kind: 'match', field: 'category' } });
    expect(posts[0]).toEqual({ verb: 'select', viewId: 'bar', field: 'category', values: ['Formal', 'Party'] });
    expect(posts[1]).toEqual({ verb: 'select', viewId: 'bar', field: 'category', values: ['Formal'], exclude: true, intent: 'all but Formal' });
    expect(posts[2]).toEqual({ verb: 'select', viewId: 'bar', field: 'category', values: null });
    view.dispose();
  });
  it('clear(viewId) is kind-faithful: a point clears with NO value on the wire, an interval with range null, a cell with values null, a match with values null; an unknown view is a no-op', async () => {
    const { impl, posts } = fetchOf(STATE);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.clear('bar');
    await view.clear('scatter', 'let go of the brush');
    await view.clear('heatmap');
    await view.clear('map');
    await view.clear('nowhere');
    expect(posts).toEqual([
      { verb: 'select', viewId: 'bar', field: 'category', value: null }, // a reason only when one was given
      { verb: 'filter', viewId: 'scatter', field: 'price', range: null, intent: 'let go of the brush' },
      { verb: 'select', viewId: 'heatmap', fields: ['price', 'category'], values: null },
      { verb: 'select', viewId: 'map', field: 'region', values: null },
    ]);
    // the cleared point says `null` ON THE WIRE — one spelling for every kind, and the only one a
    // JSON body carries at all (an `undefined` would be dropped and arrive as a missing key)
    view.dispose();
  });
  it('emit(neighbourhood) posts the select verb\'s SEED form, and clear names the first endpoint with a null seed', async () => {
    const walking: RawPollState = {
      ...STATE,
      activeSelections: [
        ...STATE.activeSelections!,
        { viewId: 'net~edges', field: 'source ↔ target', kind: 'neighbourhood', value: { seed: 'flu', derivation: 'ego', hops: 1, ids: ['flu', 'cold'] }, fields: ['source', 'target'] },
      ],
    };
    const { impl, posts } = fetchOf(walking);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    // the chart asks a QUESTION — one seed on one endpoint column; the session walks and answers
    await view.emit('net~edges', { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } });
    await view.emit('net~edges', { rawValue: null, encoding: { kind: 'neighbourhood', field: 'source' } }, 'let the neighbourhood go');
    // a walk clears by naming its FIRST endpoint with a null seed (the library's own `clearAction`)
    await view.clear('net~edges');
    expect(posts).toEqual([
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu' },
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: null, intent: 'let the neighbourhood go' },
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: null },
    ]);
    view.dispose();
  });
  it('emit(neighbourhood) carries WHICH walk through UNREAD (protocol 1.4) — the chart asks, the session judges', async () => {
    const { impl, posts } = fetchOf(STATE);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.emit('net~edges', { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source', walk: { derivation: 'path', to: 'strep' } } }, 'how flu reaches strep');
    await view.emit('net~edges', { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source', walk: { derivation: 'ego', hops: 2 } } }, 'two hops');
    // and an emission with NO walk posts the byte-identical act a 1.3 renderer always posted — no `walk` key at all
    await view.emit('net~edges', { rawValue: 'flu', encoding: { kind: 'neighbourhood', field: 'source' } }, 'one hop');
    expect(posts).toEqual([
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', walk: { derivation: 'path', to: 'strep' }, intent: 'how flu reaches strep' },
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', walk: { derivation: 'ego', hops: 2 }, intent: 'two hops' },
      { verb: 'select', viewId: 'net~edges', field: 'source', seed: 'flu', intent: 'one hop' },
    ]);
    view.dispose();
  });
  it('clearAll clears every live selection in one act: one post naming each view the screen shows', async () => {
    const { impl, posts } = fetchOf(STATE);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.clearAll();
    expect(posts).toEqual([{ verb: 'select', viewId: 'selections:clear', clear: ['bar', 'scatter', 'heatmap', 'map', 'line', 'cleared'] }]);
    await view.clearAll('start over');
    expect(posts[1]).toEqual({ ...posts[0], intent: 'start over' });
    view.dispose();
  });
  it('setPolarity flips a point (as a one-value set) or a match; an interval, a cell, a CLEARED clause and an unknown view are no-ops', async () => {
    const { impl, posts } = fetchOf(STATE);
    const view = createSessionView(pollingSource({ fetchImpl: impl }));
    await view.refresh();
    await view.setPolarity('bar', true);
    await view.setPolarity('map', false);
    await view.setPolarity('map', false, 'keep the north and south');
    await view.setPolarity('scatter', true);
    await view.setPolarity('heatmap', true);
    await view.setPolarity('line', true);
    await view.setPolarity('cleared', true);
    await view.setPolarity('nowhere', true);
    expect(posts).toEqual([
      { verb: 'select', viewId: 'bar', field: 'category', values: ['Formal'], exclude: true },
      { verb: 'select', viewId: 'map', field: 'region', values: ['North', 'South'] },
      { verb: 'select', viewId: 'map', field: 'region', values: ['North', 'South'], intent: 'keep the north and south' },
      { verb: 'select', viewId: 'line', field: 'date', values: ['2026-05-01'], exclude: true },
    ]);
    view.dispose();
  });
});
