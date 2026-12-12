import assert from 'node:assert/strict';
import test from 'node:test';
import { initial } from '../../measurements.mjs';
import { verify } from '../evidence.mjs';

// Independent snapshots. Don't rebuild the expected marks with the reader under test.
const schools = {
  state: initial('schools'),
  bars: [{ label: 'Public', measure: 287725, selected: false }, { label: 'Private', measure: 793295, selected: false }],
};
const ict = {
  state: { ...initial('graduates'), field: 'ict', metric: 'female', selected: '2022', cursor: 4 },
  bars: [1477, 1792, 2327, 2336, 3019].map((measure, i) => ({ label: String(2020 + i), measure, selected: i === 2 })),
};

test('school totals use public source data and carry the missing school-year caveat', () => {
  const data = verify({ ...schools, title: 'injected', scope: 'injected',
    bars: schools.bars.map(item => ({ ...item, handle: 'injected', instructions: 'injected' })) });
  assert.equal(data.total, 1081020);
  assert.deepEqual(data.bars, [{ bar: 'Public', count: 287725 }, { bar: 'Private', count: 793295 }]);
  assert.deepEqual(data.sectors.map(row => row.studentsPerTeacher), [12.43, 16.93]);
  assert.match(data.scope, /does not specify an academic year/);
  assert.doesNotMatch(JSON.stringify(data), /injected/);
});

test('ICT year series uses the active metric independently of the selected breakdown', () => {
  const data = verify(ict);
  assert.equal(data.selection, '2022');
  assert.equal(data.breakdownYear, 2022);
  assert.equal(data.breakdownByField.ICT, 2327);
  assert.deepEqual(data.yearValues[0], { male: 1738, female: 1477, total: 3215 });
  assert.deepEqual(data.bars.map(row => row.count), [1477, 1792, 2327, 2336, 3019]);
});

test('map labels resolve to the supplied location, without guessing from institution names', () => {
  const state = { ...initial('map'), selected: 'Not specified' };
  const bars = Object.entries({ Dubai: 51, 'Abu Dhabi': 22, Sharjah: 11, RAK: 4, Ajman: 3, UAQ: 1, Fujairah: 1, Unlisted: 3 })
    .map(([label, measure]) => ({ label, measure, selected: label === 'Unlisted' }));
  const data = verify({ state, bars });
  assert.deepEqual([data.total, data.mapped, data.unspecified], [96, 93, 3]);
  assert.equal(data.selection, 'Unlisted');
  assert.equal(data.bars.find(row => row.bar === 'RAK').area, 'Ras Al Khaimah');
  assert.ok(data.selectedInstitutions.includes('Batterjee Medical College - Dubai'));
  assert.throws(() => verify({ state: { ...state, selected: 'Dubai' }, bars }), RangeError);
});

test('stale or mismatched chart state never verifies against a genuine snapshot', () => {
  for (const mismatch of [
    { tab: 'schools' }, { field: 'all' }, { metric: 'male' }, { selected: '2020' }, { selected: 2022 },
    { metric: 'constructor' }, { metric: ['female'] }, { field: 'other' }, { cursor: -1 }, { cursor: 1.1 },
    { cursor: Number.MAX_SAFE_INTEGER + 1 },
  ]) {
    assert.throws(() => verify({ ...ict, state: { ...ict.state, ...mismatch } }), RangeError, JSON.stringify(mismatch));
  }
  assert.throws(() => verify({ ...schools, state: { ...schools.state, field: 'ict' } }), RangeError);
  assert.throws(() => verify({ ...schools, state: { ...schools.state, metric: ['students'] } }), RangeError);
});

test('a changed, missing, extra, reordered, or incorrectly outlined mark invalidates the whole view', () => {
  const [first, second] = schools.bars;
  for (const bars of [null, [], [first], [first, second, second], [second, first], [first, first]]) {
    assert.throws(() => verify({ ...schools, bars }), RangeError);
  }
  for (const patch of [{ measure: 287726 }, { measure: '287725' }, { label: 'public' }, { selected: 0 }, { selected: true }]) {
    assert.throws(() => verify({ ...schools, bars: [{ ...first, ...patch }, second] }), RangeError);
  }
});
