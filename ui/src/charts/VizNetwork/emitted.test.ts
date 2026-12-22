// An act on a selection and the emission of a chart are two spellings of one thing: both must land as the same line of the record.
import { expect, it } from 'vitest';
import type { DispatchAction } from 'vizfootprint/session';
import { CAUSE, openShop, VIEWS } from '../../adapter/shop.fixture.js';
import { emissionOf, heard } from './emitted.js';

const [nodes, edges] = [{ verb: 'select', viewId: VIEWS.nodes, cause: CAUSE }, { verb: 'select', viewId: VIEWS.edges, cause: CAUSE }];
const ACTS: readonly object[] = [
  { ...nodes, field: 'area', value: 'back' },
  { ...nodes, field: 'place', values: ['oven', 'van'] },
  { ...nodes, field: 'place', values: ['oven'], exclude: true },
  { ...edges, fields: ['from', 'to'], values: ['till', 'oven'] },
  { ...edges, field: 'from', seed: 'till' },
  { ...edges, field: 'from', seed: null },
  { ...edges, fields: ['from', 'to'], values: null },
  { ...nodes, field: 'place', values: null },
  { ...nodes, field: 'area', value: null },
  { verb: 'filter', viewId: VIEWS.nodes, field: 'size', range: [1, 3], cause: CAUSE },
  { verb: 'filter', viewId: VIEWS.nodes, field: 'size', range: null, cause: CAUSE },
];

it('an act and its emission are recorded alike, each kind and its letting go', async () => {
  const [direct, sent] = [openShop(), openShop()];
  for (const act of ACTS as readonly DispatchAction[]) {
    const landed = await direct.session.dispatch(act);
    expect(landed, JSON.stringify(act)).toMatchObject({ ok: true });
    // a map lets go of a range and never sets one, so the range that is there before was set by another chart
    if ('range' in act && act.range !== null) { await sent.session.dispatch(act); continue; }
    const { viewId, emission } = emissionOf(act);
    expect(await sent.view.emit(viewId, emission), JSON.stringify(act)).toMatchObject({ ok: true });
  }
  const record = ({ session }: typeof direct) => session.commits('path').map(({ viewId, kind, field, fields, value, predicateSQL }) => ({ viewId, kind, field, fields, value, predicateSQL }));
  expect(record(sent)).toEqual(record(direct));
  expect(record(sent)).toHaveLength(ACTS.length);
});

it('hears a yes, a no with its reason, a no without one, and nothing', () => {
  expect(heard({ ok: true })).toEqual({ ok: true });
  expect(heard({ ok: false, sentence: 'The record is read only.' })).toMatchObject({ ok: false, rejection: { detail: 'The record is read only.' } });
  expect(heard({ ok: false })).toMatchObject({ ok: false, rejection: { detail: 'This step was refused, and nobody said why.' } });
  for (const nothing of [undefined, null, 1, 'done', {}]) expect(heard(nothing)).toBeUndefined();
});
