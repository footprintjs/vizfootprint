// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboardAsync } from 'vizfootprint/def';
import { exportFromSession } from 'vizfootprint/session';
import { exportView, readChartCsv, scatterRenderer, type ChartPaint } from '../../index.js';
import { mountedChart, scatterState } from '../stock.coverage.helpers.js';

it('exports the filtered paint at its own edition and discloses the available edition at a historical cursor', async () => {
  let edition = { version: 'first', rows: [
    { key: 'private-a', t: 10, v: 7, group: 'keep' }, { key: 'private-b', t: 20, v: 9, group: 'other' },
  ] };
  const dashboard = await buildDashboardAsync({ defaultTable: 'points', actors: { plot: { actor: 'user' }, chooser: { actor: 'user' } },
    data: { points: { key: 'key', source: { format: 'rows', via: 'host', at: 'fixture' } } },
  }, { sources: [{ via: 'host', open: async () => ({ capabilities: { live: false, pushdown: false },
    snapshot: async () => ({ ...edition, retrievedAt: '2026-01-01T00:00:00Z' }), close: async () => {} }) }] });
  const session = dashboard.createSession();
  const select = (value: string) => session.dispatch({ verb: 'select', viewId: 'chooser', field: 'group', value,
    cause: { requestedBy: 'user', computedBy: 'user', intent: 'choose a group' } });
  const chart = mountedChart(scatterRenderer);
  const key = Symbol();
  const query = { viewId: 'plot', table: 'points', columns: ['t','v'] };
  const update = async () => {
    const window = await session.viewQuery(query);
    const overview = await session.overview({ rowCounts: true });
    if (!window.ok || window.version === null || window.cursor !== overview.time.cursor) throw new Error('Missing coherent window');
    return chart.view.updateForExport({
      state: { ...scatterState(window.rows), encodings: { x: 't', y: 'v' }, fieldLabels: [{ field: 't', label: 'Time' }] },
      provenance: { viewId: 'plot', revision: session.revision, overview },
      csv: { table: 'points', version: window.version, grant: key, currentGrant: () => key },
    });
  };
  const save = (paint: ChartPaint) => readChartCsv(exportView(chart.view, { format: 'csv', paint }));
  try {
    await select('keep');
    const start = session.cursor();
    const first = await update();
    expect(save(first)).toMatchObject({ body: 'Time,v\n10,7', record: { commit: start, sources: { points: 'first' } } });
    const sheet = await exportFromSession(session, { ...query, format: 'csv' });
    expect(sheet.ok && sheet.body).toBe('t,v,key\n10,7,private-a');
    edition = { version: 'second', rows: [{ key: 'private-c', t: 50, v: 4, group: 'keep' }] };
    await dashboard.refresh(['points']);
    expect(save(first).body).toBe('Time,v\n10,7');
    await select('other');
    expect(save(await update()).body).toBe('Time,v');
    expect(() => save(first)).toThrow('paint');
    session.seek(start!);
    const read = save(await update());
    expect(read).toMatchObject({ body: 'Time,v\n50,4', record: { commit: start, sources: { points: 'second' },
      warnings: ['points: not judged (data-replaced)'] } });
    expect(session.cursor()).toBe(start);
  } finally { chart.dispose(); }
});
