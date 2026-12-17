import { it, expect } from 'vitest';
import { bringOverColumns } from './columns.js';

it('keeps a coordinate of zero and a missing endpoint distinct in the same row', () => {
  const joined = bringOverColumns({
    columns: ['x'], joins: [{ column: 'source', key: 'id' }, { column: 'target', key: 'id' }],
    rows: [{ source: 'a', target: 'b' }], related: [{ id: 'a', x: 0 }],
  });
  expect(joined.values).toEqual({ source_x: [0], target_x: [null] });
  expect(joined.counts.source?.skipped).toBe(0);
  expect(joined.counts.target?.skipped).toBe(1);
});
