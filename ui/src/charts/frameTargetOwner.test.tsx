/** Case | Before | After
 * Shared target naming a layer | Def refuses, direct frame draws it | Both refuse and accept the same correction.
 * Per-layer guide with a shared extent | A named owner can draw | The shared scale governs ownership.
 * Unknown or unbound independent owner | Direct frame gives different advice | All doors use the definition verdict.
 * Supplied cells and missing span | Only the renderer knows them | The renderer still judges the actual scale.
 * Histogram count and reference | Separate pixel arithmetic | One scale places both.
 * Layerless frame keys | Reader keeps its own copy | Definition supplies the same set.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { VizFrame, type VizFrameLayer } from './VizFrame.js';
import { targetScaleRefusal } from '../contract/yTarget.js';

const limit = { label: 'Limit', value: 2 };
const layers: VizFrameLayer[] = ['one', 'two'].map(layerId => ({
  layerId, kind: 'line', render: draw => <i>{draw.domain.yTarget?.label}</i>,
}));
it.each(['merged', 'per-layer'] as const)('judges the shared y independently of its %s guide', guide => {
  const render = (layerId?: string) => renderToStaticMarkup(<VizFrame guide={guide} layers={layers}
    domain={{ y: [0, 4], yTarget: { ...limit, ...(layerId !== undefined ? { layerId } : {}) } }} />);
  expect(render('two')).toContain('omit layerId for a shared y scale');
  expect(render().match(/<i>Limit<\/i>/g)).toHaveLength(1);
});
it('uses the definition refusal for a shared resolution pushed to a renderer', () => {
  const folded = { mode: 'shared', scale: 'quantitative', domain: [0, 4], guide: 'merged', basis: 'table' } as const;
  const cells = [{ kind: 'point', countY: false, layer: { layerId: 'one', table: 't', encodings: { y: 'v' }, rows: [{ v: 2 }] } }];
  expect(targetScaleRefusal({ ...folded, target: { ...limit, layerId: 'one' } }, cells)).toContain('omit layerId for a shared y scale');
  expect(targetScaleRefusal({ ...folded, target: limit }, cells)).toBeNull();
});
