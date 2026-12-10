// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { exportView, readChartCsv, scatterRenderer } from '../../index.js';
import { mountedChart, scatterState } from '../stock.coverage.helpers.js';

it('draws temporal source cells at their instants and exports only the original numeric coordinates', async () => {
  const days = ['2025-01-02', '2025-01-10', '2025-02-01'];
  const dates = days.map((x, y) => ({ x, y }));
  const epochs = dates.map(({ x, y }) => ({ x: Date.parse(x), y }));
  const chart = mountedChart(scatterRenderer);
  try {
    for (const table of ['dates', 'epochs'] as const) {
      const session = buildDashboard({ defaultTable: table, actors: { plot: { actor: 'user' } },
        data: { [table]: { source: { via: 'inline', format: 'rows', at: table === 'dates' ? dates : epochs } } } }).createSession();
      const grant = Symbol();
      const window = await session.viewQuery({ table, viewId: 'plot', columns: ['x', 'y'] });
      if (!window.ok || !window.version) throw new Error('Expected versioned rows');
      const overview = await session.overview();
      const state = scatterState(window.rows);
      const paint = chart.view.updateForExport({
        state: table === 'dates' ? { ...state, frame: { x: { mode: 'shared', basis: 'table', guide: 'merged',
          scale: 'temporal', domain: [days[0]!, days[2]!] } } } : state,
        provenance: { viewId: 'plot', revision: session.revision, overview },
        csv: { table, version: window.version, grant, currentGrant: () => grant },
      });
      const positions = Array.from(chart.element.querySelectorAll('circle.vzf-dot'), dot => Number(dot.getAttribute('cx')));
      expect(positions).toHaveLength(3);
      const [first, middle, last] = positions as [number, number, number];
      expect(last).toBeGreaterThan(first);
      expect((middle - first) / (last - first)).toBeCloseTo(8 / 30);
      const save = () => exportView(chart.view, { paint, format: 'csv' });
      if (table === 'dates') {
        expect(save).toThrow('supported scatter projection');
      } else {
        expect(readChartCsv(save()).body).toBe(['x,y', ...epochs.map(({ x, y }) => `${x},${y}`)].join('\n'));
      }
    }
  } finally { chart.dispose(); }
});
