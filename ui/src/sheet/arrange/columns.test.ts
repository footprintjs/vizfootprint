// @vitest-environment node
import { expect, it } from 'vitest';
import { arrangeColumns } from './columns.js';

it('keeps identity visible and reports a missing field only once across saved choices', () => {
  const next = arrangeColumns(['sales', 'region', 'id'], 'id', {
    order: ['region', 'rank'], hidden: ['id', 'sales', 'rank'],
  });
  expect(next).toEqual({ columns: ['id', 'region'], hidden: ['sales'], missing: ['rank'] });
});
