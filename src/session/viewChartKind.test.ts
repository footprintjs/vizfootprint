/**
 * `ViewInfo.chartKind` — which chart is which kind, as the definition declares it.
 *
 * | case                                           | `views[i].chartKind`                    |
 * |------------------------------------------------|-----------------------------------------|
 * | a view whose encoding declares a kind          | that string, verbatim                   |
 * | two views of one kind                          | the same string on both                 |
 * | a view with no encoding                        | absent (no key), never guessed          |
 * | a frame over layers                            | the frame's own declared kind; each     |
 * |                                                | layer keeps its own on `layers[]`       |
 * | after a rebind, a seek, a refresh of the rows  | unchanged: it is the definition's       |
 *
 * The oracle is the definition itself, read by hand here, and `defFeatures` (the card's reading of
 * the same key) — the overview must agree with both.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, defFeatures } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import { makeNetworkDef } from '../def/network.fixture.js';
import { makeDashboardDef } from './dashboard.fixture.js';

const cause = { requestedBy: 'user' as const, computedBy: 'user' as const };

/** The kind each view declares, read off the definition by hand — `undefined` where it declares no encoding. */
function declaredKinds(def: DashboardDef): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const viewId of Object.keys(def.actors)) out[viewId] = def.encodings?.find((e) => e.viewId === viewId)?.chartKind;
  return out;
}

async function servedKinds(def: DashboardDef): Promise<Record<string, string | undefined>> {
  const o = await buildDashboard(def).createSession().overview();
  return Object.fromEntries(o.views.map((v) => [v.viewId, v.chartKind]));
}

describe('views[].chartKind', () => {
  it('says the declared kind for each view with an encoding, and has no key on a view without one', async () => {
    const def = makeDashboardDef();
    const o = await buildDashboard(def).createSession().overview();
    expect(Object.fromEntries(o.views.map((v) => [v.viewId, v.chartKind]))).toEqual(declaredKinds(def));
    expect(declaredKinds(def)).toEqual({ scatter: 'point', bar: 'bar', cluster: undefined, display: undefined });
    for (const view of o.views) expect('chartKind' in view, view.viewId).toBe(declaredKinds(def)[view.viewId] !== undefined);
  });

  it('agrees with the card (`defFeatures`) on every view of every fixture', async () => {
    for (const def of [makeDashboardDef(), makeNetworkDef()]) {
      const dashboard = buildDashboard(def);
      const card = Object.fromEntries(defFeatures(dashboard).views.map((v) => [v.viewId, v.chartKind]));
      expect(await servedKinds(def)).toEqual(card);
    }
  });

  it('three charts of one kind each say it, so only id and label tell them apart', async () => {
    const base = makeDashboardDef();
    const def: DashboardDef = {
      ...base,
      actors: { ...base.actors, h1: { actor: 'user', label: 'Price' }, h2: { actor: 'user', label: 'Rating' }, h3: { actor: 'user' } },
      encodings: [
        ...(base.encodings ?? []),
        { viewId: 'h1', chartKind: 'histogram', channels: ['x'], initial: { x: 'price' } },
        { viewId: 'h2', chartKind: 'histogram', channels: ['x'], initial: { x: 'rating' } },
        { viewId: 'h3', chartKind: 'histogram', channels: ['x'], initial: { x: 'price' } },
      ],
    };
    const o = await buildDashboard(def).createSession().overview();
    const histograms = o.views.filter((v) => v.chartKind === 'histogram').map((v) => [v.viewId, v.label]);
    expect(histograms).toEqual([['h1', 'Price'], ['h2', 'Rating'], ['h3', undefined]]);
  });

  it('a frame over layers says its own kind; each layer keeps its own on `layers`', async () => {
    const o = await buildDashboard(makeNetworkDef()).createSession().overview();
    const net = o.views.find((v) => v.viewId === 'net')!;
    expect(net.chartKind).toBe('network');
    expect(net.layers?.map((l) => [l.layerId, l.chartKind])).toEqual([['nodes', 'point'], ['edges', 'line']]);
  });

  it('a rebind, a selection and a seek back do not move it: it is the definition, not the position', async () => {
    const s = buildDashboard(makeDashboardDef()).createSession();
    const kinds = async () => (await s.overview()).views.map((v) => v.chartKind);
    const before = await kinds();
    expect((await s.dispatch({ verb: 'reencode', viewId: 'scatter', channel: 'x', field: 'rating', cause })).ok).toBe(true);
    expect((await s.dispatch({ verb: 'select', viewId: 'bar', field: 'category', value: 'Formal', cause })).ok).toBe(true);
    expect(await kinds()).toEqual(before);
    s.seek(s.log.records[0]!.id);
    expect(await kinds()).toEqual(before);
  });
});
