// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { lineRenderer } from '../../index.js';
import { mount, row } from './fixtures.coverage.helpers.js';

const point = (id: string, x: number | null, y: number) => ({ ...row(0), id, x, y });

function draw(rows: ReturnType<typeof point>[]) {
  const view = mount(lineRenderer());
  try {
    view.draw(rows);
    const d = [...view.el.querySelectorAll('path.vzf-line-path')].map(p => p.getAttribute('d')).join(' ');
    const dots = [...view.el.querySelectorAll('.vzf-line-dot')].map(p => p.textContent);
    return { moves: (d.match(/M/g) ?? []).length, joins: (d.match(/L/g) ?? []).length, dots };
  } finally {
    view.close();
  }
}

it('sorts ordinary unsorted positions and starts with a genuine zero', () => {
  const painted = draw([point('a', 4, 4), point('b', 0, 0), point('c', 1, 1), point('d', 3, 3)]);
  expect(painted).toMatchObject({ moves: 1, joins: 3 });
  expect(painted.dots).toHaveLength(4);
});

it('draws both complete sections when their x ranges overlap', () => {
  const painted = draw([point('a', 4, 4), point('b', 0, 0), point('missing', null, 2), point('c', 1, 1), point('d', 3, 3)]);
  expect(painted.dots).toHaveLength(4);
  expect(painted).toMatchObject({ moves: 2, joins: 2 });
});

it('does not average the last section with the first across a gap at a repeated x', () => {
  const painted = draw([point('a', 0, 0), point('b', 1, 1), point('missing', null, 2), point('c', 0, 4), point('d', 3, 3)]);
  expect(painted.dots).toHaveLength(4);
  expect(painted).toMatchObject({ moves: 2, joins: 2 });
});

it('averages repeated observations within each run and names both independent values at x zero', () => {
  const painted = draw([point('a', 0, 0), point('b', 0, 2), point('missing', null, 2), point('c', 0, 4)]);
  expect(painted.dots).toEqual(['0 · mean y 1 (2 rows)', '0 · mean y 4 (1 row)']);
});
