import { expect, it } from 'vitest';
import { schools } from './schools.mjs';
import { picture, initial } from './measurements.mjs';
import { answer, inspect } from './guide.mjs';

function sample(tab, patch) {
  const model = picture({ ...initial(tab), ...patch });
  return {
    ok: true, snapshot: 'authorized',
    charts: [{ unit: model.metric === 'total' ? 'graduates' : model.label, omitted: 0 }],
    marks: model.rows.map(({ category, count }, i) => ({
      label: category, measure: count, mark: 'bar' + i, outline: category === model.selected ? 'selected' : 'none',
    })),
  };
}
const pupils = sample('schools');
const ict = sample('graduates', { field: 'ict', selected: '2020' });

it('adds only the two school sectors and preserves the independent comparison', () => {
  expect(schools()).toEqual({ students: 1081020, teachers: 70016, schools: 1219 });
  expect(schools('Private')).toEqual({ students: 793295, teachers: 46870, schools: 580 });
  expect(() => schools('Unknown')).toThrow(RangeError);
  expect(() => picture({ ...initial('schools'), metric: 'fees' })).toThrow(RangeError);
  const result = answer('Show the highest', pupils, true);
  expect(result.text).toContain('793,295 students (73.4%');
  expect(answer('Compare Public and Private', pupils, true).text).toContain('+505,570');
  expect(answer('Compare 2020 and 2024', ict, false).text).toContain('+2,909');
  expect(answer('How much did graduates increase since 2020?', ict, false).text).toContain('+2,909');
  expect(answer('Growth since 2024', ict, false).text).toContain('no later');
  expect(answer('Compare 2020 and 2022', ict, false).text).toContain('+1,939');
});

it('withholds a mismatched quantity and distinguishes missing history', () => {
  for (const q of ['Show teachers', 'Which sector has more schools?']) {
    expect(answer(q, pupils, true).text).toContain('matching measure');
  }
  expect(answer('show male graduates', sample('graduates', { metric: 'female' }), false).text).toContain('matching measure');
  expect(answer('What was the trend?', pupils, true).text).toContain('single school snapshot');
  expect(answer('show 2019', ict, false).text).toContain('2020–2024 only');
  expect(answer('highest', { ok: false }, true).text).toContain('could not verify');
  expect(answer('highest', { ...pupils, charts: [{ omitted: 1 }] }, true).mark).toBeUndefined();
});

it('points using the exact fresh snapshot without asserting a refused result', async () => {
  const calls = [];
  const port = { call(name, args) {
    calls.push([name, args]);
    return name === 'chart_context' ? ict : { ok: false };
  } };
  const result = await inspect(port, 'Show my selection', false);
  expect(calls).toEqual([['chart_context', {}], ['point_at_mark', { snapshot: 'authorized', mark: 'bar0' }]]);
  expect(result.shown).toBe(false);
  expect(result.text).toContain('3,215 graduates');
  expect(answer('Show that', ict, false, '2024').mark.label).toBe('2024');
});
