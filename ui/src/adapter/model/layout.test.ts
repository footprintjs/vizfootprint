// @vitest-environment node
import { expect, it } from 'vitest';
import { cellOrderToLayoutValue } from '../../layout/arrangement.js';
import { parseLayout } from './layout.js';

it('keeps exact chart IDs when restoring a mixed legacy and encoded layout', () => {
  const order = ['north,sales', 'a|b', 'south'];
  expect(parseLayout({ order: cellOrderToLayoutValue(order), preset: 'unknown', focus: '' }, 'grid'))
    .toEqual({ preset: 'grid', order, focusId: null });
});
