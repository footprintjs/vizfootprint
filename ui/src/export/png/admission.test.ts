// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { scatterRenderer, exportView } from '../../index.js';
import { mountedChart, scatterState } from '../stock.coverage.helpers.js';

it('admits PNG only at a positive finite scale and keeps the SVG handle usable on refusal', async () => {
  const session = buildDashboard({ data: { points: { rows: [] } }, actors: { plot: { actor: 'user' } } }).createSession();
  const chart = mountedChart(scatterRenderer);
  try {
    const paint = chart.view.updateForExport({ state: scatterState([{ x: 0, y: 0 }, { x: 1, y: 2 }]),
      provenance: { viewId: 'plot', revision: session.revision, overview: await session.overview() } });
    for (const scale of [0, -1, NaN, Infinity]) {
      await expect(exportView(chart.view, { paint, format: 'png', scale })).rejects.toThrow('scale');
    }
    expect(exportView(chart.view, { paint, format: 'svg' })).toContain('Host provenance');
  } finally { chart.dispose(); }
});

it('refuses a rounded-away or over-budget image before allocating pixels', async () => {
  const session = buildDashboard({ data: { points: { rows: [] } }, actors: { plot: { actor: 'user' } } }).createSession();
  const chart = mountedChart(scatterRenderer);
  try {
    const base = scatterState([{ x: 1, y: 3 }, { x: 2, y: 6 }]);
    for (const [width, height, scale] of [[500, 300, 0.0001], [800, 256, 0.001], [500, 300, 40], [300, 600, 30], [500, 350, 12]] as const) {
      const state = { ...base, size: { width, height } };
      const paint = chart.view.updateForExport({ state, provenance: { viewId: 'plot', revision: session.revision, overview: await session.overview() } });
      await expect(exportView(chart.view, { paint, scale, format: 'png' })).rejects.toThrow('PNG dimensions');
    }
  } finally { chart.dispose(); }
});

it('pins a PNG request before its scale getter replaces the paint and refuses a crossed binding', async () => {
  const session = buildDashboard({ data: { points: { rows: [] } }, actors: { plot: { actor: 'user' } } }).createSession();
  const original = mountedChart(scatterRenderer), other = mountedChart(scatterRenderer);
  try {
    const frame = { state: scatterState([{ x: 1, y: 3 }, { x: 2, y: 6 }]),
      provenance: { viewId: 'plot', revision: session.revision, overview: await session.overview() } };
    let paint = original.view.updateForExport(frame);
    other.view.updateForExport(frame);
    await expect(exportView(other.view, { paint, format: 'png', scale: 1 })).rejects.toThrow('matching chart paint');
    await expect(exportView(original.view, { get paint() { return paint; }, format: 'png',
      get scale() { paint = original.view.updateForExport(frame); return 1; } })).rejects.toThrow('matching chart paint');
    expect(exportView(original.view, { paint, format: 'svg' })).toContain('Host provenance');
  } finally { original.dispose(); other.dispose(); }
});
