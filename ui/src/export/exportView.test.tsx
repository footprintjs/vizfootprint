// @vitest-environment jsdom
import React from 'react';
import { render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { VizScatter, exportView, readViewExport } from '../index.js';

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
  const { container } = render(<VizScatter data={rows.map((row) => ({ ...row, rowIds: [row.id] }))} hover={{ hovered: new Set(['a']), partly: new Set(['a']) }} xField="x" yField="y" width={400} height={230} />);
  const file = exportView({ element: container, overview, revision: session.revision, viewId: 'points' }, { format: 'svg' });
  expect(file).toContain('<circle');
  const titles = [...container.querySelectorAll('circle title')].map((node) => node.textContent);
  expect(titles.some((name) => name?.includes('only in part'))).toBe(true);
  const reopened = new DOMParser().parseFromString(file, 'image/svg+xml');
  expect([...reopened.querySelectorAll('circle title')].map((node) => node.textContent)).toEqual(titles);
  expect((await session.overview()).time.cursor).toBe(overview.time.cursor);
  expect(readViewExport(file)).toMatchObject({ viewId: 'points', revision: session.revision,
    commit: overview.time.cursor, sources: { data: overview.sources.data!.version }, warnings: [] });
});
