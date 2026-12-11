// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { lineRenderer } from '../../index.js';
import { mount, row } from './fixtures.coverage.helpers.js';

it.each(['x', 'y', 'both'] as const)('starts a new path across a missing %s with zero at the first endpoint', (axis) => {
  const view = mount(lineRenderer());
  try {
    const data = [0, 1, 2, 3, 4].map(row);
    for (const absent of [null, undefined, NaN, '']) {
      const missing = { ...data[2], ...(axis !== 'y' && { x: absent }), ...(axis !== 'x' && { y: absent }) };
      view.draw([data[0]!, data[1]!, missing, data[3]!, data[4]!]);
      const path = Array.from(view.el.querySelectorAll('path.vzf-line-path'), el => el.getAttribute('d')).join('');
      expect(path.match(/M/g)).toHaveLength(2);
      expect(path.match(/L/g)).toHaveLength(2);
      expect(view.el.querySelectorAll('.vzf-line-dot')).toHaveLength(4);
    }
    view.draw(data);
    expect(view.el.querySelector('path.vzf-line-path')!.getAttribute('d')!.match(/L/g)).toHaveLength(4);
  } finally { view.close(); }
});
