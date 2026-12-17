// @vitest-environment node
import { expect, it } from 'vitest';
import { mapPollState, mapSaved } from '../sessionView.js';

it('keeps the chart declaration and annotation label together at a cursor', () => {
  const facet = { field: 'region', columns: 2 };
  const notes = [{ unsupported: true }];
  const state = mapPollState({
    views: [{ viewId: 'sales', facet, notes }],
    records: [{ id: '1', parent: null, viewId: 'annotation:sales', kind: 'point', field: 'revenue', value: 'Check totals' }],
    cursor: '1',
    head: '1',
  });
  expect(state.views[0]).toMatchObject({ facet, notes });
  expect(state.commits[0]).toMatchObject({ isCursor: true, label: 'note on revenue' });
});

it('skips malformed saved entries and copies both fields of a saved cell', () => {
  const fields = ['region', 'quarter'];
  const condition = { viewId: 'sales', kind: 'cell', fields, value: ['West', 'Q1'] };
  const saved = mapSaved([null, { id: 'bad' }, { id: 'ok', name: 'Q1', conditions: [condition] }]);
  fields.reverse();
  expect(saved).toHaveLength(1);
  expect(saved[0]?.conditions[0]?.fields).toEqual(['region', 'quarter']);
});
