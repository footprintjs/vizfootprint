// @vitest-environment jsdom
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { buildDashboard } from 'vizfootprint/agent';
import { Dot, Layer, Plot, createRecordLinks } from '../index.js';
import { VizBar, VizMap, createSessionView, sessionSource, type GeoFeatureCollection } from '../../index.js';
import { pointEmission } from '../../primitives/index.js';

afterEach(cleanup);

const rows = [
  { id: 'RK', label: 'RAK', region: 'Ras Al Khaimah', count: 4 },
  { id: 'AJ', label: 'Ajman', region: 'Ajman', count: 6 },
];
const geo: GeoFeatureCollection = {
  type: 'FeatureCollection',
  features: rows.map(({ region }, x) => ({
    type: 'Feature', properties: { name: region },
    geometry: { type: 'Polygon', coordinates: [[[x, 0], [x+1, 0], [x, 1], [x, 0]]] },
  })),
};

it('shares identity across a custom dot, map and bar, committing only on activation and replaying the same selection', async () => {
  const links = createRecordLinks();
  const session = buildDashboard({
    meta: { title: 'Institutions' },
    data: { counts: { key: 'id', rows } },
    defaultTable: 'counts',
    actors: { areas: { actor: 'user' } },
    encodings: [{ viewId: 'areas', chartKind: 'bar', channels: ['category'], initial: { category: 'id' } }],
  }).createSession();
  const store = createSessionView(sessionSource(session), { as: 'user' });
  await store.refresh();
  let write: Promise<unknown> | undefined;
  const draw = () => {
    const key = store.getState().selections[0]?.value;
    const selected = rows.find(row => row.id === key);
    return <>
      <Plot id="figures" title="Counts" width={320} height={180} keyField="id" data={rows}>
        <Layer id="areas" unit="listings" category="label" value="count" selectedKey={selected?.id}
          recordRef={id => links.bind('dot', id)}
          onSelect={id => { write = store.emit('areas', pointEmission('id', id)); }}>
          <Dot/>
        </Layer>
      </Plot>
      <VizBar selected={selected?.label} recordRef={row => links.bind('bar', row.rowIds?.[0])}
        data={rows.map(({ label, id, count }) => ({ category: label, rowIds: [id], count }))}/>
      <VizMap regionField="region" geo={geo} selected={selected?.region}
        recordRef={name => links.bind('map', rows.find(row => row.region === name)?.id)}
        data={rows.map(({ region, count }) => ({ region, value: count }))}/>
    </>;
  };
  const view = render(draw());
  const dot = (name: string) => within(view.getByRole('group', { name: 'Counts' })).getByRole('button', { name: new RegExp(name+' ·') });
  const marked = (attr: string) => view.container.querySelectorAll('['+attr+']');
  dot('RAK').focus();
  expect(marked('data-vzf-preview')).toHaveLength(3);
  expect(links.point('map', 'AJ')).toBe(true);
  expect(marked('data-vzf-preview')).toHaveLength(3);
  expect(session.log.records).toHaveLength(0);
  fireEvent.keyDown(dot('RAK'), { key: 'Enter' });
  expect(await write).toMatchObject({ ok: true });
  expect(session.log.records).toHaveLength(1);
  const first = session.cursor()!;
  view.rerender(draw());
  expect(marked('aria-pressed="true"')).toHaveLength(3);
  fireEvent.click(dot('Ajman'));
  expect(await write).toMatchObject({ ok: true });
  view.rerender(draw());
  expect(dot('Ajman').getAttribute('aria-pressed')).toBe('true');
  await store.seek(first);
  view.rerender(draw());
  expect(session.log.records).toHaveLength(2);
  expect(session.cursor()).toBe(first);
  expect(dot('RAK').getAttribute('aria-pressed')).toBe('true');
  expect(marked('aria-pressed="true"')).toHaveLength(3);
  links.dispose();
});
