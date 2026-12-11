// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type { RecordedFinding } from 'vizfootprint/session';
import { VizLine } from '../charts/VizLine.js';
import { VizMap, type GeoFeature } from '../charts/VizMap.js';
import { ChartFindings } from './ChartFindings.js';

beforeEach(() => {
  vi.spyOn(SVGElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 520, 340));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mark = (id: string, field: string, value: string | number): RecordedFinding =>
  ({ id, actor: 'agent', kind: 'marks', field, value, label: id });

it('outlines the matching observation only within its own line section', () => {
  const findings = [mark('first', 'score', 2), mark('later', 'score', 4), mark('both', 'day', 0), mark('missing', 'score', 8)];
  const { container } = render(<ChartFindings findings={findings}>
    <VizLine data={[{ at: 0, value: 0 }, { at: 0, value: 2 }, { at: NaN, value: 8 }, { at: 0, value: 4 }]}
      dateField="day" valueField="score" width={520} height={340}/>
  </ChartFindings>);
  const dots = [...container.querySelectorAll('.vzf-line-dot')];
  expect(dots.map(dot => dot.textContent)).toEqual(['0 · mean score 1 (2 rows)', '0 · mean score 4 (1 row)']);
  const y = dots.map(dot => Number(dot.getAttribute('cy')));
  const outlines = (id: string) => [...container.querySelectorAll(`[data-annotation-id="${id}"] ellipse`)]
    .map(dot => Number(dot.getAttribute('cy')));
  expect(outlines('first')).toEqual([y[0]]);
  expect(outlines('later')).toEqual([y[1]]);
  expect(outlines('both')).toEqual(y);
  expect(outlines('missing')).toEqual([]);
  expect(container.textContent).toContain('missing No placement on this chart.');
});

it('keeps the finding and the press on the same surviving unnamed map region', () => {
  const region = (start: number): GeoFeature => ({ type: 'Feature', properties: {},
    geometry: { type: 'Polygon', coordinates: [[[start, 0], [1, 0], [1, 1], [0, 1], [start, 0]]] } });
  const findings = [mark('gone', 'region', 'region 1'), mark('survivor', 'region', 'region 2')];
  const emit = vi.fn();
  const { container } = render(<ChartFindings findings={findings}>
    <VizMap geo={{ type: 'FeatureCollection', features: [region(NaN), region(0)] }} coordinates="planar"
      data={[{ region: 'region 1', value: 9 }, { region: 'region 2', value: 4 }]} regionField="region"
      width={520} height={340} onEmit={emit}/>
  </ChartFindings>);
  const paths = container.querySelectorAll('[data-region]');
  expect(paths).toHaveLength(1);
  expect(paths[0]!.getAttribute('aria-label')).toContain('region 2 · 4');
  expect(container.querySelectorAll('[data-annotation-id="gone"] rect')).toHaveLength(0);
  expect(container.querySelectorAll('[data-annotation-id="survivor"] rect')).toHaveLength(1);
  expect(container.textContent).toContain('gone No placement on this chart.');
  fireEvent.click(paths[0]!);
  expect(emit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rawValue: 'region 2' }));
});
