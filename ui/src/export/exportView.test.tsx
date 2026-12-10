// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { scatterRenderer, exportView, readViewExport } from '../index.js';

import { mountedChart, scatterState } from './stock.coverage.helpers.js';

it('exports the painted scatter with the source version and selected commit it was drawn at', async () => {
  const rows = [{ id: 'a', x: 1, y: 3 }, { id: 'b', x: 2, y: 5 }];
  const session = buildDashboard({
    data: { data: { source: { format: 'rows', via: 'inline', at: rows } } },
    defaultTable: 'data', actors: { points: { actor: 'user' } },
  }).createSession();
  await session.dispatch({ verb: 'select', viewId: 'points', field: 'x', value: 1,
    cause: { requestedBy: 'user', computedBy: 'user', intent: 'pick first point' } });
  const overview = await session.overview();
  expect(overview.time.cursor).toEqual(expect.any(String));
  const { element: container, view, dispose } = mountedChart(scatterRenderer, 'points');
  const paint = view.updateForExport({ state: { ...scatterState(rows), hover: ['a'], hoverPartly: ['a'] },
    provenance: { overview, revision: session.revision, viewId: 'points' } });
  const file = exportView(view, { format: 'svg', paint });
  expect(file).toContain('<circle');
  const titles = [...container.querySelectorAll('circle title')].map((node) => node.textContent);
  expect(titles.some((name) => name?.includes('only in part'))).toBe(true);
  const reopened = new DOMParser().parseFromString(file, 'image/svg+xml');
  expect([...reopened.querySelectorAll('circle title')].map((node) => node.textContent)).toEqual(titles);
  expect((await session.overview()).time.cursor).toBe(overview.time.cursor);
  expect(readViewExport(file)).toMatchObject({ viewId: 'points', revision: session.revision,
    commit: overview.time.cursor, sources: { data: overview.sources.data!.version }, warnings: [] });
  dispose();
});
