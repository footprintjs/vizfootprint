// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { createRecordLinks, Dot, Layer, Plot, type RecordKey } from '../index.js';
import { VizBar, VizMap, type GeoFeatureCollection } from '../../index.js';
import type { MarkFrame, MarkScreen } from '../../contract/locate.js';

const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: [
  { type: 'Feature', properties: { name: 'Ras Al Khaimah' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
] };
afterEach(cleanup);

it('keeps a cue when the host displays the hovered key and clears on actual withdrawal', () => {
  let links: ReturnType<typeof createRecordLinks>;
  const changes = vi.fn();
  let read: () => MarkFrame | undefined;
  const screen: MarkScreen = { attach(reader) { read = reader; return () => {}; } };
  function Dashboard({ map = true, count = 4, enabled = true }) {
    const [hover, setHover] = useState<RecordKey | null>(null);
    const [owner] = useState(() => createRecordLinks({
      onChange(key) { changes(key); setHover(key); },
    }));
    links = owner;
    return <>
      <output>{hover ?? 'none'}</output>
      <VizBar data={[{ category: 'RAK', count }]} markScreen={screen}
        recordRef={() => enabled ? owner.bind('bars', 'RK') : undefined}/>
      {map && <VizMap geo={geo} regionField="name" data={[{ region: 'Ras Al Khaimah', value: count }]}
        recordRef={() => owner.bind('map', 'RK')}/>}
      <Plot id="people" title="Region" width={280} height={150} keyField="id" data={[{ id: 'RK', area: 'North', count }]}>
        <Layer id="amount" unit="people" category="area" value="count" recordRef={key => owner.bind('dot', key)}>
          <Dot/>
        </Layer>
      </Plot>
    </>;
  }
  const view = render(<Dashboard/>);
  const cues = () => view.container.querySelectorAll('[data-vzf-preview]');
  const status = () => view.getByRole('status').textContent;
  fireEvent.focusIn(view.getByRole('button', { name: /select RAK/ }));
  expect(status()).toBe('RK');
  expect(cues()).toHaveLength(3);
  view.rerender(<Dashboard/>);
  expect(changes.mock.calls).toEqual([['RK']]);
  expect(cues()).toHaveLength(3);
  expect(read!()?.marks).toMatchObject([{ measure: 4 }]);
  view.rerender(<Dashboard map={false}/>);
  expect(cues()).toHaveLength(0);
  expect(status()).toBe('none');
  act(() => { links!.point('dot', 'RK'); });
  expect(cues()).toHaveLength(2);
  view.rerender(<Dashboard map={false} count={6}/>);
  expect(status()).toBe('none');
  expect(cues()).toHaveLength(0);
  expect(read!()?.marks).toMatchObject([{ measure: 6 }]);
  act(() => { links!.point('dot', 'RK'); });
  expect(cues()).toHaveLength(2);
  view.rerender(<Dashboard map={false} enabled={false} count={6}/>);
  expect(status()).toBe('none');
  expect(cues()).toHaveLength(0);
  act(() => { links!.point('dot', 'RK'); });
  expect(cues()).toHaveLength(1);
  act(() => links!.dispose());
  expect(status()).toBe('none');
  expect(cues()).toHaveLength(0);
});

it('keeps unrelated host callbacks independent and detaches an old story binding on replacement', () => {
  const prior = vi.fn(), next = vi.fn();
  const renderMap = (show: typeof prior) =>
    <VizMap geo={geo} regionField="name" data={[{ region: 'Ras Al Khaimah', value: 4 }]}
      recordRef={() => show}/>;
  const view = render(renderMap(prior));
  const area = view.container.querySelector('path');
  expect(prior).toHaveBeenCalledWith(area, undefined);
  view.rerender(renderMap(next));
  expect(prior).toHaveBeenLastCalledWith(null, undefined);
  expect(next).toHaveBeenCalledWith(area, undefined);
  view.unmount();
  expect(next).toHaveBeenLastCalledWith(null, undefined);
});
