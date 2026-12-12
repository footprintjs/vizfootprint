import test from 'node:test';
import assert from 'node:assert/strict';
import { withBarEvidence } from '../directory.mjs';

const bars = [{ area: 'Not specified', bar: 'Unlisted', count: 3 }, { area: 'Dubai', bar: 'Dubai', count: 51 }];
const listing = { name: 'Batterjee Medical College - Dubai', area: 'Not specified' };

test('the verified area links a name search to a group even when a city in the name disagrees', () => {
  const { linkedBars } = withBarEvidence({ listings: [listing], count: 1, omitted: 0 }, bars);
  assert.deepEqual(linkedBars, [{ bar: 'Unlisted', count: 3 }]);
  const grouped = withBarEvidence({ listings: [listing, listing, { area: 'Dubai' }] }, bars);
  assert.deepEqual(grouped.linkedBars, [{ bar: 'Unlisted', count: 3 }, { bar: 'Dubai', count: 51 }]);
});

test('empty, partial, ambiguous, unknown or excessive matches carry no mark instruction', () => {
  for (const input of [{ listings: [] }, { listings: [listing], omitted: 3 }, { listings: [{ area: 'unknown' }] },
    { listings: [listing, { area: 'Dubai' }, { area: 'Ajman' }] }]) assert.equal(withBarEvidence(input, bars), input);
  const single = { listings: [listing] };
  assert.equal(withBarEvidence(single, [...bars, bars[0]]), single);
});

import { runTurn } from '../agent.mjs';
import { openDirectory } from '../../query/directory.mjs';
import { initial, picture } from '../../measurements.mjs';
import { verify } from '../evidence.mjs';

test('the directory action pairs an explicit model presentation choice with verified group keys', async t => {
  const db = await openDirectory();
  t.after(() => db.close());
  const state = initial('map');
  const context = verify({ state, bars: picture(state).rows.map(({ category, count }) =>
    ({ label: category, measure: count, selected: false })) });
  for (const presentation of ['point_to_groups', 'text_only']) {
    let turn = 0;
    const native = { async complete() {
      const tool = { name: 'directory', args: { area: 'Not specified', presentation }, id: 'lookup' };
      return { content: turn ? 'Three listings have no emirate.' : '', usage: { input: 40, output: 12 },
        stopReason: turn ? 'end_turn' : 'tool_use', toolCalls: turn++ ? [] : [tool] };
    } };
    const result = await runTurn({ native, db, question: 'Which listings lack an emirate?', context,
      signal: new AbortController().signal });
    assert.deepEqual(result.targets, presentation === 'point_to_groups' ? ['Unlisted'] : []);
    assert.equal(result.calls.includes('point_at_mark'), presentation === 'point_to_groups');
  }
});

import { chatHost } from '../host.mjs';
import { grounded } from '../comparisons.mjs';

test('a different breakdown is a recipe until approved and disappears on removal', async () => {
  const seen = [];
  const host = chatHost(null, { run: async ({ context, charts }) => {
    seen.push([context, charts.tools.map(tool => tool.name)]);
    return { text: 'ok', targets: [], calls: [], view: {} };
  } });
  for (const extra of [null, 'graduates-by-gender', null]) {
    const state = { ...initial('graduates'), metric: 'female', field: 'ict', extra };
    const bars = picture(state).rows.map(({ category, count }) => ({ label: category, measure: count, selected: false }));
    const [status] = await host({ state, bars, question: 'How do the groups compare?', previous: null }, new AbortController().signal);
    assert.equal(status, 200);
  }
  for (const [context] of seen) assert.equal(Object.hasOwn(context, 'yearValues'), false);
  assert.deepEqual(seen.map(([, actions]) => actions), [['add_chart'], ['remove_chart'], ['add_chart']]);
  assert.deepEqual(seen.map(([context]) => context.comparison?.bars.length), [undefined, 10, undefined]);
  assert.deepEqual(seen[1][0].comparison.bars.slice(-2).map(row => row.count), [3019, 3105]);
});

test('unverified multiplier claims cannot bypass the signed percentage check', () => {
  for (const words of ['Both groups more than doubled.', 'twice as many', 'two and a half', 'a 2-fold increase', '2×', '3.12x more', '3 times as many']) {
    assert.equal(grounded(words, []), false, words);
  }
  assert.equal(grounded('The gap is 86 graduates.', []), true);
});

import { comparisons } from '../comparisons.mjs';

test('ranking uses values instead of the year before the maximum and groups tied bars', () => {
  const rows = picture({ ...initial('graduates'), field: 'ict' }).rows;
  const bars = rows.map(({ category, count }) => ({ bar: category, count }));
  const { descending } = comparisons({ bars, unit: 'graduates' }, 'When was the peak?');
  assert.deepEqual(descending.slice(0, 2), [{ count: 6124, labels: ['2024'] }, { count: 5154, labels: ['2022'] }]);
  assert.equal(grounded('2024 had the most graduates, followed by 2023.', [], undefined, descending), false);
  assert.equal(grounded('2024 had the most graduates, followed by 2022.', [], undefined, descending), true);
  bars[3].count = 5154;
  assert.deepEqual(comparisons({ bars, unit: 'graduates' }, 'rank').descending[1].labels, ['2022', '2023']);
});

import { answerIssue, groupGaps } from '../presentation.mjs';
test('a proposal needs approval language and a correct gap cannot excuse a reversed comparison', () => {
  const gaps = groupGaps([{ category: '2024', group: 'Female', count: 3019 }, { category: '2024', group: 'Male', count: 3105 }]);
  assert.deepEqual(gaps, [{ category: '2024', higher: 'Male', absoluteDifference: 86 }]);
  const check = text => answerIssue(text, { studyField: 'ICT', comparison: { gaps } }, null, ['2024']);
  assert.ok(check('6,124 people across all fields.'));
  assert.ok(check('Female ICT graduates (3,019) outnumbered male graduates (3,105) by 86 people.'));
  assert.equal(check('Male ICT graduates (3,105) outnumbered female graduates (3,019) by 86.'), undefined);
  assert.ok(check('The gap was 68 graduates.'));
  assert.ok(answerIssue('The chart has been removed.', {}, { action: 'remove' }, []));
  assert.equal(answerIssue('Please approve removing this chart.', {}, { action: 'remove' }, []), undefined);
});
