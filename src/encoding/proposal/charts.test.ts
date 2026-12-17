import { it, expect } from 'vitest';
import { proposeCharts } from './charts.js';

it('explains both a missing measure and a note even when there is no chart to offer', () => {
  const result = proposeCharts({ columns: [
    { name: 'temperature', type: 'number', nonMissing: 0 },
    { name: 'comment', type: 'string', role: 'note' },
  ] });
  expect(result.proposals).toEqual([]);
  expect(result.notEnumerated.join(' ')).toContain('temperature');
  expect(result.notEnumerated.join(' ')).toContain('comment');
});
