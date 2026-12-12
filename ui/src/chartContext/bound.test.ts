// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { bindRenderer } from '../contract/bind.js';
import { scatterRenderer } from '../contract/renderers.js';
import { emptySelection } from '../contract/selection.js';
import { createDashboardContext } from './store.js';

it('combines separately mounted stock renderers with their live fields and forgets each on unmount', () => {
  const context = createDashboardContext();
  const open = (viewId: string) => {
    const callbacks = { emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() };
    const result = bindRenderer(scatterRenderer(), document.createElement('div'), { viewId, callbacks, dashboardContext: context });
    if (!result.ok) throw Error(result.gap.code);
    const update = (y: string) => result.view.update({
      rows: [{ x: 2, mass: 17, length: 4 }], encodings: { x: 'x', y },
      selection: emptySelection(viewId), hover: null, theme: {}, size: { width: 400, height: 300 },
    });
    update('mass');
    return { update, close: () => result.view.unmount() };
  };
  const a = open('a'), b = open('b');
  expect(context.read().charts.map(c => c.viewId)).toEqual(['a', 'b']);
  a.update('length');
  expect(context.read().charts.map(c => c.channels.y?.field)).toEqual(['length', 'mass']);
  b.close();
  expect(context.read().charts.map(c => c.viewId)).toEqual(['a']);
  a.close();
  expect(context.read().charts).toEqual([]);
});
