// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/def';
import { createPointIndex } from 'vizfootprint/interaction';
import { createSessionView, sessionSource, useViewInteractions } from '../../adapter/index.js';
import { bindPickCells } from '../../contract/pickCells.js';
import { VizScatter } from '../VizScatter.js';
import { outlineIds } from './selection.js';
import { RowOutlines } from './outlines.js';

it.each([1, '1'])('withholds ambiguous selection outlines for the typed key %j', async (id) => {
  const rows = [{ id: 1, x: 1, y: 1 }, { id: '1', x: 2, y: 2 }];
  const session = buildDashboard({
    data: { readings: { rows, key: 'id' } },
    actors: { dots: { actor: 'user' } },
    encodings: [{ viewId: 'dots', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  const data = rows.map(({ x, y }) => ({ id: 'mark-' + x, x, y, rowIds: ['1'] }));
  const cells = bindPickCells({ createIndex: createPointIndex, field: 'id' }, rows)!.cells;
  function Board({ readOnly = false }: { readOnly?: boolean }) {
    const { chart } = useViewInteractions(view, 'dots', {
      nearby: { createIndex: createPointIndex, field: 'id', cells }, readOnly,
    });
    return <VizScatter {...chart} data={data} width={500} height={300} />;
  }
  const app = render(<Board />);
  await act(async () => {
    await view.emit('dots', { encoding: { kind: 'match', field: 'id' }, rawValue: { values: [id] } });
  });
  expect(view.getState().selections[0]?.value).toEqual({ values: [id] });
  expect(app.container.querySelectorAll('.vzf-dot')).toHaveLength(2);
  expect(app.container.querySelectorAll('circle[r="6"]')).toHaveLength(0);
  app.rerender(<Board readOnly />);
  expect(app.container.querySelectorAll('circle[r="6"]')).toHaveLength(0);
  expect(session.log.records).toHaveLength(1);
  app.unmount();
  view.dispose();
});

it('checks the entire key set and stops painting at 256 visible marks', () => {
  expect(outlineIds(['A', 1], () => ['A', 1])).toEqual(['A', '1']);
  expect(outlineIds(['A', 1])).toEqual([]);
  expect(outlineIds(['A'], () => [])).toEqual([]);
  expect(outlineIds([Number.NaN])).toEqual([]);
  const points = Array.from({ length: 300 }, (_, i) =>
    ({ id: String(i), x: i, y: 2, rowIds: i < 3 ? ['other'] : ['A'] }));
  const app = render(<svg><RowOutlines ids={['A']} read={() => points}
    plot={{ left: 2, top: 0, right: 299, bottom: 4 }} /></svg>);
  const rings = app.container.querySelectorAll('circle');
  expect(rings).toHaveLength(256);
  expect(rings[0]!.getAttribute('cx')).toBe('3');
  app.unmount();
});

it('never outlines a nonkey match from a different row, including read-only replay', async () => {
  const rows = [{ id: 'a', region: 'b', x: 1, y: 1 }, { id: 'b', region: 'a', x: 2, y: 2 }];
  const session = buildDashboard({
    data: { readings: { rows, key: 'id' } },
    actors: { dots: { actor: 'user' } },
    encodings: [{ viewId: 'dots', chartKind: 'scatter', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } }],
  }).createSession();
  const view = createSessionView(sessionSource(session), { as: 'user' });
  await view.refresh();
  await view.emit('dots', { encoding: { kind: 'match', field: 'region' }, rawValue: { values: ['a'] } });
  expect(await session.selectedRows()).toEqual([rows[1]]);
  const data = rows.map(({ id, x, y }) => ({ id, x, y, rowIds: [id] }));
  function Board({ readOnly = false }: { readOnly?: boolean }) {
    const { chart, selection } = useViewInteractions(view, 'dots', {
      nearby: { createIndex: createPointIndex, field: 'region' }, readOnly,
    });
    expect(selection.rowOutline).toBeUndefined();
    return <VizScatter {...chart} data={data} width={500} height={300} />;
  }
  const app = render(<Board />);
  expect(app.container.querySelector('circle[r="6"]')).toBeNull();
  app.rerender(<Board readOnly />);
  expect(app.container.querySelector('circle[r="6"]')).toBeNull();
  app.unmount();
  view.dispose();
});
