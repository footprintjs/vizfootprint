import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { VizFrame, type VizFrameLayer } from './VizFrame.js';
import { drawYTarget } from '../primitives/yTarget.js';
import { targetScaleRefusal } from '../contract/yTarget.js';

const target = { label: 'Limit', value: 1 };
const layers: VizFrameLayer[] = ['a', 'b'].map(layerId => ({
  layerId, kind: 'line', ownY: true, render: d => <i>{d.domain.yTarget?.label}</i>,
}));
it('requires an unambiguous axis for directly composed layers and gives only its owner the declaration', () => {
  const render = (list: VizFrameLayer[], layerId?: string) => renderToStaticMarkup(<VizFrame guide="per-layer" layers={list} domain={{yTarget: { ...target, ...(layerId ? { layerId } : {}) }}} />);
  expect(render(layers)).toContain('name the independent y scale with layerId');
  expect(render(layers, 'missing')).toContain('must name a layer that binds y');
  expect(render(layers, 'b').match(/<i>Limit<\/i>/g)).toHaveLength(1);
  expect(render([{ ...layers[0]!, bindsY: false }, layers[1]!])).toContain('<i>Limit</i>');
});
it('keeps a zero-size plot accessible without drawing it', () => {
  for (const [w, h] of [[0, 100], [100, 0]] as const) {
    const drawn = drawYTarget(target, [0, 2], y => h * (2 - y), 0, w);
    expect(drawn.words).toContain('no plot area');
    expect(drawn.mark).toBeUndefined();
  }
});
it('requires a usable independent scale at the renderer and permits the native count axis', () => {
  const layer = { layerId: 'chosen', table: 't', encodings: { y: 'v' } };
  const y = { mode: 'independent', guide: 'per-layer', target: { ...target, layerId: 'chosen' } } as const;
  const check = (cells: unknown[], kind = 'point') => targetScaleRefusal(y, [{ kind, countY: kind === 'bar', layer: { ...layer, rows: cells.map(v => ({ v })) as never } }]);
  expect(check([null, 0, 1])).toBeNull();
  expect(check(['cold'])).toContain('needs numeric values');
  expect(check([])).toContain('no placeable numeric values');
  expect(check([], 'bar')).toBeNull();
  expect(targetScaleRefusal({ ...y, target }, [])).toContain('layerId');
  expect(targetScaleRefusal(y, [])).toContain('layerId');
  const empty = { mode: 'shared', basis: 'table', guide: 'merged', unfolded: true, scaleKind: 'quantitative', target } as const;
  const bound = [{ kind: 'point', countY: false, layer: { ...layer, rows: [] } }];
  expect(targetScaleRefusal(empty, bound)).toContain('numeric domain');
  expect(targetScaleRefusal({ ...empty, bounds: [0, 5] }, bound)).toBeNull();
});
it('leaves the native draw domain intact when a directly composed frame has no declaration', () => {
  expect(renderToStaticMarkup(<VizFrame layers={layers} />)).not.toContain('Limit');
  expect(renderToStaticMarkup(<VizFrame layers={layers} domain={{ y: [3, 5] }} />)).not.toContain('Limit');
});
it('requires at least one positive value for an independent logarithmic target', () => {
  const resolution = { mode: 'independent', guide: 'per-layer', transform: 'log', target: { ...target, layerId: 'a' } } as const;
  const owner = (v: number) => [{ kind: 'point', countY: false, layer: { layerId: 'a', table: 't', rows: [{ v }], encodings: { y: 'v' } } }];
  expect(targetScaleRefusal(resolution, owner(0))).toContain('no placeable numeric values');
  expect(targetScaleRefusal(resolution, owner(1))).toBeNull();
});
