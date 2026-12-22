// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { VizMap, type GeoFeatureCollection } from '../VizMap.js';
import { REGION_WITHOUT_ROWS, REGION_WITH_SEVERAL_KEYS, regionPress } from './press.js';

afterEach(cleanup);

it.each([
  ['the text name where the rows are text', 'North', [{ region: 'North' }], [], { value: 'North' }],
  ['a text name with no row, on a map of text', 'South', [{ region: 'North' }], [], { value: 'South' }],
  ['the key beside the name', '0', [{ region: '0', cell: 0 }], [], { value: 0 }],
  ['the held key after its rows were filtered away', '7', [{ region: '8', cell: 8 }], [7], { value: 7 }],
  ['nothing for a region the rows do not name', '7', [{ region: '8', cell: 8 }], [8], { note: REGION_WITHOUT_ROWS }],
  ['the name, with no rows and nothing held', 'false', [], [], { value: 'false' }],
  ['the kind of key held, with no rows left', 'false', [], [true], { value: false }],
  ['the number held keys say it is', '8', [], [7], { value: 8 }],
  ['the text held keys say it is', '8', [], ['7'], { value: '8' }],
  ['a held key again, with no rows left', '7', [], [7, 'oak'], { value: 7 }],
  ['nothing for a name that is no key of the held kind', 'oak', [], [7], { note: REGION_WITHOUT_ROWS }],
  ['nothing for a region with two keys', '7', [{ region: '7', cell: 7 }, { region: '7' }], [], { note: REGION_WITH_SEVERAL_KEYS }],
] as const)('sends %s', (_name, region, rows, held, sent) => {
  expect(regionPress(region, rows.map(row => ({ ...row, value: 1 })), held)).toEqual(sent);
});

it('says why a press on a region with no rows selected nothing', () => {
  const geo: GeoFeatureCollection = { type: 'FeatureCollection', features: [7, 8].map(name => ({
    type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[name, 0], [name + 1, 0], [name, 1], [name, 0]]] },
  })) };
  const onEmit = vi.fn();
  const { container } = render(<VizMap geo={geo} regionField="zone" data={[{ region: '7', cell: 7, value: 2 }]} onEmit={onEmit} />);
  fireEvent.click(container.querySelector('[data-region="8"]')!);
  expect(onEmit).not.toHaveBeenCalled();
  expect(document.querySelector('.vzf-live-region')!.textContent!.trim()).toBe(REGION_WITHOUT_ROWS);
  fireEvent.click(container.querySelector('[data-region="7"]')!);
  expect(onEmit).toHaveBeenCalledWith({ rawValue: 7, encoding: { kind: 'point', field: 'zone' } });
});
