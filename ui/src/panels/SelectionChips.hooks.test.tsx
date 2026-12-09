// @vitest-environment jsdom
/**
 * A host that points at a desk control (a tour, an on-screen pointer, a test)
 * finds a chip's remove button and the clear-all button by a stable data hook,
 * not by their words or their classes.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { SelectionChips } from './SelectionChips.js';
import type { SelectionView } from '../adapter/types.js';

afterEach(cleanup);

const point: SelectionView = { viewId: 'bar', field: 'category', kind: 'point', value: 'Formal' };
const interval: SelectionView = { viewId: 'scatter', field: 'price', kind: 'interval', value: [100, 150] };

describe('SelectionChips — the hooks a host points at', () => {
  it("each chip's remove button and the clear-all button carry their own data-vzf hook", () => {
    const { container } = render(<SelectionChips selections={[point, interval]} onClear={() => undefined} onClearAll={() => undefined} />);
    const removes = [...container.querySelectorAll('[data-vzf="selection-chips"] [data-view] [data-vzf="selection-clear"]')];
    expect(removes.map((b) => [b.closest('[data-view]')!.getAttribute('data-view'), b.getAttribute('aria-label')])).toEqual([
      ['bar', 'clear the bar selection'],
      ['scatter', 'clear the scatter selection'],
    ]);
    expect(container.querySelector('[data-vzf="selection-clear-all"]')?.getAttribute('aria-label')).toBe('clear all selections');
  });
});
