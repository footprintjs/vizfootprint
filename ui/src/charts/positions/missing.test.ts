// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { boxPlotRenderer, heatmapRenderer, mapRenderer, tableRenderer } from '../../index.js';
import type { GeoFeature } from '../VizMap.js';
import { inputs, mount, row } from './fixtures.coverage.helpers.js';

const empty = [null, undefined, NaN, '', '   '];
const masks = ['x', 'y', 'both'] as const;

// The expected marks come from drawing only the two known complete observations,
// independently of any missing-value predicate in the renderer. The line and
// heatmap also have assertions for geometry constructed between observations.
describe.each(inputs)('$name missing positions', ({ factory, selector, x, y, name }) => {
  it.each(masks)('omits a row missing %s once and retains genuine zero', (mask) => {
    const view = mount(factory());
    const complete = [row(0), row(2)];
    try {
      view.draw(complete);
      const markNames = () => Array.from(view.el.querySelectorAll(selector),
        mark => mark.getAttribute('aria-label') ?? mark.textContent);
      const knownMarks = markNames();
      expect(knownMarks).toHaveLength(name === 'heatmap' ? 4 : 2);
      for (const value of empty) {
        const middle = { ...row(1), ...(mask === 'y' ? {} : { [x]: value }), ...(mask === 'x' ? {} : { [y]: value }) };
        view.draw([complete[0]!, middle, complete[1]!]);
        expect(markNames()).toEqual(knownMarks);
        expect(view.el.textContent).toMatch(/1 (?:point is not drawn: it has|row draws nothing: 1 has) no value to draw/);
        view.draw([middle]);
        expect(markNames()).toEqual([]);
      }
      view.draw(complete);
      expect(view.el.textContent).not.toContain('no value to draw');
    } finally { view.close(); }
  });
});

it.each(masks)('map polygons with a missing %s vertex leave the complete outline at zero', (mask) => {
  function region(name: string, x: number, y: number): GeoFeature {
    return { type: 'Feature', properties: { name }, geometry: { type: 'Polygon', coordinates: [[[x,y],[1,0],[1,1],[0,1],[x,y]]] } };
  }
  for (const value of empty) {
    const hole = value as unknown as number;
    const view = mount(mapRenderer({ geo: { type: 'FeatureCollection', features: [
      region('whole', 0, 0), region('incomplete', mask === 'y' ? 0 : hole, mask === 'x' ? 0 : hole),
    ] } }));
    try {
      view.draw([{ region: 'whole', value: 0 }]);
      expect(Array.from(view.el.querySelectorAll('[data-region]'), m => m.getAttribute('data-region'))).toEqual(['whole']);
      expect(view.el.textContent).toContain('1 point is not drawn');
    } finally { view.close(); }
  }
});

it('the table retains the row and displays its genuine zero', () => {
  const view = mount(tableRenderer({ columns: ['x', 'y'] }));
  try {
    view.draw([{ id: 'a', x: null, y: 0 }]);
    expect(view.el.querySelectorAll('tbody tr')).toHaveLength(1);
    const cells = Array.from(view.el.querySelectorAll('tbody td'), td => td.textContent);
    expect(cells).toContain('0');
    expect(cells.filter(cell => cell === '0')).toHaveLength(1);
    expect(view.el.textContent).not.toContain('no value to draw');
  } finally { view.close(); }
});

it('a box retains the finite outlier at zero and reports its missing outlier', () => {
  const view = mount(boxPlotRenderer());
  try {
    view.draw([{ ...row(2), outliers: [0, null, Infinity] }]);
    const outliers = view.el.querySelectorAll('.vzf-box-outlier');
    expect(outliers).toHaveLength(1);
    expect(outliers[0]!.getAttribute('aria-label')).toContain('0');
    expect(view.el.textContent).toContain('1 point is not drawn: it has no value to draw');
  } finally { view.close(); }
});

it('a missing region key cannot supply a count to the literal region named null', () => {
  const feature: GeoFeature = { type: 'Feature', properties: { name: 'null' },
    geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } };
  const view = mount(mapRenderer({ geo: { type: 'FeatureCollection', features: [feature] } }));
  try {
    view.draw([{ region: 'null', value: 3 }, { region: null, value: 7 }]);
    expect(view.el.querySelector('[data-region]')!.getAttribute('aria-label')).toBe('null · 3 rows');
    expect(view.el.textContent).toContain('1 point is not drawn');
  } finally { view.close(); }
});

it('a present non-scalar heatmap row label keeps its existing display name', () => {
  const view = mount(heatmapRenderer());
  try {
    view.draw([{ ...row(0), y: ['region'] }]);
    expect(view.el.querySelector('[data-cell]')!.getAttribute('aria-label')).toContain('region');
    expect(view.el.textContent).not.toContain('no value to draw');
  } finally { view.close(); }
});
