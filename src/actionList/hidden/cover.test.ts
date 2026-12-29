import { describe, expect, it } from 'vitest';
import { cover, COVERED } from './cover.js';
import { HiddenNames } from './names.js';

const hidden = new HiddenNames(['pay']);

describe('an answer with the values of a hidden column covered', () => {
  it.each([
    ['in a row', { id: 'd1', pay: 918, cups: 3 }, { id: 'd1', pay: COVERED, cups: 3 }],
    ['in a row, in other letters', { PAY: 918 }, { PAY: COVERED }],
    ['beside `field`', { field: 'pay', value: 918 }, { field: 'pay', value: COVERED }],
    ['beside `fields`', { fields: ['cups', 'pay'], values: [3, 918] }, { fields: ['cups', 'pay'], values: COVERED }],
    ['beside `column`', { column: 'pay', min: 918 }, { column: 'pay', min: COVERED }],
    ['beside `target`', { target: 'pay', words: '918' }, { target: 'pay', words: COVERED }],
    ['in a part of a part', { sales: [{ pay: 918 }, { all: { pay: [918] } }] }, { sales: [{ pay: COVERED }, { all: { pay: COVERED } }] }],
    ['in the part of an axis that a chart shows', { encodings: { x: 'pay' }, window: { x: [900, 918] } }, { encodings: { x: 'pay' }, window: COVERED }],
    ['in the same where the chart follows another', { encodings: { x: 'cups' }, effective: { followed: { x: { field: 'pay' } } }, window: { x: [900, 918] } }, { encodings: { x: 'cups' }, effective: { followed: { x: { field: 'pay' } } }, window: COVERED }],
    ['in the words about that', { encodings: { x: 'pay' }, windowNote: 'not 918 to 900' }, { encodings: { x: 'pay' }, windowNote: COVERED }],
    ['in a zoom as the log has it', { viewId: 'layout:window:dots', field: 'window', value: '{"y":{"field":"pay","lo":900,"hi":918}}', predicateSQL: '918' }, { viewId: 'layout:window:dots', field: 'window', value: COVERED, predicateSQL: COVERED }],
    ['only where it stands', { field: 'cups', value: 3, about: { field: 'pay', value: 918 } }, { field: 'cups', value: 3, about: { field: 'pay', value: COVERED } }],
  ])('%s', (_where, answer, shown) => {
    expect(cover(answer, hidden)).toEqual(shown);
  });

  it('says that nothing is there, and which chart and commit it speaks of', () => {
    const answer = { field: 'pay', value: null, viewId: 'bars', commitId: 's2', parentCommitId: 's1', by: 'user', requestedBy: 'user', computedBy: 'user', rows: 4, ok: true };
    expect(cover(answer, hidden)).toEqual(answer);
    expect(cover({ pay: null }, hidden)).toEqual({ pay: null });
  });

  it('leaves everything else as it is', () => {
    for (const same of [{ encodings: { x: 'cups' }, window: { x: [1, 2] } }, { field: 'window', value: '{"x":{"field":"cups"}}' }, { field: 'window', value: 'pay {' }, { field: 'window', value: 7 }, { field: 'sort', value: '[{"field":"pay"}]' }]) expect(cover(same, hidden)).toEqual(same);
    const answer = { ok: false, reason: 'NO_SUCH_VIEW', detail: 'No view "gone".', at: [1, 'pay', null] };
    expect(cover(answer, hidden)).toEqual(answer);
    expect(cover(undefined, hidden)).toBeUndefined();
  });
});
