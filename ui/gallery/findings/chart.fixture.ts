import { barRenderer } from '../../src/contract/renderers.js';
import { emptySelection } from '../../src/contract/selection.js';
import { RENDERER_PROTOCOL_VERSION } from '../../src/contract/types.js';
import type { ChartEmission } from 'vizfootprint/selection';

export const emissions: ChartEmission[] = [];
export function mount() {
  const el = document.querySelector('main')!;
  const chart = barRenderer().mount(el, {
    viewId: 'groups', protocolVersion: RENDERER_PROTOCOL_VERSION,
    callbacks: { emit: act => emissions.push(act), hover() {}, navigate() {}, reencodeRequest() {} },
  });
  chart.update({
    rows: [{ category: 'North', count: 4 }, { category: 'South', count: 2 }], size: { width: 500, height: 300 },
    encodings: { category: 'category' }, hover: null, theme: {}, selection: emptySelection('groups'),
    annotations: [{ kind: 'marks', id: 'one', actor: 'agent', field: 'category', value: 'North', label: 'Larger group' }],
  });
}
